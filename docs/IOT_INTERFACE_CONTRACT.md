# Hợp đồng Giao tiếp Kỹ thuật IoT Gateway (ESP32-S3 ↔ RECxchange Backend)

> Tài liệu chốt giao thức giữa **Khối Phần cứng (Khoa — ESP32-S3 + Chint DDSU666 RS485)** và **Khối Phần mềm (Tùng — Node.js + Supabase)** dựa theo bảng `4_Phoi_Hop_IT_va_Kich_Ban` (`IT-01` → `IT-07`).

---

## 1. Kênh truyền thông (IT-01)

Hệ thống hỗ trợ song song **2 kênh** dùng chung đúng 1 bộ xác minh & lưu trữ:

| Kênh | Địa chỉ / Topic | Bảo mật | Ghi chú |
| :--- | :--- | :--- | :--- |
| **MQTT over TLS (Chính thức)** | Host: HiveMQ Cloud / EMQX Serverless (`port 8883`)<br>Topic: `recxchange/{site_id}/{dev_id}/telemetry`<br>QoS: `1`, Retain: `false` | TLS 1.2+ (nhúng Root CA vào ESP32) + Username/Password thiết bị | Chuẩn cho mạch ESP32-S3 theo `IT-01` |
| **HTTP POST (Dự phòng / Test nhanh)** | `POST /api/v1/telemetry` (`Content-Type: application/json`) | HTTPS (TLS 443) khi deploy | Tiện test nhanh không cần MQTT Broker |

---

## 2. Định dạng JSON Payload (IT-02)

Mỗi gói tin gửi từ ESP32-S3 có **2 phần**: các trường dữ liệu đo (`payload`) và chữ ký điện tử (`sig`).

```json
{
  "site_id": "BD-001",
  "dev_id": "GW01",
  "seq": 1024,
  "ts": "2026-11-27T08:05:00Z",
  "imp_kwh": 123.45,
  "exp_kwh": 12.30,
  "power_w": 205.4,
  "backfill": false,
  "sig": "MEUCIQDx...Base64_ASN1_DER_Signature...=="
}
```

### Ý nghĩa các trường:
- `site_id`: Mã hệ thống (VD: `"BD-001"`).
- `dev_id`: Mã Gateway IoT (VD: `"GW01"`).
- `seq`: Số thứ tự gói tin nguyên dương tăng dần nghiêm ngặt (`seq > last_seq` với bản ghi trực tiếp; dùng cặp `(dev_id, seq)` để chống trùng lặp & chống tấn công phát lại Replay Attack).
- `ts`: Mốc thời gian chuẩn UTC theo ISO-8601 (`YYYY-MM-DDTHH:MM:SSZ`) lấy từ RTC DS3231 (đồng bộ NTP định kỳ). Nếu lệch > **60 giây** so với giờ server (trừ gói `backfill: true`), hệ thống ghi cảnh báo lệch đồng hồ (`IT-05`).
- `imp_kwh`: Chỉ số điện mua từ lưới tích lũy từ công tơ Chint DDSU666 (kWh).
- `exp_kwh`: Chỉ số điện phát lên lưới tích lũy từ công tơ Chint DDSU666 (kWh).
- `power_w`: Công suất tác dụng tức thời (W).
- `backfill`: `false` nếu gửi trực tiếp; `true` nếu xả bù từ bộ nhớ Flash LittleFS / thẻ SD sau khi mất Wi-Fi (`IT-04`).
- `sig`: Chữ ký ECDSA P-256 dạng **ASN.1 DER mã hóa Base64** (định dạng mặc định của `mbedtls_ecdsa_write_signature` trên ESP32 và `crypto.verify` trên Node.js).

---

## 3. Quy tắc Chuẩn hóa chuỗi ký (Canonical JSON) & Ký ECDSA P-256 (IT-03)

Để **ESP32-S3 (C/C++ `mbedTLS`)** và **Node.js Backend (`node:crypto`)** băm SHA-256 ra **trùng khớp 100% từng byte**, hai bên chốt **chính xác thứ tự khóa cố định, không khoảng trắng, số thực tối giản**:

Thứ tự 8 khóa theo bảng chữ cái (Alphabetical):
`backfill`, `dev_id`, `exp_kwh`, `imp_kwh`, `power_w`, `seq`, `site_id`, `ts`

### Chuỗi Canonical JSON mẫu (UTF-8):
```text
{"backfill":false,"dev_id":"GW01","exp_kwh":12.3,"imp_kwh":123.45,"power_w":205.4,"seq":1024,"site_id":"BD-001","ts":"2026-11-27T08:05:00Z"}
```

### Quy trình trên ESP32-S3 (`mbedTLS`):
1. Sinh cặp khóa **ECDSA P-256 (`MBEDTLS_ECP_DP_SECP256R1`)** một lần đầu tiên, lưu Private Key trong NVS Flash, xuất Public Key định dạng **PEM (`-----BEGIN PUBLIC KEY-----`)** gửi cho Backend đăng ký vào bảng `devices`.
2. Tạo chuỗi Canonical JSON bằng `snprintf` đúng thứ tự 8 khóa trên (dùng `%.2f` hoặc bỏ số 0 thừa khớp chuẩn JSON — khuyến nghị backend hỗ trợ verify đúng chuỗi raw hoặc chuẩn hóa số thống nhất; **quan trọng:** nếu ESP32 dùng `snprintf` với `%.2f` cho `exp_kwh`, `imp_kwh`, `power_w`, hãy gửi luôn số đó hoặc đảm bảo giá trị trong JSON khớp).
   > **Mẹo chống lệch định dạng số thực giữa C (`snprintf`) và JS (`JSON.stringify`):**
   > Backend RECxchange tự động thử xác minh theo **Canonical JSON chuẩn (`JSON.stringify` số rút gọn)** và dự phòng thêm định dạng **`%.2f` cố định 2 chữ số thập phân** (`toFixed(2)`), giúp firmware ESP32 viết bằng `snprintf` gần như không bao giờ bị lỗi sai chữ ký vì số `12.30` vs `12.3`!
3. Tính `SHA-256` trên chuỗi Canonical JSON (32 bytes).
4. Ký bằng `mbedtls_ecdsa_write_signature` → nhận chữ ký ASN.1 DER (70–72 bytes) → mã hóa **Base64** → gán vào trường `"sig"`.

---

## 4. Chế độ Demo "Bật đèn thì điện tự dùng tăng" (IT-06)

- Khi bật **Demo Mode** trên bảng điều khiển Web (tab *Sản lượng theo giờ*):
  - Backend giả lập sản lượng Điểm đo A (Inverter) cố định, mặc định **500 W** (có thể chỉnh ngay trên UI).
  - ESP32 gửi gói tin mỗi **5 giây** (thay vì 5 phút).
  - Khi bật bóng đèn 100W/200W trên bàn mica → công suất tải tăng, phần bán lưới giảm → **`Tự dùng = Tổng phát Inverter - Bán lưới`** nhảy tăng trực tiếp trên biểu đồ realtime sau 5 giây.
  - Khi gạt công tắc đảo chiều DPDT (hoặc dùng USB-RS485 bơm số phát lưới > 500W của Inverter) → Backend lập tức gắn cờ **Bất thường vật lý (`ban_luoi > tong_phat`)** và báo đỏ ngay trên bảng điều khiển.

---

## 5. Chạy thử Script giả lập ESP32 có sẵn

```bash
# 1. Gửi bản ghi hợp lệ có chữ ký ECDSA P-256 thật
npm run sim:normal

# 2. Chạy kịch bản Demo "Bật đèn" realtime mỗi 5 giây
npm run sim:demo

# 3. Giả lập mất mạng Wi-Fi rồi gửi bù 5 gói tin (backfill=true)
npm run sim:backfill

# 4. Giả lập tấn công: sai chữ ký, phát lại seq cũ, số bán lưới vô lý
npm run sim:attack
```
