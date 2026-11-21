from collections.abc import Callable
from dataclasses import dataclass
import math
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from threading import Event

import cv2
import numpy as np


Region = tuple[float, float, float, float]
FULL_FRAME = (0.0, 0.0, 1.0, 1.0)
BOTTOM = (0.0, 0.60, 1.0, 0.40)
HAN = re.compile(
    r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff"
    r"\U00020000-\U0002ffff\U00030000-\U000323af]"
)


class ExtractionCancelled(Exception):
    pass


@dataclass(frozen=True)
class Settings:
    interval: float = 0.4
    region: Region = FULL_FRAME
    min_confidence: float = 0.6

    def __post_init__(self):
        if not math.isfinite(self.interval) or self.interval < 0.05:
            raise ValueError("Khoảng quét phải từ 0,05 giây trở lên.")
        if not 0 <= self.min_confidence <= 1:
            raise ValueError("Ngưỡng tin cậy phải nằm trong khoảng 0–1.")
        x, y, width, height = self.region
        if not (
            0 <= x < 1 and 0 <= y < 1
            and 0 < width <= 1 - x + 1e-9
            and 0 < height <= 1 - y + 1e-9
        ):
            raise ValueError("Vùng quét phải nằm trong khung hình và có diện tích dương.")


@dataclass(frozen=True)
class Cue:
    start: float
    end: float
    text: str


class CueBuilder:
    def __init__(self, interval: float):
        self.cues: list[Cue] = []
        self.interval = interval
        self.current = ""
        self.key = ""
        self.start = 0.0
        self.last_seen = 0.0
        self.missing_since: float | None = None

    def add(self, time: float, text: str):
        if not text and self.current:
            if self.missing_since is None:
                self.missing_since = time
                return
            self.finish(time)
        if not text:
            return

        key = "\n".join(" ".join(line.split()) for line in text.splitlines())
        if key == self.key and time - self.last_seen <= 2.5 * self.interval:
            self.missing_since = None
            self.last_seen = time
            return
        self.finish(time)
        self.current = text
        self.key = key
        self.start = time
        self.last_seen = time

    def finish(self, time: float):
        if self.missing_since is not None:
            time = self.missing_since
        if self.current and time > self.start:
            self.cues.append(Cue(self.start, time, self.current))
        self.current = self.key = ""
        self.missing_since = None


def crop_frame(frame: np.ndarray, region: Region) -> np.ndarray:
    frame_height, frame_width = frame.shape[:2]
    x, y, width, height = region
    left, top = int(x * frame_width), int(y * frame_height)
    right = max(left + 1, round((x + width) * frame_width))
    bottom = max(top + 1, round((y + height) * frame_height))
    return frame[top:bottom, left:right]


def read_chinese(engine, image: np.ndarray, confidence: float) -> str:
    result = engine(image, use_cls=False, text_score=confidence)
    if result.txts is None:
        return ""
    lines = []
    for text in result.txts:
        line = " ".join(text.split())
        if HAN.search(line):
            lines.append(line)
    return "\n".join(lines)


def extract_cues(
    video: Path,
    settings: Settings,
    progress: Callable[[float, float | None, int], None] | None = None,
    cancel: Event | None = None,
) -> list[Cue]:
    from rapidocr import RapidOCR

    capture = cv2.VideoCapture(str(video))
    try:
        if not capture.isOpened():
            raise ValueError(f"Không mở được video: {video}")
        fps = capture.get(cv2.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps <= 0:
            raise ValueError("Không đọc được tốc độ khung hình của video.")
        frame_length = 1 / fps
        frame_count = capture.get(cv2.CAP_PROP_FRAME_COUNT)
        duration = frame_count / fps if math.isfinite(frame_count) and frame_count > 0 else None

        engine = RapidOCR(
            params={
                "Global.log_level": "error",
                "EngineConfig.onnxruntime.intra_op_num_threads": min(4, os.cpu_count() or 1),
                "EngineConfig.onnxruntime.inter_op_num_threads": 1,
            }
        )
        builder = CueBuilder(max(settings.interval, frame_length))
        last_time = -frame_length
        timestamp_origin = None
        next_sample = 0.0
        frame_index = 0
        sampled = 0
        last_progress = -1.0
        previous_image = None
        previous_text = ""

        while not (cancel and cancel.is_set()) and capture.grab():
            timestamp = capture.get(cv2.CAP_PROP_POS_MSEC) / 1000
            time = last_time + frame_length
            if math.isfinite(timestamp) and timestamp >= 0:
                if timestamp_origin is None:
                    timestamp_origin = timestamp - frame_index * frame_length
                relative = timestamp - timestamp_origin
                if relative > last_time + 1e-6:
                    time = relative
            last_time = time
            frame_index += 1
            if time + 1e-6 < next_sample:
                continue

            ok, frame = capture.retrieve()
            if not ok or frame is None:
                raise ValueError(f"Không đọc được khung hình tại {time:.2f} giây.")
            image = crop_frame(frame, settings.region)
            if previous_image is None or not np.array_equal(image, previous_image):
                previous_text = read_chinese(engine, image, settings.min_confidence)
                previous_image = image.copy()
            builder.add(time, previous_text)
            sampled += 1
            next_sample = (math.floor((time + 1e-6) / settings.interval) + 1) * settings.interval
            if progress and time - last_progress >= 1:
                progress(time, duration, sampled)
                last_progress = time

        if cancel and cancel.is_set():
            raise ExtractionCancelled()
        if not sampled:
            raise ValueError("Video không có khung hình đọc được.")
        end_time = last_time + frame_length
        builder.finish(end_time)
        if progress:
            progress(end_time, end_time, sampled)
        return builder.cues
    finally:
        capture.release()


def srt_timestamp(time: float) -> str:
    seconds, milliseconds = divmod(round(time * 1000), 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02}:{minutes:02}:{seconds:02},{milliseconds:03}"


def validate_output(video: Path, output: Path, overwrite: bool):
    if output.suffix.lower() != ".srt":
        raise ValueError("Tên tệp đầu ra phải có đuôi .srt.")
    if video.resolve() == output.resolve() or (output.exists() and output.samefile(video)):
        raise ValueError("Hãy chọn tệp đầu ra khác video gốc.")
    if not output.parent.is_dir():
        raise ValueError(f"Thư mục đầu ra không tồn tại: {output.parent}")
    if output.exists() and not overwrite:
        raise FileExistsError(f"Tệp đã tồn tại: {output}")


def write_srt(output: Path, cues: list[Cue], overwrite: bool):
    if not cues:
        raise ValueError("Không tìm thấy chữ Trung. Hãy kiểm tra vùng quét hoặc giảm ngưỡng tin cậy.")

    temp_path = None
    try:
        with NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="\n", dir=output.parent, delete=False
        ) as temp:
            temp_path = Path(temp.name)
            for index, cue in enumerate(cues, start=1):
                start, end = srt_timestamp(cue.start), srt_timestamp(cue.end)
                temp.write(f"{index}\n{start} --> {end}\n{cue.text}\n\n")
        if overwrite:
            temp_path.replace(output)
        elif os.name == "nt":
            temp_path.rename(output)
        else:
            os.link(temp_path, output)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)
