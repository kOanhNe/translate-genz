from pathlib import Path
from queue import Empty, Queue
from threading import Event, Thread
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

import cv2
from PIL import Image, ImageTk

from ocr_video import BOTTOM, FULL_FRAME, ExtractionCancelled, Settings, extract_cues, validate_output, write_srt


class Window:
    def __init__(self, root, default_output):
        self.root = root
        self.default_output = default_output
        self.video_path = tk.StringVar()
        self.output_path = tk.StringVar()
        self.interval = tk.StringVar(value="0,4")
        self.confidence = tk.StringVar(value="0,6")
        self.status = tk.StringVar(value="Chọn video để bắt đầu.")
        self.region_label = tk.StringVar(value="Toàn khung")
        self.region = FULL_FRAME
        self.image = None
        self.image_bounds = (0, 0, 1, 1)
        self.drag_start = None
        self.selection = None
        self.events = Queue()
        self.cancel = Event()
        self.busy = False
        self.closing = False

        root.title("OCR video tiếng Trung")
        root.minsize(640, 655)
        root.geometry("780x690")
        root.configure(background="#f5f6f8")
        root.protocol("WM_DELETE_WINDOW", self.close)

        style = ttk.Style(root)
        style.theme_use("clam")
        style.configure("TFrame", background="#f5f6f8")
        style.configure("TLabel", background="#f5f6f8", foreground="#263246", font=("Segoe UI", 10))
        style.configure("Title.TLabel", font=("Segoe UI Semibold", 22))
        style.configure("TButton", padding=(10, 5), font=("Segoe UI", 10))

        body = ttk.Frame(root, padding=(22, 16))
        body.pack(fill="both", expand=True)
        body.columnconfigure(1, weight=1)
        body.rowconfigure(4, weight=1)
        ttk.Label(body, text="OCR video tiếng Trung", style="Title.TLabel").grid(
            row=0, column=0, columnspan=3, sticky="w", pady=(0, 15)
        )
        self.controls = [
            self.path_row(body, 1, "Video", self.video_path, "Chọn video", self.choose_video),
            self.path_row(body, 2, "Tệp SRT", self.output_path, "Lưu ở…", self.choose_output),
        ]

        toolbar = ttk.Frame(body)
        toolbar.grid(row=3, column=0, columnspan=3, sticky="ew", pady=(10, 6))
        for title, region in (("Toàn khung", FULL_FRAME), ("Phần dưới", BOTTOM)):
            button = ttk.Button(toolbar, text=title, command=lambda area=region: self.set_region(area))
            button.pack(side="left", padx=(0, 6))
            self.controls.append(button)
        ttk.Label(toolbar, textvariable=self.region_label).pack(side="right")

        self.canvas = tk.Canvas(body, height=300, background="#192235", highlightthickness=0)
        self.canvas.grid(row=4, column=0, columnspan=3, sticky="nsew")
        self.canvas.bind("<Configure>", self.draw_preview)
        self.canvas.bind("<ButtonPress-1>", self.select_start)
        self.canvas.bind("<B1-Motion>", self.select_move)
        self.canvas.bind("<ButtonRelease-1>", self.select_end)
        ttk.Label(body, text="Kéo chuột trên ảnh để khoanh vùng chữ.").grid(
            row=5, column=0, columnspan=3, sticky="w", pady=(5, 11)
        )

        options = ttk.Frame(body)
        options.grid(row=6, column=0, columnspan=3, sticky="ew", pady=(0, 12))
        for title, value in (("Khoảng quét (giây)", self.interval), ("Ngưỡng tin cậy", self.confidence)):
            ttk.Label(options, text=title).pack(side="left", padx=(0, 6))
            entry = ttk.Entry(options, textvariable=value, width=7)
            entry.pack(side="left", padx=(0, 16))
            self.controls.append(entry)

        self.bar = ttk.Progressbar(body, maximum=100)
        self.bar.grid(row=7, column=0, columnspan=3, sticky="ew", pady=(0, 8))
        ttk.Label(body, textvariable=self.status, wraplength=390).grid(
            row=8, column=0, columnspan=2, sticky="w"
        )
        actions = ttk.Frame(body)
        actions.grid(row=8, column=2, sticky="e")
        self.stop_button = ttk.Button(actions, text="Dừng", command=self.stop, state="disabled")
        self.stop_button.pack(side="left", padx=(0, 6))
        self.start_button = ttk.Button(actions, text="Xuất SRT", command=self.start, state="disabled")
        self.start_button.pack(side="left")
        root.after(120, self.poll_events)

    @staticmethod
    def path_row(body, row, label, value, button_text, command):
        ttk.Label(body, text=label).grid(row=row, column=0, sticky="w", padx=(0, 12), pady=4)
        ttk.Entry(body, textvariable=value, state="readonly").grid(
            row=row, column=1, sticky="ew", padx=(0, 8), pady=4
        )
        button = ttk.Button(body, text=button_text, command=command)
        button.grid(row=row, column=2, sticky="ew", pady=4)
        return button

    def choose_video(self):
        filename = filedialog.askopenfilename(
            parent=self.root,
            title="Chọn video",
            filetypes=[("Video", "*.mp4 *.mkv *.mov *.avi *.webm *.m4v *.ts"), ("Tất cả tệp", "*")],
        )
        if not filename:
            return
        video = Path(filename)
        capture = cv2.VideoCapture(str(video))
        try:
            ok, frame = capture.read()
        finally:
            capture.release()
        if not ok:
            messagebox.showerror("Không mở được video", str(video), parent=self.root)
            return
        self.image = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        self.video_path.set(str(video))
        self.output_path.set(str(self.default_output(video)))
        self.set_region(FULL_FRAME)
        self.bar["value"] = 0
        self.start_button.state(["!disabled"])
        self.status.set("Sẵn sàng xuất phụ đề.")

    def choose_output(self):
        current = Path(self.output_path.get() or "phu-de.zh.srt")
        filename = filedialog.asksaveasfilename(
            parent=self.root, title="Lưu phụ đề SRT", defaultextension=".srt",
            initialdir=str(current.parent), initialfile=current.name,
            filetypes=[("Phụ đề SubRip", "*.srt")], confirmoverwrite=False,
        )
        if filename:
            self.output_path.set(filename)

    def draw_preview(self, _event=None):
        width, height = self.canvas.winfo_width(), self.canvas.winfo_height()
        self.canvas.delete("all")
        if self.image is None:
            self.canvas.create_text(
                width / 2, height / 2, text="Khung hình xem trước", fill="#d3dbed", font=("Segoe UI", 11)
            )
            return
        preview = self.image.copy()
        preview.thumbnail((width, height), Image.Resampling.LANCZOS)
        self.preview_photo = ImageTk.PhotoImage(preview)
        left, top = (width - preview.width) // 2, (height - preview.height) // 2
        self.image_bounds = left, top, preview.width, preview.height
        self.canvas.create_image(left, top, anchor="nw", image=self.preview_photo)
        self.selection = self.canvas.create_rectangle(0, 0, 0, 0, outline="#62eed1", width=2)
        self.draw_region(self.region)

    def draw_region(self, region):
        if self.selection is None:
            return
        left, top, width, height = self.image_bounds
        x, y, w, h = region
        self.canvas.coords(
            self.selection, left + x * width, top + y * height,
            left + (x + w) * width - 1, top + (y + h) * height - 1,
        )

    def set_region(self, region):
        self.region = region
        self.region_label.set({FULL_FRAME: "Toàn khung", BOTTOM: "40% dưới"}.get(region, "Vùng tự chọn"))
        self.draw_preview()

    def mouse_point(self, event):
        left, top, width, height = self.image_bounds
        return min(1, max(0, (event.x - left) / width)), min(1, max(0, (event.y - top) / height))

    def select_start(self, event):
        if self.image is not None and not self.busy:
            self.drag_start = self.mouse_point(event)

    def drag_region(self, event):
        x0, y0 = self.drag_start
        x1, y1 = self.mouse_point(event)
        return min(x0, x1), min(y0, y1), abs(x1 - x0), abs(y1 - y0)

    def select_move(self, event):
        if self.drag_start is not None:
            self.draw_region(self.drag_region(event))

    def select_end(self, event):
        if self.drag_start is None:
            return
        region = self.drag_region(event)
        self.drag_start = None
        if region[2] * self.image_bounds[2] >= 8 and region[3] * self.image_bounds[3] >= 8:
            self.set_region(region)
        else:
            self.draw_region(self.region)

    def set_busy(self, busy):
        self.busy = busy
        state = ["disabled"] if busy else ["!disabled"]
        for control in [*self.controls, self.start_button]:
            control.state(state)
        self.stop_button.state(["!disabled"] if busy else ["disabled"])

    def start(self):
        video, output = Path(self.video_path.get()), Path(self.output_path.get())
        try:
            if not video.is_file():
                raise ValueError(f"Không tìm thấy video: {video}")
            settings = Settings(
                float(self.interval.get().replace(",", ".")), self.region,
                float(self.confidence.get().replace(",", ".")),
            )
            validate_output(video, output, overwrite=True)
        except (OSError, ValueError) as error:
            messagebox.showerror("Kiểm tra thiết lập", str(error), parent=self.root)
            return

        overwrite = output.exists()
        if overwrite and not messagebox.askyesno(
            "Ghi đè tệp SRT", f"Thay thế tệp này?\n{output}", parent=self.root
        ):
            return
        self.cancel.clear()
        self.bar["value"] = 0
        self.set_busy(True)
        self.status.set("Đang mở video và nạp mô hình OCR…")
        Thread(target=self.extract, args=(video, output, settings, overwrite), daemon=True).start()

    def extract(self, video, output, settings, overwrite):
        def progress(time, duration, samples):
            self.events.put(("progress", time, duration))

        try:
            cues = extract_cues(video, settings, progress, self.cancel)
            if self.cancel.is_set():
                raise ExtractionCancelled()
            write_srt(output, cues, overwrite)
            self.events.put(("done", len(cues), output))
        except ExtractionCancelled:
            self.events.put(("stopped",))
        except Exception as error:
            self.events.put(("error", str(error)))

    def poll_events(self):
        try:
            while True:
                event, *data = self.events.get_nowait()
                if event == "progress":
                    if not self.cancel.is_set():
                        time, duration = data
                        if duration:
                            self.bar["value"] = min(100, 100 * time / duration)
                        self.status.set(f"Đang quét · {time:.1f} giây video")
                    continue
                self.set_busy(False)
                if self.closing:
                    self.root.destroy()
                    return
                if event == "done":
                    count, output = data
                    self.bar["value"] = 100
                    self.status.set(f"Đã lưu {count} đoạn phụ đề · {output.name}")
                else:
                    self.bar["value"] = 0
                    self.status.set("Đã dừng." if event == "stopped" else "Xuất phụ đề thất bại.")
                    if event == "error":
                        messagebox.showerror("Xuất phụ đề thất bại", data[0], parent=self.root)
        except Empty:
            pass
        self.root.after(120, self.poll_events)

    def stop(self):
        self.cancel.set()
        self.stop_button.state(["disabled"])
        self.status.set("Đang dừng…")

    def close(self):
        if self.busy:
            self.closing = True
            self.stop()
        else:
            self.root.destroy()


def run(default_output):
    root = tk.Tk()
    Window(root, default_output)
    root.mainloop()
