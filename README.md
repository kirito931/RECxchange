# RECxchange — Nền tảng Đo lường, Đối chiếu & Lập Hồ sơ Điện sạch

> **Đo đúng, chứng minh đủ cho từng kWh điện sạch.**  
> **Cuộc thi:** Sáng tạo Xanh 2026 | **Đội thi:** GreenFarm  
> **Phân khúc mục tiêu:** Nhà máy xuất khẩu có hệ điện mặt trời áp mái **100 kWp – 1 MWp**

---

## Bốn nguyên tắc định vị cốt lõi
1. **Không cấp hay xác nhận chứng chỉ** — Chỉ chuẩn bị bộ hồ sơ bằng chứng điện sạch đúng chuẩn I-REC & GHG Protocol Scope 2.
2. **Không tạo token, không mua bán bản ghi** — Sử dụng cơ sở dữ liệu chỉ ghi thêm (append-only) nối chuỗi mã băm SHA-256.
3. **Chỉ đưa phần điện tự dùng vào hồ sơ** — Tách bạch `Tự dùng = Tổng phát - Bán lưới` theo từng giờ để chống tính hai lần.
4. **Số liệu chính thức từ công tơ đã kiểm định** — Bộ giám sát IoT tại điểm đấu nối là nguồn kiểm tra độc lập và ký dữ liệu ngay tại thiết bị.

---

## Kiến trúc công nghệ (v2.0)

| Thành phần | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Frontend Dashboard** | React 19 + TypeScript + Vite + Tailwind CSS + Recharts (Font Lexend) | 5 màn hình vận hành, chế độ Demo "Bật đèn" realtime, đường dẫn chỉ đọc `/audit/:token`, xuất hồ sơ PDF/CSV/JSON |
| **Backend API & Worker** | Node.js + Express + TypeScript (`node:crypto`, `mqtt`) | Nhận MQTT over TLS (cổng 8883) & HTTP POST, xác minh chữ ký ECDSA P-256, bộ máy đối chiếu 4 bước, chuỗi mã băm SHA-256, bài thử 20–10–10 |
| **Database & Bảo mật** | Supabase PostgreSQL (kèm Local Persistent Store dự phòng chạy demo ngay) | Lưu trữ chỉ ghi thêm (Append-Only Trigger), phân quyền 4 vai trò (Nhà máy / Đơn vị đăng ký / Kiểm toán viên / Quản trị) |
| **IoT Simulator** | Node.js CLI (`scripts/esp32-simulator.mjs`) | Giả lập mạch ESP32-S3 + Chint DDSU666 ký ECDSA P-256 thật cho 4 kịch bản demo & kiểm thử |

---

## Khởi chạy nhanh trên máy cục bộ

```powershell
cd d:\RECxchange
npm install
npm run dev
```

- **Web Dashboard:** `http://localhost:5173`
- **Backend API:** `http://localhost:4000`
- **Chạy kiểm thử tự động (bao gồm bài thử chống sửa 20–10–10):** `npm test`
- **Chạy giả lập ESP32-S3:** `npm run sim:normal` | `npm run sim:demo` | `npm run sim:backfill` | `npm run sim:attack`

---

## Tài liệu kỹ thuật
- [Hợp đồng giao tiếp IoT ESP32-S3 ↔ Backend](docs/IOT_INTERFACE_CONTRACT.md)
- [Hướng dẫn Deploy 100% trên Vercel + Supabase](docs/DEPLOY_GUIDE.md)
- [Schema Supabase PostgreSQL chống sửa](supabase/migrations/001_initial_schema.sql)

*(Mã nguồn bản thử nghiệm Python/Streamlit cũ được lưu nguyên vẹn tại nhánh git `legacy-python`.)*
