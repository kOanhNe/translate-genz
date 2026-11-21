import argparse
from pathlib import Path
import sys

from ocr_video import BOTTOM, FULL_FRAME, Settings, extract_cues, validate_output, write_srt


def default_output(video: Path) -> Path:
    return video.with_suffix(".zh.srt")


def parse_region(value: str):
    try:
        region = tuple(float(part) for part in value.split(","))
        Settings(region=region)
    except ValueError as error:
        raise argparse.ArgumentTypeError(
            "Vùng quét phải gồm x,y,rộng,cao tính theo tỷ lệ từ 0 đến 1."
        ) from error
    return region


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if not stream.isatty():
            stream.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(
        description="Nhận diện chữ tiếng Trung trên video và xuất phụ đề SRT."
    )
    parser.add_argument("video", type=Path, help="Đường dẫn video")
    parser.add_argument("-o", "--output", type=Path, help="Đường dẫn tệp SRT")
    parser.add_argument("--interval", type=float, default=0.4, help="Số giây giữa hai lần quét")
    parser.add_argument("--confidence", type=float, default=0.6, help="Ngưỡng tin cậy OCR từ 0 đến 1")
    regions = parser.add_mutually_exclusive_group()
    regions.add_argument("--bottom", action="store_true", help="Chỉ quét 40%% dưới của khung hình")
    regions.add_argument("--region", type=parse_region, help="Vùng quét x,y,rộng,cao theo tỷ lệ 0–1")
    parser.add_argument("--overwrite", action="store_true", help="Cho phép ghi đè tệp SRT đã có")
    args = parser.parse_args()

    try:
        video = args.video
        if not video.is_file():
            raise ValueError(f"Không tìm thấy video: {video}")
        output = args.output or default_output(video)
        region = BOTTOM if args.bottom else args.region or FULL_FRAME
        settings = Settings(args.interval, region, args.confidence)
        validate_output(video, output, args.overwrite)

        def progress(time, duration, samples):
            total = f" / {duration:.1f}" if duration is not None else ""
            print(f"\rĐã quét {time:.1f}{total} giây · {samples} mẫu", end="", flush=True)

        print("Đang xử lý video…", flush=True)
        cues = extract_cues(video, settings, progress)
        write_srt(output, cues, args.overwrite)
        print(f"\nĐã lưu {len(cues)} đoạn phụ đề vào {output}")
    except KeyboardInterrupt:
        print("\nĐã dừng.")
        return 130
    except Exception as error:
        parser.exit(1, f"\nLỗi: {error}\n")
    return 0


if __name__ == "__main__":
    if len(sys.argv) == 1:
        from desktop import run

        run(default_output)
    else:
        raise SystemExit(main())
