# Translate Gen Z

Ứng dụng dịch tiếng Trung sang tiếng Việt cho văn bản, chương truyện và phụ đề. Gemini và OpenAI đều dùng ngữ cảnh, tên nhân vật, xưng hô và thuật ngữ đã chốt trong từng bộ truyện. Văn phong **Tự nhiên + slang Việt** ưu tiên bản dịch đúng ý, dễ đọc rồi mới dùng tiếng lóng hoặc câu nói theo trend khi hợp giọng nhân vật.

Cả **Bản dịch** và **Bộ nhớ truyện** dùng giao diện tối mặc định.

## Cài đặt

Cần Git, Node.js **22.19.0 trở lên**, npm và ít nhất một khóa API. [Tạo khóa Gemini](https://ai.google.dev/gemini-api/docs/api-key) · [Tạo khóa OpenAI](https://developers.openai.com/api/docs/quickstart)

```powershell
git clone https://github.com/kOanhNe/translate-genz.git
cd translate-genz
npm ci
Copy-Item .env.example .env
```

Trên macOS hoặc Linux, thay lệnh `Copy-Item` bằng `cp .env.example .env`. Thêm khóa vào `.env` hoặc dùng phần **Secrets** của môi trường chạy. Thêm cả hai khóa để dùng dự phòng tự động. Giữ khóa trong cấu hình máy chủ và ngoài lịch sử Git.

| Biến môi trường | Công dụng |
| --- | --- |
| `GEMINI_API_KEY` | Khóa để gọi Gemini |
| `OPENAI_API_KEY` | Khóa để chọn mô hình OpenAI hoặc bật dự phòng |
| `PORT` | Cổng máy chủ, mặc định `3000` |
| `GEMINI_MODEL` | Mô hình ưu tiên để dịch, mặc định `gemini-4-hydrogen` |
| `OPENAI_MODELS` | Danh sách ID mô hình hỗ trợ Structured Outputs, phân cách bằng dấu phẩy. Mặc định `gpt-6-luna,gpt-6.2-sol`. Chế độ tự động dùng ID đầu tiên khi cần OpenAI |

Chạy ứng dụng ở chế độ phát triển.

```powershell
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000), hoặc dùng cổng đã đặt trong `.env`. Khởi động lại máy chủ sau khi đổi khóa, mô hình hoặc cổng.

Để chạy bản production, tạo bản build rồi khởi động máy chủ.

```powershell
npm run build
npm start
```

## Dịch văn bản và phụ đề

1. Dán nguyên văn tiếng Trung vào ô bên trái hoặc chọn **Mở tệp** để đọc tệp UTF-8 `.txt`, `.srt` hoặc `.vtt`.
2. Chọn văn phong, hồ sơ truyện và **Mô hình dịch**. Nếu dịch tiếp một chương, chọn đúng hồ sơ để dùng lại tên riêng, ngôi ba, xưng hô và thuật ngữ.
3. Bấm **Dịch sang tiếng Việt** hoặc nhấn **Ctrl / ⌘ + Enter**. Dùng **Esc** để dừng yêu cầu đang chạy.
4. Sao chép bản dịch từ ô bên phải. Với SRT và VTT, máy chủ dịch phần lời thoại và giữ chỉ mục, mốc thời gian cùng cấu trúc dòng của tệp.

**Tự động** ưu tiên Gemini. Khi các mô hình Gemini khả dụng báo hết hạn ngạch, quá tải hoặc gặp lỗi kết nối tạm thời, máy chủ chuyển phần đang dịch và các phần tiếp theo sang mô hình OpenAI dự phòng. Nếu chỉ cấu hình OpenAI, **Tự động** dùng OpenAI ngay. Chọn tên mô hình để dùng trực tiếp. Mô hình đã dịch và thông báo chuyển dự phòng hiển thị bên dưới kết quả.

Khi một câu có thể vắt qua nhiều mốc, máy chủ đưa cả câu vào ngữ cảnh và yêu cầu AI chia lời Việt lại theo từng dòng gốc. Mục cảnh báo tốc độ đọc nêu các đoạn vượt ngưỡng tham khảo 17 ký tự/giây. Bản dịch vẫn giữ nguyên các mốc. [Hướng dẫn phụ đề tiếng Việt của Netflix](https://partnerhelp.netflixstudios.com/hc/en-us/articles/220447048-Vietnamese-Timed-Text-Style-Guide)

Với phụ đề dài, trình duyệt gửi từng lô và hiển thị tiến độ. Ngữ cảnh liền trước và liền sau được dùng để nối mạch lời thoại, rồi các dòng đã dịch được chép về đúng vị trí trong tệp gốc.

Chọn **Tự nhiên** để dùng lối diễn đạt thông thường, hoặc **Tự nhiên + slang Việt** để nhấn chất cà khịa, hài hước và khẩu ngữ ở những câu phù hợp. Chỉnh **Độ bắt trend** ngay cạnh **Văn phong**. Mức **Đậm** dùng đa dạng slang khi cảnh có nhiều lượt thoại phù hợp. Mức **Tắt** giữ sắc thái bằng cách nói thông thường. Máy chủ chỉ gọi lượt sửa chữ sót khi bản dịch còn chữ Hán hoặc Hangul ngoài tên và thuật ngữ đã chốt.

Trong **Tùy chọn dịch**, **Cách diễn đạt → Sát nguyên tác** mặc định dịch cả lời chửi và từ nhạy cảm theo đúng nghĩa, đúng mức độ. Chọn **Nói giảm cho quảng cáo** nếu muốn dùng từ nhẹ hơn.

### Trích chữ Trung từ video

Dùng công cụ OCR trong [video-ocr-srt](video-ocr-srt/README.md) để khoanh vùng chữ xuất hiện trên khung hình và xuất tệp `.zh.srt` có mốc thời gian. Sau đó chọn **Mở tệp** trong Translate Gen Z để dịch phụ đề.

## Bộ nhớ truyện

Mở **Bộ nhớ truyện** và chọn hồ sơ đang dịch. Nút **Quản lý** cạnh danh sách hồ sơ mở các thao tác tạo, đổi tên và xóa. Khi xóa hồ sơ cuối cùng, ứng dụng mở một hồ sơ trống. Bảng có ba trang để xem, tìm và sửa từng dòng.

| Trang | Các mục đã lưu |
| --- | --- |
| **Nhân vật** | Tên gốc, tên Việt, ngôi ba, vai trò, biệt danh và ghi chú |
| **Xưng hô** | Nhân vật A, nhân vật B, cách A nói với B, cách B nói với A, ngôi ba, bối cảnh và ghi chú |
| **Thuật ngữ truyện** | Tên trường, địa danh, cảnh hoặc sự kiện, tổ chức, vật phẩm, hệ thống và cách dịch đã chốt |

Ví dụ, Trần Uyên nói với Thiên Hạ **ta – nàng**, chiều ngược lại **ta – chàng**. Có thể lưu ngôi ba của Trần Uyên là `hắn / chàng ấy` và của Thiên Hạ là `nàng ấy`. Sửa cột ngôi ba trong bảng xưng hô sẽ cập nhật hồ sơ của người tương ứng.

Khi bật **Tự lưu mục AI phát hiện**, ứng dụng bổ sung các mục có căn cứ sau mỗi lượt dịch. Các cách dịch và xưng hô đã sửa tay được ưu tiên. Trong bảng **Nhân vật**, bấm nút cây bút để chỉnh sửa hoặc chuyển một mục phân loại sai sang **Thuật ngữ truyện**. Bảng Thuật ngữ có bộ lọc **Vật phẩm / phần thưởng**.

Mở **Gộp tên trùng** trong bảng **Nhân vật** để duyệt các cặp. Chọn dòng giữ lại rồi bấm **Gộp cặp này**. Tên gốc khác và biệt danh được lưu vào dòng giữ lại, kèm ngôi ba, ghi chú và liên kết xưng hô. Dùng **Hoàn tác gộp** trước khi lưu thay đổi mới vào bảng Nhân vật hoặc Xưng hô.

### Lưu trữ, sao lưu và chuyển máy

Hồ sơ chính nằm trong **IndexedDB của trình duyệt**. Dữ liệu cũ được đọc lại khi mở bản mới bằng cùng địa chỉ và cùng hồ sơ trình duyệt. `http://localhost:3000` và `http://127.0.0.1:3000` là hai vùng lưu riêng. Đổi cổng, đổi trình duyệt hoặc xóa dữ liệu trang cũng ảnh hưởng đến hồ sơ đang thấy.

Các thao tác sao lưu nằm trong **Bộ nhớ truyện → Thiết lập hồ sơ và sao lưu**.

- **Xuất File JSON** tải toàn bộ hồ sơ truyện xuống máy. Dùng file này khi cập nhật app, đổi cổng hoặc chuyển sang máy khác.
- **Nhập File JSON** thay toàn bộ danh sách truyện hiện tại bằng dữ liệu trong file.
- **Tạo bản sao** lưu một bản chụp trong cùng trình duyệt. **Khôi phục bản sao** thay danh sách hiện tại bằng bản chụp đã lưu.

Nếu sau khi mở app chỉ thấy hồ sơ mặc định, kiểm tra địa chỉ và hồ sơ trình duyệt cũ trước khi ghi bản sao mới. Khi đọc dữ liệu gặp lỗi, bản hiện tại có thể lưu lại hồ sơ mặc định. Bản JSON đã xuất là phương án phục hồi độc lập với dữ liệu trình duyệt.

## Kiểm tra và đánh giá chất lượng

```powershell
npm run lint
npm test
npm run build
```

Để so chất lượng trên Gemini thật, chạy máy chủ đã cấu hình khóa rồi mở terminal khác và thử một ca.

```powershell
npm run eval:translation -- quantity
```

Bỏ `quantity` để chạy toàn bộ bộ kiểm thử Trung–Việt, gồm các ca tái hiện lỗi OCR, đổi người nói, chơi chữ và câu qua nhiều mốc SRT. Lệnh dịch một lần mỗi ca và in kết quả cùng bản tham chiếu. Với SRT, lệnh kiểm tra cấu trúc và báo số mục có tốc độ đọc cao. Nếu máy chủ dùng cổng khác `3000`, đặt `PORT` tương ứng. [Bộ kiểm thử Trung–Việt](tests/fixtures/chineseVietnameseQuality.ts)

Thêm `--judge` để Gemini chấm theo thang 0–4 trên từng tiêu chí **đúng nghĩa**, **đúng xưng hô** và **đọc tự nhiên**. Tùy chọn này dùng thêm một lượt gọi Gemini mỗi ca và đọc khóa từ `GEMINI_API_KEY`. Có thể đặt `GEMINI_EVAL_MODEL` để chọn mô hình chấm. Khi chạy một phiên bản khác ở cổng riêng, dùng `--baseline-port` để so hai bản.

```powershell
npm run eval:translation -- srt-continuation --judge
npm run eval:translation -- srt-continuation --baseline-port 3001 --judge
npm run eval:translation -- --cases ./ca-dich-thuc-te.json --judge
```

Tệp ca riêng là mảng JSON. Mỗi mục có bốn trường chuỗi `id`, `source`, `reference` và `focus`. Có thể thêm `novelGenre`, `characterNames` và `characterRelationships` theo cấu trúc của hồ sơ để kiểm tra xưng hô.

## Mã nguồn chính

| Đường dẫn | Nội dung |
| --- | --- |
| [`server.ts`](server.ts) | API dịch, xử lý phụ đề, chia đoạn và chọn Gemini hoặc OpenAI |
| [`src/translationMemory.ts`](src/translationMemory.ts) | Lọc và đưa bộ nhớ truyện liên quan vào yêu cầu dịch |
| [`src/translationReview.ts`](src/translationReview.ts) | Gợi ý ngữ pháp, đối chiếu với nguyên văn và kiểm tra kết quả |
| [`src/services/storage.ts`](src/services/storage.ts) | Đọc, lưu và sao lưu hồ sơ trong trình duyệt |

## Tham khảo

- Trình bày đối chiếu nguyên văn và bản dịch. [BothLang](https://bothlang.com/blog/en/how-to-translate-github-zh-to-vi)
- Nghĩa của từ theo ví dụ và cấu trúc ngữ pháp. [Hanzii](https://web-dev.hanzii.net/other/help/?hl=vi)
- Bộ câu đối chiếu cho đánh giá dịch máy và ví dụ so sánh mô hình Trung–Việt. [Tatoeba Challenge](https://github.com/Helsinki-NLP/Tatoeba-Challenge) · [Dự án của Tuevu110405](https://github.com/Tuevu110405/Machine-translation-Chinese-to-Vietnamese-)
