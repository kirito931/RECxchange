import { z } from 'zod';
import { env } from '../config/env.js';
import { canonicalizeTelemetry, verifyTelemetrySignature } from '../crypto/signing.js';
import { store } from '../storage/store.js';
import type { DemoPoint, RawTelemetryLog, TelemetryDataFields } from '../types.js';

export const TelemetryPacketSchema = z.object({
  site_id: z.string().min(1),
  dev_id: z.string().min(1),
  seq: z.number().int().nonnegative(),
  ts: z.string().min(10),
  imp_kwh: z.number().nonnegative(),
  exp_kwh: z.number().nonnegative(),
  power_w: z.number(),
  backfill: z.boolean().default(false),
  sig: z.string().min(1),
});

export interface IngestionOutcome {
  accepted: boolean;
  log: RawTelemetryLog;
  clock_drift_warning: boolean;
  demo_point?: DemoPoint;
}

/**
 * Pipeline chuẩn hóa xử lý gói tin từ ESP32-S3 (dùng chung cho MQTT TLS và HTTP POST):
 * 1. Validate cấu trúc JSON (IT-02)
 * 2. Tìm khóa công khai ECDSA P-256 của thiết bị
 * 3. Xác minh chữ ký ECDSA P-256 + SHA-256 trên chuỗi Canonical JSON (IT-03)
 * 4. Kiểm tra chống phát lại & trùng lặp theo (dev_id, seq) (IT-04)
 * 5. Kiểm tra lệch đồng hồ RTC vs Server > 60 giây (IT-05)
 * 6. Nếu đang bật Demo Mode ("Bật đèn"): cập nhật E_tự_dùng realtime & kiểm tra bán lưới > Inverter (IT-06)
 */
export function processIncomingTelemetry(
  rawInput: unknown,
  transport: 'mqtt_tls' | 'http_post' | 'simulator'
): IngestionOutcome {
  const parsed = TelemetryPacketSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(`Định dạng gói tin không hợp lệ: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
  }

  const packet = parsed.data;
  const fields: TelemetryDataFields = {
    site_id: packet.site_id,
    dev_id: packet.dev_id,
    seq: packet.seq,
    ts: packet.ts,
    imp_kwh: packet.imp_kwh,
    exp_kwh: packet.exp_kwh,
    power_w: packet.power_w,
    backfill: packet.backfill,
  };

  const serverReceivedAt = new Date().toISOString();
  const deviceMs = Date.parse(packet.ts);
  const clockDriftSec = Number.isFinite(deviceMs)
    ? Math.round(Math.abs(Date.now() - deviceMs) / 1000)
    : 9999;

  const device = store.getDevice(packet.dev_id);
  if (!device) {
    const log = store.appendRawTelemetry({
      ...fields,
      server_received_at: serverReceivedAt,
      signature_b64: packet.sig,
      verification_status: 'rejected',
      reject_reason: `Thiết bị chưa được đăng ký khóa công khai (${packet.dev_id}).`,
      clock_drift_sec: clockDriftSec,
      canonical_payload: canonicalizeTelemetry(fields),
      transport,
    });
    return { accepted: false, log, clock_drift_warning: false };
  }

  // Bước 3: Xác minh chữ ký ECDSA P-256
  const sigResult = verifyTelemetrySignature(fields, packet.sig, device.public_key_pem);
  if (!sigResult.valid) {
    const log = store.appendRawTelemetry({
      ...fields,
      server_received_at: serverReceivedAt,
      signature_b64: packet.sig,
      verification_status: 'rejected',
      reject_reason: 'Chữ ký thiết bị không khớp, bản ghi không được ghi vào kho.',
      clock_drift_sec: clockDriftSec,
      canonical_payload: sigResult.canonical,
      transport,
    });
    return { accepted: false, log, clock_drift_warning: false };
  }

  // Bước 4: Chống trùng lặp / chống tấn công phát lại (Replay Attack)
  if (store.hasAcceptedSeq(packet.dev_id, packet.seq)) {
    const log = store.appendRawTelemetry({
      ...fields,
      server_received_at: serverReceivedAt,
      signature_b64: packet.sig,
      verification_status: 'rejected',
      reject_reason: `Từ chối gói tin trùng lặp / phát lại (dev_id=${packet.dev_id}, seq=${packet.seq} đã tồn tại).`,
      clock_drift_sec: clockDriftSec,
      canonical_payload: sigResult.canonical,
      transport,
    });
    return { accepted: false, log, clock_drift_warning: false };
  }

  if (!packet.backfill && packet.seq <= device.last_seq) {
    const log = store.appendRawTelemetry({
      ...fields,
      server_received_at: serverReceivedAt,
      signature_b64: packet.sig,
      verification_status: 'rejected',
      reject_reason: `Từ chối gói tin phát lại: seq=${packet.seq} nhỏ hơn hoặc bằng last_seq=${device.last_seq}.`,
      clock_drift_sec: clockDriftSec,
      canonical_payload: sigResult.canonical,
      transport,
    });
    return { accepted: false, log, clock_drift_warning: false };
  }

  // Bước 5: Lưu bản ghi hợp lệ
  const log = store.appendRawTelemetry({
    ...fields,
    server_received_at: serverReceivedAt,
    signature_b64: packet.sig,
    verification_status: 'accepted',
    reject_reason: null,
    clock_drift_sec: clockDriftSec,
    canonical_payload: sigResult.canonical,
    transport,
  });

  const clock_drift_warning = !packet.backfill && clockDriftSec > env.CLOCK_DRIFT_WARN_SEC;

  // Bước 6: Nếu đang ở Chế độ Demo "Bật đèn" (IT-06), cập nhật biểu đồ realtime
  const demo = store.getSnapshot().demo_mode;
  let demo_point: DemoPoint | undefined;
  if (demo.enabled) {
    const inverterW = demo.mock_inverter_w;
    // Quy ước: power_w < 0 hoặc reverse_export_dpdt là phát ngược lên lưới (Export W)
    const exportW = packet.power_w < 0 ? Math.abs(packet.power_w) : Math.max(0, inverterW - packet.power_w);
    const importW = packet.power_w > inverterW ? packet.power_w - inverterW : 0;
    const flagged = exportW > inverterW;
    const selfConsumedW = flagged ? 0 : Math.max(0, Math.round((inverterW - exportW) * 10) / 10);
    demo_point = {
      ts: serverReceivedAt,
      inverter_w: inverterW,
      export_w: Math.round(exportW * 10) / 10,
      import_w: Math.round(importW * 10) / 10,
      self_consumed_w: selfConsumedW,
      flagged,
      flag_reason: flagged
        ? `Bất thường vật lý: Công suất phát lưới (${Math.round(exportW)}W) vượt sản lượng Inverter (${inverterW}W)!`
        : null,
      seq: packet.seq,
      sig_verified: true,
    };
    store.pushDemoPoint(demo_point);
  }

  return { accepted: true, log, clock_drift_warning, demo_point };
}
