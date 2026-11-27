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

export function processIncomingTelemetry(
  rawInput: unknown,
  transport: 'mqtt_tls' | 'http_post' | 'simulator'
): IngestionOutcome {
  const parsed = TelemetryPacketSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(
      `Định dạng gói tin không hợp lệ: ${parsed.error.issues.map((i) => i.message).join('; ')}`
    );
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
      physical_check_status: 'flagged',
      physical_check_note: 'Từ chối thiết bị chưa đăng ký',
      clock_drift_sec: clockDriftSec,
      canonical_payload: canonicalizeTelemetry(fields),
      transport,
    });
    return { accepted: false, log, clock_drift_warning: false };
  }

  // Xác minh chữ ký ECDSA P-256
  const sigResult = verifyTelemetrySignature(fields, packet.sig, device.public_key_pem);
  if (!sigResult.valid) {
    const log = store.appendRawTelemetry({
      ...fields,
      server_received_at: serverReceivedAt,
      signature_b64: packet.sig,
      verification_status: 'rejected',
      reject_reason: 'Chữ ký thiết bị không khớp, bản ghi không được ghi vào kho.',
      physical_check_status: 'flagged',
      physical_check_note: 'Bỏ qua kiểm tra vật lý do chữ ký ECDSA sai',
      clock_drift_sec: clockDriftSec,
      canonical_payload: sigResult.canonical,
      transport,
    });
    return { accepted: false, log, clock_drift_warning: false };
  }

  // Chống trùng lặp & chống phát lại (Replay Attack)
  if (store.hasAcceptedSeq(packet.dev_id, packet.seq)) {
    const log = store.appendRawTelemetry({
      ...fields,
      server_received_at: serverReceivedAt,
      signature_b64: packet.sig,
      verification_status: 'rejected',
      reject_reason: `Từ chối gói tin trùng lặp / phát lại (dev_id=${packet.dev_id}, seq=${packet.seq} đã tồn tại).`,
      physical_check_status: 'flagged',
      physical_check_note: 'Bị chặn bởi quy tắc chống phát lại',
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
      physical_check_status: 'flagged',
      physical_check_note: 'Bị chặn bởi quy tắc seq tăng dần',
      clock_drift_sec: clockDriftSec,
      canonical_payload: sigResult.canonical,
      transport,
    });
    return { accepted: false, log, clock_drift_warning: false };
  }

  // Kiểm tra vật lý gói tin tức thời (đặc biệt cho kịch bản phát ngược > sản lượng Inverter)
  const snap = store.getSnapshot();
  const demo = snap.demo_mode;
  let physical_check_status: 'ok' | 'flagged' = 'ok';
  let physical_check_note = 'Thông số nằm trong ngưỡng vật lý';
  let demo_point: DemoPoint | undefined;

  if (demo.enabled) {
    const inverterW = demo.mock_inverter_w;
    const exportW =
      packet.power_w < 0 ? Math.abs(packet.power_w) : Math.max(0, inverterW - packet.power_w);
    const importW = packet.power_w > inverterW ? packet.power_w - inverterW : 0;
    const flagged = exportW > inverterW;
    const selfConsumedW = flagged ? 0 : Math.max(0, Math.round((inverterW - exportW) * 10) / 10);

    if (flagged) {
      physical_check_status = 'flagged';
      physical_check_note = `Bất thường vật lý: phát ngược lưới (${Math.round(exportW)} W) vượt sản lượng Inverter (${inverterW} W)`;
    } else {
      physical_check_note = `Hợp lệ · Tự dùng ${selfConsumedW} W / Inverter ${inverterW} W`;
    }

    demo_point = {
      ts: serverReceivedAt,
      inverter_w: inverterW,
      export_w: Math.round(exportW * 10) / 10,
      import_w: Math.round(importW * 10) / 10,
      self_consumed_w: selfConsumedW,
      flagged,
      flag_reason: flagged
        ? `Bất thường vật lý: Công suất phát lưới (${Math.round(exportW)} W) vượt sản lượng Inverter (${inverterW} W)!`
        : null,
      seq: packet.seq,
      sig_verified: true,
    };
  } else if (Math.abs(packet.power_w) > snap.site.cong_suat_kwp * 1150) {
    physical_check_status = 'flagged';
    physical_check_note = `Vượt ngưỡng công suất tối đa (${snap.site.cong_suat_kwp} kWp)`;
  }

  const log = store.appendRawTelemetry({
    ...fields,
    server_received_at: serverReceivedAt,
    signature_b64: packet.sig,
    verification_status: 'accepted',
    reject_reason: null,
    physical_check_status,
    physical_check_note,
    clock_drift_sec: clockDriftSec,
    canonical_payload: sigResult.canonical,
    transport,
  });

  if (demo_point) {
    store.pushDemoPoint(demo_point);
  }

  const clock_drift_warning = !packet.backfill && clockDriftSec > env.CLOCK_DRIFT_WARN_SEC;

  return { accepted: true, log, clock_drift_warning, demo_point };
}
