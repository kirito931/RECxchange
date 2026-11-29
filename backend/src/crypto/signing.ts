import crypto from 'node:crypto';
import type {
  ChainVerificationResult,
  HourlyRecord,
  HourlyRecordCore,
  TelemetryDataFields,
} from '../types.js';

export const GENESIS_HASH = '0'.repeat(64);

/**
 * Chuẩn hóa chuỗi JSON theo thứ tự 8 khóa cố định (Alphabetical, không khoảng trắng)
 * Khớp 100% giữa ESP32-S3 (mbedTLS) và Node.js Backend (IT-03).
 */
export function canonicalizeTelemetry(data: TelemetryDataFields): string {
  return JSON.stringify({
    backfill: Boolean(data.backfill),
    dev_id: String(data.dev_id),
    exp_kwh: Number(data.exp_kwh),
    imp_kwh: Number(data.imp_kwh),
    power_w: Number(data.power_w),
    seq: Number(data.seq),
    site_id: String(data.site_id),
    ts: String(data.ts),
  });
}

/**
 * Dự phòng định dạng %.2f cho firmware C trên ESP32 dùng snprintf.
 */
export function canonicalizeTelemetryFixed2(data: TelemetryDataFields): string {
  return (
    `{"backfill":${Boolean(data.backfill) ? 'true' : 'false'},` +
    `"dev_id":${JSON.stringify(String(data.dev_id))},` +
    `"exp_kwh":${Number(data.exp_kwh).toFixed(2)},` +
    `"imp_kwh":${Number(data.imp_kwh).toFixed(2)},` +
    `"power_w":${Number(data.power_w).toFixed(2)},` +
    `"seq":${Math.trunc(Number(data.seq))},` +
    `"site_id":${JSON.stringify(String(data.site_id))},` +
    `"ts":${JSON.stringify(String(data.ts))}}`
  );
}

/**
 * Sinh cặp khóa ECDSA P-256 (secp256r1 / prime256v1)
 */
export function generateDeviceKeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

/**
 * Ký gói telemetry bằng ECDSA P-256 + SHA-256 (DER -> Base64)
 */
export function signTelemetry(data: TelemetryDataFields, privateKeyPem: string): {
  canonical: string;
  sig: string;
} {
  const canonical = canonicalizeTelemetry(data);
  const signature = crypto.sign('sha256', Buffer.from(canonical, 'utf8'), {
    key: privateKeyPem,
  });
  return { canonical, sig: signature.toString('base64') };
}

/**
 * Xác minh chữ ký ECDSA P-256 + SHA-256 từ thiết bị ESP32-S3
 */
export function verifyTelemetrySignature(
  data: TelemetryDataFields,
  sigB64: string,
  publicKeyPem: string
): { valid: boolean; canonical: string } {
  const canonical = canonicalizeTelemetry(data);
  if (!sigB64 || !publicKeyPem) {
    return { valid: false, canonical };
  }

  let sigBuf: Buffer;
  try {
    sigBuf = Buffer.from(sigB64, 'base64');
    if (sigBuf.length < 32) return { valid: false, canonical };
  } catch {
    return { valid: false, canonical };
  }

  try {
    const okStd = crypto.verify('sha256', Buffer.from(canonical, 'utf8'), publicKeyPem, sigBuf);
    if (okStd) return { valid: true, canonical };

    // Dự phòng định dạng snprintf %.2f trên ESP32
    const fixed2 = canonicalizeTelemetryFixed2(data);
    const okFixed = crypto.verify('sha256', Buffer.from(fixed2, 'utf8'), publicKeyPem, sigBuf);
    if (okFixed) return { valid: true, canonical: fixed2 };

    return { valid: false, canonical };
  } catch {
    return { valid: false, canonical };
  }
}

/**
 * Chuẩn hóa mọi chuỗi thời gian ISO (UTC +00:00 / Z hoặc +07:00 từ Postgres timestamptz)
 * về đúng định dạng cố định UTC+7: YYYY-MM-DDTHH:mm:ss+07:00 (không phụ thuộc múi giờ máy chủ).
 */
export function normalizeIsoUtc7(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const vn = new Date(ms + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${vn.getUTCFullYear()}-${pad(vn.getUTCMonth() + 1)}-${pad(vn.getUTCDate())}` +
    `T${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())}:${pad(vn.getUTCSeconds())}+07:00`
  );
}

function normalizeHashNumber(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  // Loại bỏ -0 và sai số chuỗi numeric("22.000") của Postgres
  const rounded = Number(n.toFixed(6));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Tính mã băm SHA-256 nối chuỗi cho bản ghi kho lưu trữ chống sửa (Append-Only):
 * Hash_h = SHA-256(dữ liệu chuẩn hóa bản ghi h + Hash_{h-1})
 */
export function computeHourlyRecordHash(core: HourlyRecordCore, prevHash: string): string {
  const ordered = {
    adjustment_reason: core.adjustment_reason ?? null,
    ban_luoi_kwh: normalizeHashNumber(core.ban_luoi_kwh),
    bat_dau: normalizeIsoUtc7(core.bat_dau),
    evidence_note: core.evidence_note ?? null,
    flag_reasons: core.flag_reasons ?? [],
    giam_sat_ban_luoi_kwh: normalizeHashNumber(core.giam_sat_ban_luoi_kwh),
    ket_thuc: normalizeIsoUtc7(core.ket_thuc),
    lech_nguon_pct: normalizeHashNumber(core.lech_nguon_pct),
    ma_he: core.ma_he,
    mua_luoi_kwh: normalizeHashNumber(core.mua_luoi_kwh),
    muc_du_lieu: core.muc_du_lieu,
    nguon_ban_luoi: core.nguon_ban_luoi,
    nguon_tong_phat: core.nguon_tong_phat,
    record_type: core.record_type,
    ref_record_id:
      core.ref_record_id !== null && core.ref_record_id !== undefined
        ? Number(core.ref_record_id)
        : null,
    tong_phat_kwh: normalizeHashNumber(core.tong_phat_kwh),
    trang_thai: core.trang_thai,
    tu_dung_kwh: normalizeHashNumber(core.tu_dung_kwh),
  };
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(ordered) + '|' + prevHash, 'utf8')
    .digest('hex');
}

/**
 * Kiểm toán toàn vẹn chuỗi SHA-256 toàn bộ bản ghi trong kho lưu trữ
 */
export function verifyHashChain(records: HourlyRecord[]): ChainVerificationResult {
  const sorted = [...records].sort((a, b) => a.chain_index - b.chain_index);
  const broken: number[] = [];
  const issues: ChainVerificationResult['issues'] = [];

  let expectedPrev = GENESIS_HASH;

  for (const rec of sorted) {
    if (rec.prev_hash !== expectedPrev) {
      broken.push(rec.chain_index);
      issues.push({
        chain_index: rec.chain_index,
        record_id: rec.id,
        reason: `Đứt liên kết prev_hash tại bản ghi #${rec.chain_index} (kỳ vọng ${expectedPrev.slice(0, 12)}..., thực tế ${rec.prev_hash.slice(0, 12)}...)`,
      });
    }

    const recomputed = computeHourlyRecordHash(rec, rec.prev_hash);
    if (recomputed !== rec.record_hash) {
      if (!broken.includes(rec.chain_index)) broken.push(rec.chain_index);
      issues.push({
        chain_index: rec.chain_index,
        record_id: rec.id,
        reason: `Sai lệch SHA-256 tại bản ghi #${rec.chain_index} — dữ liệu đã bị sửa trái phép sau khi lưu`,
      });
    }

    expectedPrev = rec.record_hash;
  }

  return {
    valid: broken.length === 0,
    total_checked: sorted.length,
    broken_indices: broken,
    head_hash: sorted.length > 0 ? sorted[sorted.length - 1].record_hash : null,
    verified_at: new Date().toISOString(),
    issues,
  };
}
