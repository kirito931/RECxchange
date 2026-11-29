export type UserRole = 'nha_may' | 'don_vi_dang_ky' | 'kiem_toan_vien' | 'quan_tri';

export type NavTab =
  | 'overview'
  | 'inbox'
  | 'hourly'
  | 'reconciliation'
  | 'tamper'
  | 'dossier';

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

export interface IssueReportPrefill {
  category?: IssueCategory;
  severity?: IssueSeverity;
  ref_type?: IssueRefType;
  ref_label?: string | null;
  ref_hash?: string | null;
  description?: string;
}

export interface AuthSession {
  token: string;
  email: string;
  full_name: string;
  organization: string;
  role: UserRole;
  auth_mode: 'supabase' | 'demo';
  logged_in_at: string;
}

export interface ReadinessGate {
  id: 'hash_chain' | 'evn_bill_2pct' | 'no_overlap_whole_hour' | 'no_physical_anomaly';
  label: string;
  passed: boolean;
  detail: string;
}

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

export interface DeviceInfo {
  dev_id: string;
  site_id: string;
  model: string;
  public_key_pem: string;
  last_seq: number;
  last_seen_at: string | null;
  firmware_version: string;
  is_active: boolean;
}

export interface HourlyRecord {
  id: number;
  chain_index: number;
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
  muc_du_lieu: 'gio' | 'thang';
  trang_thai: 'dat' | 'co_lech_nguon' | 'thieu_du_lieu' | 'bat_thuong_vat_ly' | 'da_giai_trinh';
  lech_nguon_pct: number | null;
  flag_reasons: string[];
  record_type: 'goc' | 'dieu_chinh';
  ref_record_id: number | null;
  adjustment_reason: string | null;
  evidence_note: string | null;
  prev_hash: string;
  record_hash: string;
  created_at: string;
}

export interface RawTelemetryLog {
  id: number;
  site_id: string;
  dev_id: string;
  seq: number;
  ts: string;
  server_received_at: string;
  imp_kwh: number;
  exp_kwh: number;
  power_w: number;
  backfill: boolean;
  signature_b64: string;
  verification_status: 'accepted' | 'rejected';
  reject_reason: string | null;
  physical_check_status: 'ok' | 'flagged' | 'skipped';
  physical_check_note: string | null;
  clock_drift_sec: number;
  canonical_payload: string;
  transport: 'mqtt_tls' | 'http_post' | 'simulator';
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

export interface ChainVerificationResult {
  valid: boolean;
  total_checked: number;
  broken_indices: number[];
  head_hash: string | null;
  verified_at: string;
  issues: Array<{ chain_index: number; record_id: number; reason: string }>;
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

export interface DashboardPayload {
  storage_mode: 'supabase_pg' | 'supabase_hybrid' | 'local_demo';
  demo_reset_enabled: boolean;
  mqtt: {
    status: 'unconfigured' | 'connecting' | 'connected' | 'error';
    broker_configured: boolean;
    topic_filter: string;
    messages_processed: number;
    last_error: string | null;
  };
  site: Site;
  devices: DeviceInfo[];
  kpis: {
    san_luong_trong_ngay_kwh: number;
    tu_dung_hop_le_kwh: number;
    gio_khop_du_3_nguon: number;
    tong_gio_co_nang: number;
    gio_bi_gan_co: number;
    ban_ghi_bi_tu_choi: number;
  };
  export_blocked: boolean;
  block_reason: string | null;
  readiness_gates: ReadinessGate[];
  effective_hourly: HourlyRecord[];
  all_chain_records: HourlyRecord[];
  raw_telemetry_logs: RawTelemetryLog[];
  hash_anchors: HashAnchor[];
  monthly_bill: MonthlyBillSummary;
  monthly_bills_by_period?: Record<string, MonthlyBillSummary>;
  chain_integrity: ChainVerificationResult;
  tampered_simulation: {
    active: boolean;
    tampered_chain_index: number | null;
    original_tu_dung_kwh: number | null;
  };
  demo_mode: DemoModeState;
  audit_links: AuditLink[];
  access_audit_logs: AccessAuditLog[];
  issue_reports?: IssueReport[];
  open_issues_count?: number;
}

export interface AntiTamper201010Result {
  executed_at: string;
  overall_pass: boolean;
  tamper_20: {
    passed: number;
    total: number;
    samples: Array<{ case_id: string; target_index: number; detected: boolean; detail: string }>;
  };
  forged_replay_10: {
    passed: number;
    total: number;
    samples: Array<{ case_id: string; attack_type: string; rejected: boolean; reason: string }>;
  };
  physical_anomaly_10: {
    passed: number;
    total: number;
    samples: Array<{ case_id: string; anomaly_type: string; flagged: boolean; status: string; reason: string }>;
  };
}

export interface DossierReport {
  generated_at: string;
  selected_period: string;
  selected_period_label: string;
  available_periods: string[];
  has_evn_bill_for_period: boolean;
  export_blocked: boolean;
  block_reason: string | null;
  readiness_gates: ReadinessGate[];
  site: Site;
  metadata_disclosure: {
    muc_du_lieu: string;
    muc_xac_minh: string;
    nguyen_tac_chong_tinh_hai_lan: string;
    tuyen_bo_de_xuat: string;
  };
  summary: {
    tong_phat_kwh: number;
    tong_ban_luoi_kwh: number;
    tong_mua_luoi_kwh: number;
    tu_dung_du_dieu_kien_kwh: number;
    tu_dung_tu_thiet_bi_ky_so_kwh: number;
    tu_dung_nhap_tay_thay_the_kwh: number;
    so_gio_nhap_tay_thay_the: number;
    tu_dung_bi_loai_do_co_kwh: number;
    tong_tieu_thu_nha_may_kwh: number;
    ty_le_dien_sach_tu_dung_pct: number;
    so_gio_hop_le: number;
    so_gio_bi_gan_co: number;
    tong_so_gio: number;
  };
  scope2: {
    he_so_phat_thai_luoi_tco2_mwh: number;
    nam_tham_chieu_he_so: number;
    dien_mua_luoi_kwh: number;
    dien_mua_luoi_mwh: number;
    irec_da_huy_yeu_cau_mwh: number;
    irec_da_huy_mwh: number;
    irec_bi_gioi_han_theo_dien_luoi: boolean;
    irec_ma_chung_chi: string | null;
    irec_chung_minh: string | null;
    irec_la_gia_dinh_tinh_thu: boolean;
    location_based_tco2: number;
    market_based_tco2: number;
    official_market_based_tco2: number;
    chu_thich: string;
  };
  on_site_renewable: {
    tu_dung_hop_le_kwh: number;
    tu_dung_hop_le_mwh: number;
    tu_dung_tu_thiet_bi_kwh: number;
    tu_dung_nhap_tay_kwh: number;
    so_gio_nhap_tay: number;
    ty_le_nhap_tay_pct?: number;
    canh_bao_ty_le_nhap_tay?: boolean;
    phat_thai_tai_cho_tco2: number;
    tham_chieu_phat_thai_luoi_tranh_duoc_tco2: number;
    ghi_chu: string;
  };
  irec_checklist: Array<{
    stt: number;
    giay_to: string;
    chu_ky: string;
    trang_thai: 'san_sang' | 'can_kiem_tra' | 'cho_ben_thu_ba';
    chi_tiet: string;
  }>;
  monthly_bill: MonthlyBillSummary;
  integrity: {
    chain_valid: boolean;
    broken_indices: number[];
    total_chain_records: number;
    head_hash: string | null;
    latest_anchor: HashAnchor | null;
    audit_link_token: string | null;
  };
  hourly_records: HourlyRecord[];
}
