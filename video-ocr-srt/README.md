# OCR video tiếng Trung → SRT

Công cụ chạy trên máy để trích chữ Trung giản thể và phồn thể từ hình ảnh video. Phụ đề đầu ra là tệp `.srt` UTF-8, giữ chữ Trung cùng mốc thời gian. Bạn có thể nạp tệp này vào giao diện dịch của Translate GenZ để dịch sang tiếng Việt.

## Mở trên Windows

Mở đúp **start.cmd** trong thư mục này. Dự án dùng Python 3.12 và [uv](https://docs.astral.sh/uv/getting-started/installation/). Nếu chạy từ PowerShell ở thư mục gốc của repo, dùng các lệnh sau.

```powershell
cd video-ocr-srt
uv sync --locked --python 3.12
uv run --locked python app.py
```

Lần cài đầu cần mạng để tải Python và các gói. Gói RapidOCR đi kèm mô hình OCR CPU. Video và phụ đề được xử lý tại máy.

1. Bấm **Chọn video**. Khung xem trước hiển thị khung hình đầu của video.
2. Bấm **Phần dưới** để quét vùng phụ đề cuối màn hình, hoặc kéo chuột trên ảnh để khoanh vùng chữ. **Toàn khung** quét cả hình.
3. Bấm **Xuất SRT**. Với video `tap-01.mp4`, công cụ mặc định lưu `tap-01.zh.srt` cạnh video. Dùng **Lưu ở…** để chọn chỗ khác.

## Chạy bằng dòng lệnh

```powershell
# Quét toàn khung, mặc định một lần mỗi 0,4 giây
uv run --locked python app.py "D:\Video\tap-01.mp4"

# Quét phần dưới mỗi 0,2 giây và chỉ định tệp đầu ra
uv run --locked python app.py "D:\Video\tap-01.mp4" --bottom --interval 0.2 -o "D:\Video\tap-01.zh.srt"

# Khoanh vùng bằng x, y, chiều rộng và chiều cao theo tỷ lệ khung hình
uv run --locked python app.py "D:\Video\tap-01.mp4" --region 0.15,0.68,0.70,0.29 --confidence 0.55
```

Thêm `--overwrite` khi muốn thay thế tệp SRT đã có. Dùng `--help` để xem các tham số.

## Cách ghép phụ đề

- Công cụ quét chữ nhìn thấy trên khung hình và giữ các dòng có chữ Hán, kể cả số hoặc chữ Latin nằm trong cùng dòng.
- Nội dung giống nhau ở các lần quét liên tiếp được ghép thành một đoạn. Một lần hụt OCR giữa hai lần thấy cùng câu được nối lại để phụ đề ít nhấp nháy hơn.
- Mốc bắt đầu và kết thúc phụ thuộc vào khoảng quét. Chọn `0.2` hoặc `0.1` giây nếu câu xuất hiện nhanh. Khoanh sát vùng phụ đề giúp bỏ qua logo, watermark và chữ trong cảnh.
- Kết quả phụ thuộc độ nét, kích thước và độ tương phản của chữ. Giảm ngưỡng tin cậy dưới `0.6` khi bị bỏ sót, hoặc tăng nếu nhận nhầm nhiều.

Nhận diện dùng [RapidOCR](https://github.com/RapidAI/RapidOCR) với ONNX Runtime trên CPU. OpenCV đọc các khung hình và mốc thời gian video. Công cụ đọc chữ trên hình, còn lời thoại chỉ có trong âm thanh cần công cụ nhận dạng giọng nói.
