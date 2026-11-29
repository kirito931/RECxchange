import crypto from 'node:crypto';
import {
  GENESIS_HASH,
  computeHourlyRecordHash,
  generateDeviceKeyPair,
  signTelemetry,
} from '../crypto/signing.js';
import { reconcileHourlyRecord, reconcileMonthlyBill } from '../engine/reconciliation.js';
import type {
  AccessAuditLog,
  AuditLink,
  DemoModeState,
  Device,
  HashAnchor,
  HourlyRecord,
  IssueReport,
  MonthlyBillSummary,
  RawTelemetryLog,
  Site,
  TelemetryDataFields,
} from '../types.js';

export interface StoreSnapshot {
  site: Site;
  devices: Device[];
  raw_telemetry_logs: RawTelemetryLog[];
  hourly_records: HourlyRecord[];
  hash_anchors: HashAnchor[];
  audit_links: AuditLink[];
  access_audit_logs: AccessAuditLog[];
  monthly_bill: MonthlyBillSummary;
  monthly_bills_by_period: Record<string, MonthlyBillSummary>;
  issue_reports: IssueReport[];
  demo_mode: DemoModeState;
  tampered_simulation: {
    active: boolean;
    tampered_chain_index: number | null;
    original_tu_dung_kwh: number | null;
  };
}

/**
 * Tạo dữ liệu mẫu chuẩn cho Nhà máy mẫu A:
 * - Nhà máy mẫu A · Hệ áp mái 500 kWp (Ngày 15/01/2026)
 * - Tổng sản lượng trong ngày = 2.315 kWh (13 giờ có nắng: 6h -> 18h)
 * - 11/13 giờ khớp đủ 3 nguồn; 2 giờ bị gắn cờ (10h và 14h: lệch công tơ > 5%)
 * - 1 bản ghi giả lúc 14:02 bị từ chối do chữ ký ECDSA P-256 không khớp
 */
export function createSeedSnapshot(): StoreSnapshot {
  const site: Site = {
    ma_he: 'BD-001',
    ten_nha_may: 'Nhà máy mẫu A',
    nganh_hang: 'Dệt may xuất khẩu',
    dia_diem: 'KCN VSIP 1, Bình Dương',
    cong_suat_kwp: 500,
    ngay_van_hanh: '2025-06-15',
    chu_so_huu: 'Nhà máy tự đầu tư & tự tiêu thụ',
    phan_loai_ho_tro: 'khong_duoc_ho_tro',
    so_hieu_cong_to: 'EVN-BD-2025-88412',
    han_kiem_dinh_cong_to: '2028-06-15',
    hang_inverter: 'Huawei FusionSolar (SUN2000-100KTL)',
    nguong_lech_pct: 5,
    he_so_phat_thai_luoi: 0.681,
  };

  const keys = generateDeviceKeyPair();
  const device: Device = {
    dev_id: 'GW01',
    site_id: site.ma_he,
    model: 'ESP32-S3 + Chint DDSU666 RS485 (2 chiều)',
    public_key_pem: keys.publicKeyPem,
    private_key_pem_demo: keys.privateKeyPem,
    last_seq: 1024,
    last_seen_at: '2026-01-15T11:00:00.000Z',
    firmware_version: 'v1.0.0-poc',
    is_active: true,
  };

  // Tổng 13 giờ từ 6h đến 18h có tổng tong_phat_kwh = đúng 2315.0 kWh
  const hourlyRaw: Array<{
    hour: number;
    gen: number;
    exp: number;
    imp: number;
    iotExp: number;
  }> = [
    { hour: 6, gen: 22, exp: 1.2, imp: 145.0, iotExp: 1.22 },
    { hour: 7, gen: 88, exp: 5.8, imp: 132.4, iotExp: 5.9 },
    { hour: 8, gen: 165, exp: 14.5, imp: 118.0, iotExp: 14.2 },
    { hour: 9, gen: 242, exp: 22.0, imp: 102.5, iotExp: 22.4 },
    { hour: 10, gen: 298, exp: 28.4, imp: 96.2, iotExp: 31.8 }, // Lệch 11.97% -> gắn cờ!
    { hour: 11, gen: 345, exp: 35.1, imp: 88.4, iotExp: 34.6 },
    { hour: 12, gen: 360, exp: 38.2, imp: 82.0, iotExp: 38.7 },
    { hour: 13, gen: 325, exp: 31.5, imp: 86.1, iotExp: 31.9 },
    { hour: 14, gen: 185, exp: 24.0, imp: 108.5, iotExp: 27.6 }, // Lệch 15.0% -> gắn cờ!
    { hour: 15, gen: 138, exp: 11.4, imp: 119.0, iotExp: 11.2 },
    { hour: 16, gen: 86, exp: 6.2, imp: 128.8, iotExp: 6.1 },
    { hour: 17, gen: 45, exp: 2.1, imp: 138.4, iotExp: 2.15 },
    { hour: 18, gen: 16, exp: 0.4, imp: 148.0, iotExp: 0.4 },
  ];
  // Kiểm tra tổng: 22+88+165+242+298+345+360+325+185+138+86+45+16 = 2315 kWh

  const hourly_records: HourlyRecord[] = [];
  let prevHash = GENESIS_HASH;
  let idCounter = 1;

  for (const row of hourlyRaw) {
    const hStart = String(row.hour).padStart(2, '0');
    const hEnd = String(row.hour + 1).padStart(2, '0');
    const core = reconcileHourlyRecord(
      {
        ma_he: site.ma_he,
        bat_dau: `2026-01-15T${hStart}:00:00+07:00`,
        ket_thuc: `2026-01-15T${hEnd}:00:00+07:00`,
        tong_phat_kwh: row.gen,
        ban_luoi_kwh: row.exp,
        mua_luoi_kwh: row.imp,
        giam_sat_ban_luoi_kwh: row.iotExp,
        nguon_tong_phat: 'inverter_api',
        nguon_ban_luoi: 'cong_to',
        muc_du_lieu: 'gio',
      },
      site
    );
    const record_hash = computeHourlyRecordHash(core, prevHash);
    hourly_records.push({
      ...core,
      id: idCounter,
      chain_index: idCounter,
      prev_hash: prevHash,
      record_hash,
      created_at: `2026-01-15T${hEnd}:01:05+07:00`,
    });
    prevHash = record_hash;
    idCounter++;
  }

  // Bản ghi telemetry thô mẫu: 2 bản ghi hợp lệ + 1 bản ghi giả lúc 14:02 bị từ chối
  const raw_telemetry_logs: RawTelemetryLog[] = [];
  const validPacket1: TelemetryDataFields = {
    site_id: site.ma_he,
    dev_id: device.dev_id,
    seq: 1023,
    ts: '2026-01-15T06:55:00Z',
    imp_kwh: 15240.12,
    exp_kwh: 1185.4,
    power_w: 318400,
    backfill: false,
  };
  const signed1 = signTelemetry(validPacket1, keys.privateKeyPem);
  raw_telemetry_logs.push({
    id: 1,
    ...validPacket1,
    server_received_at: '2026-01-15T06:55:02Z',
    signature_b64: signed1.sig,
    verification_status: 'accepted',
    reject_reason: null,
    physical_check_status: 'ok',
    physical_check_note: 'Thông số nằm trong ngưỡng vật lý',
    clock_drift_sec: 2,
    canonical_payload: signed1.canonical,
    transport: 'mqtt_tls',
  });

  const validPacket2: TelemetryDataFields = {
    site_id: site.ma_he,
    dev_id: device.dev_id,
    seq: 1024,
    ts: '2026-01-15T07:00:00Z',
    imp_kwh: 15248.95,
    exp_kwh: 1188.2,
    power_w: 312600,
    backfill: false,
  };
  const signed2 = signTelemetry(validPacket2, keys.privateKeyPem);
  raw_telemetry_logs.push({
    id: 2,
    ...validPacket2,
    server_received_at: '2026-01-15T07:00:01Z',
    signature_b64: signed2.sig,
    verification_status: 'accepted',
    reject_reason: null,
    physical_check_status: 'ok',
    physical_check_note: 'Thông số nằm trong ngưỡng vật lý',
    clock_drift_sec: 1,
    canonical_payload: signed2.canonical,
    transport: 'mqtt_tls',
  });

  // 14:02 (UTC+7 = 07:02Z): Bản ghi giả chữ ký bị từ chối
  const forgedPacket: TelemetryDataFields = {
    site_id: site.ma_he,
    dev_id: device.dev_id,
    seq: 1025,
    ts: '2026-01-15T07:02:00Z',
    imp_kwh: 15249.1,
    exp_kwh: 1188.25,
    power_w: 490000,
    backfill: false,
  };
  raw_telemetry_logs.push({
    id: 3,
    ...forgedPacket,
    server_received_at: '2026-01-15T07:02:00Z',
    signature_b64: 'INVALID_FORGED_ECDSA_SIGNATURE_BASE64==',
    verification_status: 'rejected',
    reject_reason: 'Chữ ký thiết bị không khớp, bản ghi không được ghi vào kho.',
    physical_check_status: 'skipped',
    physical_check_note: 'Bỏ qua — gói bị từ chối chữ ký ECDSA',
    clock_drift_sec: 0,
    canonical_payload: JSON.stringify(forgedPacket),
    transport: 'mqtt_tls',
  });

  // Sắp xếp mới nhất trước (14:02 -> 14:00 -> 13:55)
  raw_telemetry_logs.sort((a, b) => b.id - a.id);

  const hash_anchors: HashAnchor[] = [
    {
      id: 2,
      ma_he: site.ma_he,
      anchor_type: 'daily_email',
      period_label: 'Tổng hợp cuối ngày 15/01/2026',
      chain_index_from: 1,
      chain_index_to: 13,
      head_hash: hourly_records[12].record_hash,
      recipients: ['esg@nhamay-a.vn', 'dangky@irec-partner.vn'],
      sent_at: '2026-01-15T12:05:00Z',
    },
    {
      id: 1,
      ma_he: site.ma_he,
      anchor_type: 'hourly_external',
      period_label: '2026-01-15 · 12:00 UTC+7',
      chain_index_from: 1,
      chain_index_to: 7,
      head_hash: hourly_records[6].record_hash,
      recipients: ['anchor-webhook@recxchange-audit.vn'],
      sent_at: '2026-01-15T06:00:05Z',
    },
  ];

  // Dùng token kiểm toán cố định cho kịch bản demo để link không bị đổi/hỏng sau mỗi lần Reset
  const defaultAuditToken = 'audit-bd001-2026q1-demo';
  const audit_links: AuditLink[] = [
    {
      token: defaultAuditToken,
      ma_he: site.ma_he,
      label: 'Đường dẫn kiểm toán chỉ đọc — Đánh giá Quý 1/2026',
      created_by: 'Nguyễn Quang Tùng (Quản trị)',
      expires_at: '2027-06-30T23:59:59+07:00',
      is_active: true,
      created_at: '2026-01-15T12:10:00Z',
    },
  ];

  const access_audit_logs: AccessAuditLog[] = [
    {
      id: 1,
      actor_role: 'quan_tri',
      actor_name: 'Hệ thống đối chiếu tự động',
      action: 'verify_chain',
      target: 'BD-001 (13 bản ghi)',
      metadata: { status: 'dat_chuan' },
      created_at: '2026-01-15T12:05:02Z',
    },
    {
      id: 2,
      actor_role: 'nha_may',
      actor_name: 'Nhân viên tuân thủ — Nhà máy mẫu A',
      action: 'view_dashboard',
      target: 'Tổng quan ngày 15/01/2026',
      metadata: {},
      created_at: '2026-01-15T12:12:00Z',
    },
  ];

  // Biên bản chốt chỉ số điện lực (tổng bán lưới hệ thống = 220.8 kWh; EVN chốt = 222.5 kWh -> sai lệch 0.76% < 2%)
  const monthly_bill = reconcileMonthlyBill(
    hourly_records,
    222.5,
    1495.0,
    '01/2026 (Dữ liệu ngày mẫu)',
    'BB-EVN-BD-2026-0115'
  );

  const demo_mode: DemoModeState = {
    enabled: false,
    mock_inverter_w: 500,
    bulb_load_w: 0,
    reverse_export_dpdt: false,
    interval_sec: 5,
    points: [],
  };

  return {
    site,
    devices: [device],
    raw_telemetry_logs,
    hourly_records,
    hash_anchors,
    audit_links,
    access_audit_logs,
    monthly_bill,
    monthly_bills_by_period: {
      '2026-01': monthly_bill,
    },
    issue_reports: [],
    demo_mode,
    tampered_simulation: {
      active: false,
      tampered_chain_index: null,
      original_tu_dung_kwh: null,
    },
  };
}
