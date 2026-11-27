# Hướng dẫn Triển khai 100% trên Vercel + Supabase (Không cần Render)

Kiến trúc triển khai gọn nhất: **1 dự án duy nhất trên Vercel** (chạy đồng thời cả giao diện React và Node.js API `/api/v1/*`) + **Supabase PostgreSQL** làm cơ sở dữ liệu chống sửa.

---

## Bước 1: Tạo Cơ sở dữ liệu trên Supabase (Miễn phí)

1. Vào [supabase.com](https://supabase.com) → Đăng nhập bằng GitHub → **New Project** (khuyến nghị chọn Region **Singapore**).
2. Vào mục **SQL Editor** → **New query** → dán toàn bộ nội dung file [supabase/migrations/001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql) → bấm **Run**.
   - Các bảng `sites`, `devices`, `raw_telemetry_logs`, `hourly_records`, `hash_anchors`, `audit_links`, `access_audit_logs` cùng **Trigger cấm `UPDATE/DELETE` (Append-Only)** và **RLS 4 vai trò** sẽ được tạo tự động.
3. Vào **Project Settings → API** (hoặc **Connect**), lấy 2 thông số:
   - `Project URL` → dùng cho biến `SUPABASE_URL`
   - `service_role` secret key → dùng cho biến `SUPABASE_SERVICE_ROLE_KEY`

> *Lưu ý:* Nếu muốn xem web trước khi tạo Supabase, bạn vẫn có thể bỏ trống 2 biến này — API trên Vercel sẽ tự chạy chế độ Demo tạm với dữ liệu mẫu Nhà máy mẫu A 500 kWp. Khi thêm 2 biến Supabase vào, hệ thống tự động nạp dữ liệu vào PostgreSQL và lưu trữ vĩnh viễn!

---

## Bước 2: Deploy 1 lần duy nhất lên Vercel (Gồm cả Frontend + Backend API)

1. Vào [vercel.com](https://vercel.com) → Đăng nhập bằng GitHub `kirito931`.
2. Bấm **Add New…** → **Project** → **Import** repo **`kirito931/RECxchange`**.
3. **Giữ nguyên Root Directory là gốc repo (`./`)** — file `vercel.json` ở thư mục gốc đã cấu hình sẵn mọi thứ:
   - Tự build cả `backend` và `frontend`
   - Phục vụ React UI từ `frontend/dist`
   - Tự định tuyến mọi đường dẫn `/api/v1/*` vào Node.js Serverless Function (`api/index.mjs`) trên **cùng 1 tên miền** (không cần cấu hình `VITE_API_BASE_URL` hay CORS!).
4. Mở mục **Environment Variables**, thêm 2 biến Supabase vừa lấy ở Bước 1:
   - `SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` = `<service_role_key>`
5. Bấm **Deploy** → chờ ~1 phút là có ngay đường dẫn `https://recxchange-xxxx.vercel.app` chạy 24/7 cho cả Dashboard lẫn các đường dẫn kiểm toán chỉ đọc `/audit/:token`.

---

## Bước 3: Kết nối mạch ESP32-S3 của Khoa lên Vercel + Supabase (Không cần VPS/Render)

Có 2 cách ghép mạch ESP32-S3 cực gọn:
1. **Cách trực tiếp (Nhanh nhất):** ESP32-S3 gửi **HTTPS POST** (TLS 443) thẳng vào `https://<ten-mien-vercel>.vercel.app/api/v1/telemetry` → Vercel xác minh chữ ký ECDSA P-256 → ghi trực tiếp vào **Supabase PostgreSQL**.
2. **Cách giữ nguyên MQTT over TLS (cổng 8883 đúng mục `IT-01`):**
   - Tạo cụm miễn phí trên **EMQX Cloud Serverless** (`emqx.com/en/cloud`) bật cổng `8883 TLS`.
   - Trong EMQX Cloud, vào **Data Integration → Webhook**, trỏ tới `https://<ten-mien-vercel>.vercel.app/api/v1/telemetry` (method `POST`, body `${payload}`).
   - Mọi gói tin MQTT từ ESP32-S3 của Khoa sẽ tự động đẩy thẳng vào Vercel API → xác minh chữ ký → lưu Supabase mà **không cần thuê Render hay VPS**!

---

## Chạy thử trên máy cục bộ (khi cần dev)

```powershell
cd d:\RECxchange
npm install
npm run dev
```
- Frontend: `http://localhost:5173` | Backend API: `http://localhost:4000`
