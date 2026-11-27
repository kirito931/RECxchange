-- ============================================================================
-- RECxchange v2.0 — Supabase PostgreSQL Schema (Append-Only + SHA-256 Ledger)
-- Chạy trực tiếp trong Supabase SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Phân quyền 4 vai trò theo thiết kế hệ thống (Slide B4b)
create type recx_role as enum (
  'nha_may',          -- Nhà máy (xem dữ liệu, giải trình cờ lệch, xuất hồ sơ)
  'don_vi_dang_ky',   -- Đơn vị đăng ký I-REC (xem & tải bộ hồ sơ mẫu, kiểm tra chuỗi)
  'kiem_toan_vien',   -- Kiểm toán viên / Nhãn hàng (chỉ đọc - Read-only)
  'quan_tri'          -- Quản trị hệ thống (cấu hình ngưỡng, thiết bị, bài thử)
);

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  organization text,
  role recx_role not null default 'nha_may',
  created_at timestamptz not null default now()
);

-- 2. Danh mục hệ thống điện mặt trời áp mái (100 kWp – 1 MWp)
create table if not exists public.sites (
  ma_he text primary key,                        -- VD: BD-001
  ten_nha_may text not null,                     -- VD: Nhà máy mẫu A
  nganh_hang text not null,                      -- Dệt may / Da giày / Gỗ - nội thất / Điện tử
  dia_diem text not null,                        -- VD: Bình Dương
  cong_suat_kwp numeric(10, 2) not null,         -- VD: 500.00
  ngay_van_hanh date not null,
  chu_so_huu text not null,                      -- Tự đầu tư / Nhà đầu tư thuê mái
  phan_loai_ho_tro text not null default 'khong_duoc_ho_tro', -- Theo quy tắc I-TRACK từ 3/2025
  so_hieu_cong_to text not null,                 -- Số hiệu công tơ EVN đã kiểm định
  han_kiem_dinh_cong_to date not null,           -- Hạn kiểm định công tơ
  hang_inverter text not null,                   -- VD: Huawei FusionSolar
  nguong_lech_pct numeric(5, 2) not null default 5.00, -- Ngưỡng lệch IoT vs Công tơ (mặc định 5%)
  he_so_phat_thai_luoi numeric(6, 4) not null default 0.6810, -- 0.681 tCO2/MWh (2024)
  created_at timestamptz not null default now()
);

-- 3. Thiết bị Bộ giám sát IoT tại Điểm đo B (ESP32-S3 + Công tơ 2 chiều RS485)
create table if not exists public.devices (
  dev_id text primary key,                       -- VD: GW01
  site_id text not null references public.sites(ma_he) on delete cascade,
  model text not null default 'ESP32-S3 + Chint DDSU666 RS485',
  public_key_pem text not null,                  -- Khóa công khai ECDSA P-256 (secp256r1)
  last_seq bigint not null default 0,            -- Kiểm tra seq tăng dần (chống replay)
  last_seen_at timestamptz,                      -- Cảnh báo mất tín hiệu sau 30 phút
  firmware_version text default 'v1.0.0',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. Kho bản ghi thô từ IoT Gateway (Append-Only — 5 phút/lần hoặc 5 giây ở Demo Mode)
create table if not exists public.raw_telemetry_logs (
  id bigserial primary key,
  site_id text not null references public.sites(ma_he),
  dev_id text not null references public.devices(dev_id),
  seq bigint not null,
  device_ts timestamptz not null,
  server_received_at timestamptz not null default now(),
  imp_kwh numeric(14, 4) not null,
  exp_kwh numeric(14, 4) not null,
  power_w numeric(12, 2) not null,
  backfill boolean not null default false,
  signature_b64 text not null,
  verification_status text not null check (verification_status in ('accepted', 'rejected')),
  reject_reason text,
  clock_drift_sec integer not null default 0,
  canonical_payload text not null
);

create unique index if not exists idx_raw_telemetry_idempotent
  on public.raw_telemetry_logs (dev_id, seq)
  where verification_status = 'accepted';

-- 5. Kho bản ghi đối chiếu theo giờ (Append-Only + Chuỗi mã băm SHA-256 — Slide B4a & B4b)
create table if not exists public.hourly_records (
  id bigserial primary key,
  chain_index integer not null unique,
  ma_he text not null references public.sites(ma_he),
  bat_dau timestamptz not null,
  ket_thuc timestamptz not null,
  tong_phat_kwh numeric(12, 3),
  ban_luoi_kwh numeric(12, 3),
  mua_luoi_kwh numeric(12, 3),
  tu_dung_kwh numeric(12, 3),
  giam_sat_ban_luoi_kwh numeric(12, 3),
  nguon_tong_phat text not null,                 -- inverter_api | mock_demo | thieu
  nguon_ban_luoi text not null,                  -- cong_to | giam_sat_iot | bien_ban_thang | thieu
  muc_du_lieu text not null check (muc_du_lieu in ('gio', 'thang')),
  trang_thai text not null check (
    trang_thai in ('dat', 'co_lech_nguon', 'thieu_du_lieu', 'bat_thuong_vat_ly', 'da_giai_trinh')
  ),
  lech_nguon_pct numeric(8, 2),
  flag_reasons jsonb not null default '[]'::jsonb,
  record_type text not null default 'goc' check (record_type in ('goc', 'dieu_chinh')),
  ref_record_id bigint references public.hourly_records(id),
  adjustment_reason text,
  evidence_note text,
  prev_hash text not null,
  record_hash text not null,
  created_at timestamptz not null default now()
);

-- 6. Nhật ký gửi mã băm xác nhận ra ngoài hệ thống (mỗi giờ & email cuối ngày)
create table if not exists public.hash_anchors (
  id bigserial primary key,
  ma_he text not null references public.sites(ma_he),
  anchor_type text not null check (anchor_type in ('hourly_external', 'daily_email')),
  period_label text not null,
  chain_index_from integer not null,
  chain_index_to integer not null,
  head_hash text not null,
  recipients jsonb not null default '[]'::jsonb,
  sent_at timestamptz not null default now()
);

-- 7. Đường dẫn chỉ đọc (Read-only Audit Links) & Nhật ký truy cập / xuất file
create table if not exists public.audit_links (
  token text primary key,
  ma_he text not null references public.sites(ma_he),
  label text not null,                           -- VD: Kiểm toán viên SGS / Nhãn hàng Q1-2027
  created_by text not null,
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.access_audit_logs (
  id bigserial primary key,
  actor_role text not null,
  actor_name text not null,
  action text not null,                          -- view_dashboard | export_pdf | export_csv | verify_chain | audit_link_access
  target text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- TRIGGER CHỐNG SỬA / CHỐNG XÓA (APPEND-ONLY ENFORCEMENT AT DATABASE LAYER)
-- ============================================================================
create or replace function public.prevent_mutation_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Kho dữ liệu RECxchange chỉ cho phép ghi thêm (Append-Only). Không được sửa hoặc xóa bản ghi gốc; hãy tạo bản ghi điều chỉnh nối tiếp.';
end;
$$;

drop trigger if exists trg_no_mutate_hourly_records on public.hourly_records;
create trigger trg_no_mutate_hourly_records
  before update or delete on public.hourly_records
  for each row execute function public.prevent_mutation_append_only();

drop trigger if exists trg_no_mutate_raw_telemetry on public.raw_telemetry_logs;
create trigger trg_no_mutate_raw_telemetry
  before update or delete on public.raw_telemetry_logs
  for each row execute function public.prevent_mutation_append_only();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — PHÂN QUYỀN 4 VAI TRÒ
-- ============================================================================
alter table public.sites enable row level security;
alter table public.devices enable row level security;
alter table public.raw_telemetry_logs enable row level security;
alter table public.hourly_records enable row level security;
alter table public.hash_anchors enable row level security;
alter table public.audit_links enable row level security;
alter table public.access_audit_logs enable row level security;

-- Chính sách đọc cho mọi tài khoản đã xác thực (Backend dùng service_role để ghi có kiểm soát)
create policy "Authenticated users can read sites"
  on public.sites for select to authenticated using (true);

create policy "Authenticated users can read hourly records"
  on public.hourly_records for select to authenticated using (true);

create policy "Authenticated users can read raw telemetry"
  on public.raw_telemetry_logs for select to authenticated using (true);

create policy "Authenticated users can read hash anchors"
  on public.hash_anchors for select to authenticated using (true);

-- Seed hệ thống mẫu mặc định (Nhà máy mẫu A · Hệ áp mái 500 kWp)
insert into public.sites (
  ma_he, ten_nha_may, nganh_hang, dia_diem, cong_suat_kwp,
  ngay_van_hanh, chu_so_huu, phan_loai_ho_tro,
  so_hieu_cong_to, han_kiem_dinh_cong_to, hang_inverter,
  nguong_lech_pct, he_so_phat_thai_luoi
) values (
  'BD-001', 'Nhà máy mẫu A', 'Dệt may xuất khẩu', 'KCN VSIP 1, Bình Dương', 500.00,
  '2025-06-15', 'Nhà máy tự đầu tư & tự tiêu thụ', 'khong_duoc_ho_tro',
  'EVN-BD-2025-88412', '2028-06-15', 'Huawei FusionSolar (SUN2000-100KTL)',
  5.00, 0.6810
) on conflict (ma_he) do nothing;
