export type UserRole = 'nha_may' | 'don_vi_dang_ky' | 'kiem_toan_vien' | 'quan_tri';

export type DataGranularity = 'gio' | 'thang';

export type RecordStatus =
  | 'dat'
  | 'co_lech_nguon'
  | 'thieu_du_lieu'
  | 'bat_thuong_vat_ly'
  | 'da_giai_trinh';

export interface Site {
  ma_he: string;
  ten_nha_may: string;
  nganh_hang: string;
  dia_diem: string;
  cong_suat_kwp: number;
  ngay_van_hanh: string;
  chu_so_huu: string;
  phan_loai_ho_tro: 'khong_duoc_ho_tro' | 'duoc_ho_tro';
  so_hieu_cong_to: string;
  han_kiem_dinh_cong_to: string;
  hang_inverter: string;
  nguong_lech_pct: number;
  he_so_phat_thai_luoi: number;
}

export interface Device {
  dev_id: string;
  site_id: string;
  model: string;
  public_key_pem: string;
  private_key_pem_demo?: string;
  last_seq: number;
  last_seen_at: string | null;
  firmware_version: string;
  is_active: boolean;
}

export interface TelemetryDataFields {
  site_id: string;
  dev_id: string;
  seq: number;
  ts: string;
  imp_kwh: number;
  exp_kwh: number;
  power_w: number;
  backfill: boolean;
}

export interface TelemetryPacket extends TelemetryDataFields {
  sig: string;
}

export interface RawTelemetryLog extends TelemetryDataFields {
  id: number;
  server_received_at: string;
  signature_b64: string;
  verification_status: 'accepted' | 'rejected';
  reject_reason: string | null;
  physical_check_status: 'ok' | 'flagged' | 'skipped';
  physical_check_note: string | null;
  clock_drift_sec: number;
  canonical_payload: string;
  transport: 'mqtt_tls' | 'http_post' | 'simulator';
}

export interface HourlyRecordCore {
  ma_he: string;
  bat_dau: string;
  ket_thuc: string;
  tong_phat_kwh: number | null;
  ban_luoi_kwh: number | null;
  mua_luoi_kwh: number | null;
  tu_dung_kwh: number | null;
  giam_sat_ban_luoi_kwh: number | null;
  nguon_tong_phat: string;
  nguon_ban_luoi: string;
  muc_du_lieu: DataGranularity;
  trang_thai: RecordStatus;
  lech_nguon_pct: number | null;
  flag_reasons: string[];
  record_type: 'goc' | 'dieu_chinh';
  ref_record_id: number | null;
  adjustment_reason: string | null;
  evidence_note: string | null;
}

export interface HourlyRecord extends HourlyRecordCore {
  id: number;
  chain_index: number;
  prev_hash: string;
  record_hash: string;
  created_at: string;
}

export interface HashAnchor {
  id: number;
  ma_he: string;
  anchor_type: 'hourly_external' | 'daily_email';
  period_label: string;
  chain_index_from: number;
  chain_index_to: number;
  head_hash: string;
  recipients: string[];
  sent_at: string;
}

export interface AuditLink {
  token: string;
  ma_he: string;
  label: string;
  created_by: string;
  expires_at: string;
  is_active: boolean;
  created_at: string;
}

export interface AccessAuditLog {
  id: number;
  actor_role: string;
  actor_name: string;
  action: string;
  target: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface MonthlyBillSummary {
  ky_chot: string;
  so_bien_ban_evn: string;
  evn_ban_luoi_kwh: number;
  evn_mua_luoi_kwh: number;
  he_thong_ban_luoi_kwh: number;
  he_thong_mua_luoi_kwh: number;
  sai_lech_pct: number;
  sai_lech_mua_luoi_pct: number;
  dat_nguong_2pct: boolean;
  ngay_cap_nhat: string;
  ghi_chu: string;
}

export interface DemoPoint {
  ts: string;
  inverter_w: number;
  export_w: number;
  import_w: number;
  self_consumed_w: number;
  flagged: boolean;
  flag_reason: string | null;
  seq: number;
  sig_verified: boolean;
}

export interface DemoModeState {
  enabled: boolean;
  mock_inverter_w: number;
  bulb_load_w: number;
  reverse_export_dpdt: boolean;
  interval_sec: number;
  points: DemoPoint[];
}

export interface ChainVerificationResult {
  valid: boolean;
  total_checked: number;
  broken_indices: number[];
  head_hash: string | null;
  verified_at: string;
  issues: Array<{
    chain_index: number;
    record_id: number;
    reason: string;
  }>;
}

export interface AntiTamper201010Result {
  executed_at: string;
  overall_pass: boolean;
  tamper_20: { passed: number; total: number; samples: Array<{ case_id: string; target_index: number; detected: boolean; detail: string }> };
  forged_replay_10: { passed: number; total: number; samples: Array<{ case_id: string; attack_type: string; rejected: boolean; reason: string }> };
  physical_anomaly_10: { passed: number; total: number; samples: Array<{ case_id: string; anomaly_type: string; flagged: boolean; status: string; reason: string }> };
}

export type IssueCategory = 'so_lieu' | 'thiet_bi' | 'ho_so' | 'khac';
export type IssueSeverity = 'thap' | 'trung_binh' | 'cao';
export type IssueStatus = 'moi' | 'dang_xu_ly' | 'da_xong';
export type IssueRefType = 'hourly_record' | 'telemetry' | 'dossier' | 'general';

export interface IssueComment {
  id: number;
  author_role: UserRole | 'audit_link';
  author_name: string;
  body: string;
  created_at: string;
}

export interface IssueReport {
  id: number;
  site_id: string;
  reporter_role: UserRole | 'audit_link';
  reporter_name: string;
  reporter_email: string | null;
  audit_link_token?: string | null;
  category: IssueCategory;
  severity: IssueSeverity;
  description: string;
  ref_type: IssueRefType;
  ref_label: string | null;
  ref_hash: string | null;
  status: IssueStatus;
  admin_reply: string | null;
  comments?: IssueComment[];
  created_at: string;
  updated_at: string;
}
