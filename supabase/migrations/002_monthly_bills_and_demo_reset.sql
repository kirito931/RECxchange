-- ============================================================================
-- RECxchange v2.2 — Migration bổ sung cho Biên bản EVN, Trạng thái Runtime & Reset Demo
-- Chạy trong Supabase SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

-- 1. Bảng lưu đối chiếu biên bản chốt chỉ số điện lực EVN (Bước 4)
create table if not exists public.monthly_bills (
  ma_he text primary key references public.sites(ma_he) on delete cascade,
  ky_chot text not null,
  evn_ban_luoi_kwh numeric(14, 3) not null,
  evn_mua_luoi_kwh numeric(14, 3) not null,
  he_thong_ban_luoi_kwh numeric(14, 3) not null default 0,
  he_thong_mua_luoi_kwh numeric(14, 3) not null default 0,
  sai_lech_pct numeric(8, 2) not null default 0,
  dat_nguong_2pct boolean not null default true,
  ghi_chu text,
  updated_at timestamptz not null default now()
);

alter table public.monthly_bills enable row level security;
drop policy if exists "Authenticated users can read monthly_bills" on public.monthly_bills;
create policy "Authenticated users can read monthly_bills"
  on public.monthly_bills for select to authenticated using (true);

-- 2. Bảng lưu trạng thái runtime dùng chung giữa mọi Vercel Serverless instance
--    (Demo Mode, trạng thái mô phỏng sửa lén) — chấm dứt lỗi dữ liệu nhảy qua lại
create table if not exists public.system_runtime_state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.system_runtime_state enable row level security;

-- 3. Bổ sung cột cờ vật lý cho bảng raw_telemetry_logs
alter table public.raw_telemetry_logs
  add column if not exists physical_check_status text not null default 'ok',
  add column if not exists physical_check_note text;

-- 4. Hàm RPC đặt lại dữ liệu kịch bản demo sạch (dùng WHERE true tương thích pg_safeupdate)
create or replace function public.reset_recxchange_demo()
returns void
language plpgsql
security definer
as $$
begin
  alter table public.hourly_records disable trigger trg_no_mutate_hourly_records;
  alter table public.raw_telemetry_logs disable trigger trg_no_mutate_raw_telemetry;

  delete from public.hourly_records where true;
  delete from public.raw_telemetry_logs where true;
  delete from public.hash_anchors where true;
  delete from public.audit_links where true;
  delete from public.access_audit_logs where true;
  delete from public.monthly_bills where true;
  delete from public.system_runtime_state where true;

  update public.sites set nguong_lech_pct = 5.00 where ma_he = 'BD-001';
  update public.devices set last_seq = 1024 where dev_id = 'GW01';

  alter table public.hourly_records enable trigger trg_no_mutate_hourly_records;
  alter table public.raw_telemetry_logs enable trigger trg_no_mutate_raw_telemetry;
end;
$$;
