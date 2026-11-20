# AI Translation Studio

Dịch thuật AI đa phong cách (Gen Z, Chuyên nghiệp, Công sở, Hằng ngày, Lóng Mỹ, Dã sử/Cổ đại, Thú thế, ABO, Niên đại) sử dụng Gemini API.

## Cấu hình môi trường (`dotenv`)

Ứng dụng sử dụng `dotenv` để tự động tải các biến môi trường từ tệp `.env`.

### 1. Tạo tệp `.env`

Sao chép từ `.env.example`:

```bash
cp .env.example .env
```

Cấu hình các biến trong `.env`:

```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
```

### 2. Tự động nạp biến môi trường trong `server.ts`

Trong `server.ts`, `dotenv.config()` được gọi ngay từ đầu tập tin để đảm bảo tất cả các API key và cấu hình hệ thống được khởi tạo chính xác:

```typescript
import dotenv from "dotenv";
dotenv.config();

const PORT = Number(process.env.PORT || 3000);
```

## Chạy ứng dụng

- Phát triển (Dev): `npm run dev`
- Build sản phẩm: `npm run build`
- Khởi chạy (Production): `npm run start`
