import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, isSupabaseConfigured } from '../config/env.js';
import { GENESIS_HASH, computeHourlyRecordHash, normalizeIsoUtc7 } from '../crypto/signing.js';
import {
  buildHourlySlotKey,
  extractPeriodYearMonth,
  getEffectiveHourlyRecords,
  reconcileHourlyRecord,
  reconcileMonthlyBill,
  type HourlyReconciliationInput,
} from '../engine/reconciliation.js';
import type {
  AccessAuditLog,
  AuditLink,
  DemoPoint,
  Device,
  HashAnchor,
  HourlyRecord,
  HourlyRecordCore,
  IssueCategory,
  IssueRefType,
  IssueReport,
  IssueSeverity,
  IssueStatus,
  MonthlyBillSummary,
  RawTelemetryLog,
  Site,
  UserRole,
} from '../types.js';
import { createSeedSnapshot, type StoreSnapshot } from './seed.js';

const DATA_FILE = process.env.VERCEL
  ? path.join(os.tmpdir(), 'recxchange-store.json')
  : path.resolve(process.cwd(), 'data', 'store.json');

type RealtimeListener = (event: { type: string; payload: unknown }) => void;

function formatVnTime(date = new Date()): string {
  return date.toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatVnDate(date = new Date()): string {
  return date.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

class RecxStore {
  private state: StoreSnapshot;
  private supabase: SupabaseClient | null = null;
  private listeners = new Set<RealtimeListener>();

  constructor() {
    if (isSupabaseConfigured) {
      this.supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
      });
    }
    this.state = this.loadLocalOrSeed();
  }

  private assertNoDbError(context: string, error: { message?: string; code?: string } | null | undefined) {
    if (error) {
      throw new Error(`[Supabase:${context}] ${error.message || 'Lỗi ghi cơ sở dữ liệu.'}`);
    }
  }

  private sortIssues(list: IssueReport[]): IssueReport[] {
    const sevRank: Record<IssueSeverity, number> = { cao: 0, trung_binh: 1, thap: 2 };
    const statusRank: Record<IssueStatus, number> = { moi: 0, dang_xu_ly: 1, da_xong: 2 };
    return [...list].sort((a, b) => {
      const aDone = a.status === 'da_xong' ? 1 : 0;
      const bDone = b.status === 'da_xong' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      if (sevRank[a.severity] !== sevRank[b.severity]) return sevRank[a.severity] - sevRank[b.severity];
      if (statusRank[a.status] !== statusRank[b.status]) return statusRank[a.status] - statusRank[b.status];
      return b.id - a.id;
    });
  }

  private parseIssuesFromRuntimeRows(
    rows: Array<{ key: string; value: unknown }>
  ): IssueReport[] {
    const byId = new Map<number, IssueReport>();
    const commentsByIssue = new Map<number, Array<{ id: number; author_role: UserRole | 'audit_link'; author_name: string; body: string; created_at: string }>>();
    let legacyList: IssueReport[] = [];

    for (const row of rows) {
      if (row.key.startsWith('issue:') && row.value && typeof row.value === 'object') {
        const rep = row.value as IssueReport;
        if (Number.isInteger(rep.id) && rep.id > 0) {
          byId.set(rep.id, {
            ...rep,
            comments: Array.isArray(rep.comments) ? [...rep.comments] : [],
          });
        }
      } else if (row.key.startsWith('issue_comment:') && row.value && typeof row.value === 'object') {
        const c = row.value as {
          issue_id?: number;
          id: number;
          author_role: UserRole | 'audit_link';
          author_name: string;
          body: string;
          created_at: string;
        };
        const issueId = Number(c.issue_id || row.key.split(':')[1]);
        if (Number.isInteger(issueId) && issueId > 0) {
          const arr = commentsByIssue.get(issueId) || [];
          arr.push({
            id: Number(c.id),
            author_role: c.author_role,
            author_name: c.author_name,
            body: c.body,
            created_at: c.created_at,
          });
          commentsByIssue.set(issueId, arr);
        }
      } else if (row.key === 'issue_reports' && Array.isArray(row.value)) {
        legacyList = row.value as IssueReport[];
      }
    }

    // Tương thích ngược với các bản ghi cũ lưu trong key 'issue_reports' (nếu có)
    for (const old of legacyList) {
      if (old && Number.isInteger(old.id) && old.id > 0 && !byId.has(old.id)) {
        byId.set(old.id, {
          ...old,
          comments: Array.isArray(old.comments) ? [...old.comments] : [],
        });
      }
    }

    for (const [issueId, extraComments] of commentsByIssue.entries()) {
      const issue = byId.get(issueId);
      if (!issue) continue;
      const merged = new Map<string, { id: number; author_role: UserRole | 'audit_link'; author_name: string; body: string; created_at: string }>();
      for (const c of issue.comments || []) {
        merged.set(`${c.id}:${c.created_at}:${c.body}`, c);
      }
      for (const c of extraComments) {
        merged.set(`${c.id}:${c.created_at}:${c.body}`, c);
      }
      const sortedComments = Array.from(merged.values()).sort((a, b) => {
        const dt = Date.parse(a.created_at) - Date.parse(b.created_at);
        return dt !== 0 ? dt : a.id - b.id;
      });
      issue.comments = sortedComments;
      const latestAdmin = [...sortedComments].reverse().find((c) => c.author_role === 'quan_tri');
      if (latestAdmin && !issue.admin_reply) {
        issue.admin_reply = latestAdmin.body;
      }
    }

    return this.sortIssues(Array.from(byId.values()));
  }

  /**
   * Cấp ID số nguyên tăng dần duy nhất trên toàn bộ các Vercel Lambda thông qua sequence bigserial của Postgres.
   * Đồng thời ghi nhật ký truy cập trong đúng 1 lệnh INSERT duy nhất (không tạo bản ghi thừa).
   */
  private async allocateAtomicIdAndLog(audit: {
    actor_role: string;
    actor_name: string;
    action: string;
    target: string;
    metadata?: Record<string, unknown>;
  }): Promise<number> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('access_audit_logs')
        .insert({
          actor_role: audit.actor_role,
          actor_name: audit.actor_name,
          action: audit.action,
          target: audit.target,
          metadata: audit.metadata || {},
        })
        .select('id')
        .single();
      this.assertNoDbError('allocateAtomicId', error);
      return Number(data!.id);
    }
    const entry = await this.logAccess(
      audit.actor_role,
      audit.actor_name,
      audit.action,
      audit.target,
      audit.metadata || {}
    );
    return entry.id;
  }

  private loadLocalOrSeed(): StoreSnapshot {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as StoreSnapshot;
        if (parsed?.site?.ma_he && Array.isArray(parsed.hourly_records)) {
          return parsed;
        }
      }
    } catch {
      // Tạo lại từ seed chuẩn
    }
    const seed = createSeedSnapshot();
    this.persistLocal(seed);
    return seed;
  }

  private persistLocal(snapshot: StoreSnapshot = this.state) {
    if (this.supabase) return; // Khi có Supabase thì Supabase là nguồn sự thật duy nhất
    try {
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
    } catch (err) {
      console.error('[Store] Không thể ghi store.json:', err);
    }
  }

  /**
   * Đọc tươi trực tiếp từ Supabase PostgreSQL vào một snapshot mới hoàn toàn (không giữ bản cũ trong RAM).
   * Có thử lại 1 lần nếu mạng chập chờn; KHÔNG bao giờ im lặng trả về RAM cũ khi DB lỗi.
   */
  public async syncFromSupabase(): Promise<StoreSnapshot> {
    if (!this.supabase) return this.state;
    const sb = this.supabase;

    const runFetch = async () =>
      Promise.all([
        sb.from('sites').select('*').eq('ma_he', 'BD-001').maybeSingle(),
        sb.from('devices').select('*'),
        sb.from('hourly_records').select('*').order('chain_index', { ascending: true }),
        sb.from('raw_telemetry_logs').select('*').order('id', { ascending: false }).limit(80),
        sb.from('hash_anchors').select('*').order('id', { ascending: false }).limit(30),
        sb.from('audit_links').select('*').order('created_at', { ascending: false }).limit(30),
        sb.from('access_audit_logs').select('*').order('id', { ascending: false }).limit(40),
        sb.from('monthly_bills').select('*').eq('ma_he', 'BD-001').maybeSingle(),
        sb.from('system_runtime_state').select('*'),
      ]);

    let results = await runFetch();
    if (results[0].error || results[2].error || results[8].error) {
      await new Promise((r) => setTimeout(r, 150));
      results = await runFetch();
    }

    const [siteRes, devRes, hrRes, rawRes, anchorRes, linkRes, logRes, billRes, rtRes] = results;
    this.assertNoDbError('sync:sites', siteRes.error);
    this.assertNoDbError('sync:hourly_records', hrRes.error);
    this.assertNoDbError('sync:runtime', rtRes.error);

    // Nếu bảng hourly_records đang trống (có thể do Lambda khác đang reset), chờ 450ms rồi kiểm tra lại 1 lần trước khi seed
    if (Array.isArray(hrRes.data) && hrRes.data.length === 0) {
      await new Promise((r) => setTimeout(r, 450));
      const recheck = await sb
        .from('hourly_records')
        .select('id')
        .limit(1);
      if (!recheck.error && Array.isArray(recheck.data) && recheck.data.length === 0) {
        await this.seedSupabaseTables();
      }
      return this.syncFromSupabaseAfterSeed();
    }

    const next = this.buildSnapshotFromRows({
      siteData: siteRes.data,
      devData: devRes.error ? null : devRes.data,
      hrData: hrRes.data || [],
      rawData: rawRes.error ? null : rawRes.data,
      anchorData: anchorRes.error ? null : anchorRes.data,
      linkData: linkRes.error ? null : linkRes.data,
      logData: logRes.error ? null : logRes.data,
      billData: billRes.error ? null : billRes.data,
      rtData: rtRes.data || [],
    });

    this.state = next;
    return next;
  }

  private async syncFromSupabaseAfterSeed(): Promise<StoreSnapshot> {
    if (!this.supabase) return this.state;
    const sb = this.supabase;
    const [siteRes, devRes, hrRes, rawRes, anchorRes, linkRes, logRes, billRes, rtRes] =
      await Promise.all([
        sb.from('sites').select('*').eq('ma_he', 'BD-001').maybeSingle(),
        sb.from('devices').select('*'),
        sb.from('hourly_records').select('*').order('chain_index', { ascending: true }),
        sb.from('raw_telemetry_logs').select('*').order('id', { ascending: false }).limit(80),
        sb.from('hash_anchors').select('*').order('id', { ascending: false }).limit(30),
        sb.from('audit_links').select('*').order('created_at', { ascending: false }).limit(30),
        sb.from('access_audit_logs').select('*').order('id', { ascending: false }).limit(40),
        sb.from('monthly_bills').select('*').eq('ma_he', 'BD-001').maybeSingle(),
        sb.from('system_runtime_state').select('*'),
      ]);
    this.assertNoDbError('syncAfterSeed:sites', siteRes.error);
    this.assertNoDbError('syncAfterSeed:hourly_records', hrRes.error);
    const next = this.buildSnapshotFromRows({
      siteData: siteRes.data,
      devData: devRes.error ? null : devRes.data,
      hrData: hrRes.data || [],
      rawData: rawRes.error ? null : rawRes.data,
      anchorData: anchorRes.error ? null : anchorRes.data,
      linkData: linkRes.error ? null : linkRes.data,
      logData: logRes.error ? null : logRes.data,
      billData: billRes.error ? null : billRes.data,
      rtData: rtRes.error ? [] : rtRes.data || [],
    });
    this.state = next;
    return next;
  }

  private buildSnapshotFromRows(input: {
    siteData: Record<string, any> | null;
    devData: Array<Record<string, any>> | null;
    hrData: Array<Record<string, any>>;
    rawData: Array<Record<string, any>> | null;
    anchorData: Array<Record<string, any>> | null;
    linkData: Array<Record<string, any>> | null;
    logData: Array<Record<string, any>> | null;
    billData: Record<string, any> | null;
    rtData: Array<{ key: string; value: unknown }>;
  }): StoreSnapshot {
    // Khởi tạo từ mặc định sạch (KHÔNG kế thừa RAM cũ của Lambda nếu key đã bị xóa sau reset!)
    const next: StoreSnapshot = {
      site: { ...this.state.site },
      devices: this.state.devices.map((d) => ({ ...d })),
      hourly_records: [],
      raw_telemetry_logs: [],
      hash_anchors: [],
      audit_links: [],
      access_audit_logs: [],
      monthly_bill: { ...this.state.monthly_bill },
      monthly_bills_by_period: {},
      tampered_simulation: {
        active: false,
        tampered_chain_index: null,
        original_tu_dung_kwh: null,
      },
      demo_mode: {
        enabled: false,
        mock_inverter_w: 500,
        bulb_load_w: 0,
        reverse_export_dpdt: false,
        interval_sec: 5,
        points: [],
      },
      issue_reports: [],
    };

    if (input.siteData) {
      const s = input.siteData;
      next.site = {
        ma_he: s.ma_he,
        ten_nha_may: s.ten_nha_may,
        nganh_hang: s.nganh_hang,
        dia_diem: s.dia_diem,
        cong_suat_kwp: Number(s.cong_suat_kwp),
        ngay_van_hanh: s.ngay_van_hanh,
        chu_so_huu: s.chu_so_huu,
        phan_loai_ho_tro: s.phan_loai_ho_tro,
        so_hieu_cong_to: s.so_hieu_cong_to,
        han_kiem_dinh_cong_to: s.han_kiem_dinh_cong_to,
        hang_inverter: s.hang_inverter,
        nguong_lech_pct: Number(s.nguong_lech_pct),
        he_so_phat_thai_luoi: Number(s.he_so_phat_thai_luoi),
      } as Site;
    }

    let savedDemoPrivKey: string | undefined;
    let savedBillDocNo: string | undefined;
    const savedBillsByPeriod: Record<string, MonthlyBillSummary> = {};

    for (const row of input.rtData) {
      const val = row.value as Record<string, any> | null;
      if (row.key === 'demo_mode' && val) {
        next.demo_mode = val as StoreSnapshot['demo_mode'];
      } else if (row.key === 'tampered_simulation' && val) {
        next.tampered_simulation = val as StoreSnapshot['tampered_simulation'];
      } else if (row.key === 'gw01_demo_private_key' && val?.pem) {
        savedDemoPrivKey = String(val.pem);
      } else if (row.key === 'monthly_bill_doc' && val?.so_bien_ban_evn) {
        savedBillDocNo = String(val.so_bien_ban_evn);
      } else if (row.key === 'monthly_bills_by_period' && val && typeof val === 'object') {
        for (const [ym, b] of Object.entries(val as Record<string, MonthlyBillSummary>)) {
          if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(ym) && b) {
            savedBillsByPeriod[ym] = b;
          }
        }
      } else if (row.key.startsWith('monthly_bill_period:') && val) {
        const ym = row.key.slice('monthly_bill_period:'.length);
        if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(ym)) {
          savedBillsByPeriod[ym] = val as MonthlyBillSummary;
        }
      }
    }

    next.issue_reports = this.parseIssuesFromRuntimeRows(input.rtData);

    if (input.devData?.length) {
      const fallbackPriv = savedDemoPrivKey || this.state.devices[0]?.private_key_pem_demo;
      next.devices = input.devData.map((d) => ({
        dev_id: d.dev_id,
        site_id: d.site_id,
        model: d.model,
        public_key_pem: d.public_key_pem,
        private_key_pem_demo: d.dev_id === 'GW01' ? fallbackPriv : undefined,
        last_seq: Number(d.last_seq),
        last_seen_at: d.last_seen_at,
        firmware_version: d.firmware_version || 'v1.0.0',
        is_active: Boolean(d.is_active),
      }));
    }

    const sim = next.tampered_simulation;
    const freshHourly: HourlyRecord[] = input.hrData.map((r) => ({
      id: Number(r.id),
      chain_index: Number(r.chain_index),
      ma_he: r.ma_he,
      bat_dau: normalizeIsoUtc7(String(r.bat_dau)),
      ket_thuc: normalizeIsoUtc7(String(r.ket_thuc)),
      tong_phat_kwh: r.tong_phat_kwh !== null ? Number(r.tong_phat_kwh) : null,
      ban_luoi_kwh: r.ban_luoi_kwh !== null ? Number(r.ban_luoi_kwh) : null,
      mua_luoi_kwh: r.mua_luoi_kwh !== null ? Number(r.mua_luoi_kwh) : null,
      tu_dung_kwh: r.tu_dung_kwh !== null ? Number(r.tu_dung_kwh) : null,
      giam_sat_ban_luoi_kwh:
        r.giam_sat_ban_luoi_kwh !== null ? Number(r.giam_sat_ban_luoi_kwh) : null,
      nguon_tong_phat: r.nguon_tong_phat,
      nguon_ban_luoi: r.nguon_ban_luoi,
      muc_du_lieu: r.muc_du_lieu,
      trang_thai: r.trang_thai,
      lech_nguon_pct: r.lech_nguon_pct !== null ? Number(r.lech_nguon_pct) : null,
      flag_reasons: Array.isArray(r.flag_reasons) ? r.flag_reasons : [],
      record_type: r.record_type,
      ref_record_id: r.ref_record_id !== null ? Number(r.ref_record_id) : null,
      adjustment_reason: r.adjustment_reason,
      evidence_note: r.evidence_note,
      prev_hash: r.prev_hash,
      record_hash: r.record_hash,
      created_at: r.created_at,
    }));

    if (sim?.active && sim.tampered_chain_index !== null) {
      const target = freshHourly.find((x) => x.chain_index === sim.tampered_chain_index);
      if (target && sim.original_tu_dung_kwh !== null) {
        target.tu_dung_kwh = Number((sim.original_tu_dung_kwh + 25).toFixed(3));
      }
    }
    next.hourly_records = freshHourly;

    const rebuiltByPeriod: Record<string, MonthlyBillSummary> = {};
    for (const [ym, b] of Object.entries(savedBillsByPeriod)) {
      rebuiltByPeriod[ym] = reconcileMonthlyBill(
        next.hourly_records,
        Number(b.evn_ban_luoi_kwh),
        Number(b.evn_mua_luoi_kwh),
        b.ky_chot,
        b.so_bien_ban_evn || ''
      );
    }

    if (input.billData) {
      const docMatch = String(input.billData.ghi_chu || '').match(/\[Biên bản EVN:\s*([^\]]+)\]/);
      const docNo = savedBillDocNo || docMatch?.[1]?.trim() || 'BB-EVN-BD-2026-0115';
      const primaryBill = reconcileMonthlyBill(
        next.hourly_records,
        Number(input.billData.evn_ban_luoi_kwh),
        Number(input.billData.evn_mua_luoi_kwh),
        input.billData.ky_chot,
        docNo
      );
      const ym = extractPeriodYearMonth(primaryBill.ky_chot);
      if (ym && !rebuiltByPeriod[ym]) {
        rebuiltByPeriod[ym] = primaryBill;
      }
      next.monthly_bill = rebuiltByPeriod['2026-01'] || primaryBill;
    } else {
      const fallbackBill = reconcileMonthlyBill(
        next.hourly_records,
        222.5,
        1495.0,
        '01/2026 (Dữ liệu ngày mẫu)',
        savedBillDocNo || 'BB-EVN-BD-2026-0115'
      );
      const ym = extractPeriodYearMonth(fallbackBill.ky_chot);
      if (ym && !rebuiltByPeriod[ym]) rebuiltByPeriod[ym] = fallbackBill;
      next.monthly_bill = rebuiltByPeriod['2026-01'] || fallbackBill;
    }
    next.monthly_bills_by_period = rebuiltByPeriod;

    if (Array.isArray(input.rawData)) {
      next.raw_telemetry_logs = input.rawData
        .map((l) => {
          const isRej = l.verification_status === 'rejected';
          const physStatus: 'ok' | 'flagged' | 'skipped' = isRej
            ? 'skipped'
            : l.physical_check_status === 'flagged' || Number(l.power_w) < 0
              ? 'flagged'
              : 'ok';
          return {
            id: Number(l.id),
            site_id: l.site_id,
            dev_id: l.dev_id,
            seq: Number(l.seq),
            ts: l.device_ts,
            server_received_at: l.server_received_at,
            imp_kwh: Number(l.imp_kwh),
            exp_kwh: Number(l.exp_kwh),
            power_w: Number(l.power_w),
            backfill: Boolean(l.backfill),
            signature_b64: l.signature_b64,
            verification_status: l.verification_status,
            reject_reason: l.reject_reason,
            physical_check_status: physStatus,
            physical_check_note:
              l.physical_check_note ||
              (isRej
                ? 'Bỏ qua — chữ ký không hợp lệ'
                : physStatus === 'flagged'
                  ? 'Cờ vật lý: phát ngược lưới bất thường'
                  : 'Thông số nằm trong ngưỡng vật lý'),
            clock_drift_sec: Number(l.clock_drift_sec),
            canonical_payload: l.canonical_payload,
            transport: 'http_post' as const,
          };
        })
        .sort((a, b) => b.id - a.id);
    }

    if (Array.isArray(input.anchorData)) {
      next.hash_anchors = input.anchorData
        .map((a) => ({
          id: Number(a.id),
          ma_he: a.ma_he,
          anchor_type: a.anchor_type,
          period_label: a.period_label,
          chain_index_from: Number(a.chain_index_from),
          chain_index_to: Number(a.chain_index_to),
          head_hash: a.head_hash,
          recipients: Array.isArray(a.recipients) ? a.recipients : [],
          sent_at: a.sent_at,
        }))
        .sort((a, b) => b.id - a.id);
    }

    if (Array.isArray(input.linkData)) {
      next.audit_links = input.linkData as AuditLink[];
    }

    if (Array.isArray(input.logData)) {
      next.access_audit_logs = input.logData.map((l) => ({
        id: Number(l.id),
        actor_role: l.actor_role,
        actor_name: l.actor_name,
        action: l.action,
        target: l.target,
        metadata: l.metadata || {},
        created_at: l.created_at,
      }));
    }

    return next;
  }

  private async saveRuntimeKey(key: string, value: unknown) {
    if (!this.supabase) return;
    const { error } = await this.supabase.from('system_runtime_state').upsert({
      key,
      value,
      updated_at: new Date().toISOString(),
    });
    this.assertNoDbError(`saveRuntimeKey:${key}`, error);
  }

  private async seedSupabaseTables() {
    if (!this.supabase) return;
    const sb = this.supabase;
    const seed = createSeedSnapshot();

    for (const d of seed.devices) {
      const { error } = await sb.from('devices').upsert({
        dev_id: d.dev_id,
        site_id: d.site_id,
        model: d.model,
        public_key_pem: d.public_key_pem,
        last_seq: d.last_seq,
        last_seen_at: d.last_seen_at,
        firmware_version: d.firmware_version,
        is_active: d.is_active,
      });
      this.assertNoDbError('seed:devices', error);
      if (d.dev_id === 'GW01' && d.private_key_pem_demo) {
        await this.saveRuntimeKey('gw01_demo_private_key', { pem: d.private_key_pem_demo });
      }
    }

    const hrInsert = await sb
      .from('hourly_records')
      .upsert(
        seed.hourly_records.map((r) => ({
          chain_index: r.chain_index,
          ma_he: r.ma_he,
          bat_dau: r.bat_dau,
          ket_thuc: r.ket_thuc,
          tong_phat_kwh: r.tong_phat_kwh,
          ban_luoi_kwh: r.ban_luoi_kwh,
          mua_luoi_kwh: r.mua_luoi_kwh,
          tu_dung_kwh: r.tu_dung_kwh,
          giam_sat_ban_luoi_kwh: r.giam_sat_ban_luoi_kwh,
          nguon_tong_phat: r.nguon_tong_phat,
          nguon_ban_luoi: r.nguon_ban_luoi,
          muc_du_lieu: r.muc_du_lieu,
          trang_thai: r.trang_thai,
          lech_nguon_pct: r.lech_nguon_pct,
          flag_reasons: r.flag_reasons,
          record_type: r.record_type,
          ref_record_id: r.ref_record_id,
          adjustment_reason: r.adjustment_reason,
          evidence_note: r.evidence_note,
          prev_hash: r.prev_hash,
          record_hash: r.record_hash,
        })),
        { onConflict: 'chain_index', ignoreDuplicates: true }
      )
      .select('id, chain_index');
    this.assertNoDbError('seed:hourly_records', hrInsert.error);

    if (Array.isArray(hrInsert.data)) {
      const idByChain = new Map<number, number>(
        hrInsert.data.map((row) => [Number(row.chain_index), Number(row.id)])
      );
      for (const r of seed.hourly_records) {
        const realId = idByChain.get(r.chain_index);
        if (realId) r.id = realId;
      }
    }

    const [rawRes, anchorRes, linkRes, billRes] = await Promise.all([
      sb.from('raw_telemetry_logs').insert(
        [...seed.raw_telemetry_logs]
          .sort((a, b) => a.id - b.id)
          .map((l) => ({
            site_id: l.site_id,
            dev_id: l.dev_id,
            seq: l.seq,
            device_ts: l.ts,
            server_received_at: l.server_received_at,
            imp_kwh: l.imp_kwh,
            exp_kwh: l.exp_kwh,
            power_w: l.power_w,
            backfill: l.backfill,
            signature_b64: l.signature_b64,
            verification_status: l.verification_status,
            reject_reason: l.reject_reason,
            physical_check_status: l.physical_check_status,
            physical_check_note: l.physical_check_note,
            clock_drift_sec: l.clock_drift_sec,
            canonical_payload: l.canonical_payload,
          }))
      ),
      sb.from('hash_anchors').insert(
        [...seed.hash_anchors]
          .sort((a, b) => a.id - b.id)
          .map((a) => ({
            ma_he: a.ma_he,
            anchor_type: a.anchor_type,
            period_label: a.period_label,
            chain_index_from: a.chain_index_from,
            chain_index_to: a.chain_index_to,
            head_hash: a.head_hash,
            recipients: a.recipients,
            sent_at: a.sent_at,
          }))
      ),
      sb.from('audit_links').upsert(seed.audit_links),
      sb.from('monthly_bills').upsert({
        ma_he: seed.site.ma_he,
        ky_chot: seed.monthly_bill.ky_chot,
        evn_ban_luoi_kwh: seed.monthly_bill.evn_ban_luoi_kwh,
        evn_mua_luoi_kwh: seed.monthly_bill.evn_mua_luoi_kwh,
        he_thong_ban_luoi_kwh: seed.monthly_bill.he_thong_ban_luoi_kwh,
        he_thong_mua_luoi_kwh: seed.monthly_bill.he_thong_mua_luoi_kwh,
        sai_lech_pct: seed.monthly_bill.sai_lech_pct,
        dat_nguong_2pct: seed.monthly_bill.dat_nguong_2pct,
        ghi_chu: seed.monthly_bill.ghi_chu,
        updated_at: seed.monthly_bill.ngay_cap_nhat,
      }),
      this.saveRuntimeKey('monthly_bill_doc', { so_bien_ban_evn: seed.monthly_bill.so_bien_ban_evn }),
      this.saveRuntimeKey('monthly_bill_period:2026-01', seed.monthly_bill),
      this.saveRuntimeKey('demo_mode', seed.demo_mode),
      this.saveRuntimeKey('tampered_simulation', seed.tampered_simulation),
    ]);
    if (rawRes.error && rawRes.error.code !== '23505') {
      this.assertNoDbError('seed:raw_telemetry_logs', rawRes.error);
    }
    this.assertNoDbError('seed:hash_anchors', anchorRes.error);
    this.assertNoDbError('seed:audit_links', linkRes.error);
    this.assertNoDbError('seed:monthly_bills', billRes.error);
    this.state = seed;
  }

  public subscribe(listener: RealtimeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public emit(type: string, payload: unknown) {
    for (const fn of this.listeners) {
      try {
        fn({ type, payload });
      } catch {
        // ignore
      }
    }
  }

  public getStorageMode(): 'supabase_pg' | 'local_demo' {
    return this.supabase ? 'supabase_pg' : 'local_demo';
  }

  public getSnapshot(): StoreSnapshot {
    return this.state;
  }

  public async resetToSeed(): Promise<{ ok: boolean; supabase_reset: boolean; note: string }> {
    let supabaseReset = false;
    let note = 'Đã đặt lại dữ liệu demo về 13 bản ghi gốc.';

    if (this.supabase) {
      const { error } = await this.supabase.rpc('reset_recxchange_demo');
      if (!error) {
        await this.seedSupabaseTables();
        supabaseReset = true;
        note = 'Đã đặt lại Supabase PostgreSQL về 13 bản ghi gốc.';
      } else {
        note = `Không thể reset trên Supabase: ${error.message}. Hãy chạy lại file 002_monthly_bills_and_demo_reset.sql (bản v2.2 đã thêm WHERE true) trong Supabase SQL Editor.`;
        return { ok: false, supabase_reset: false, note };
      }
    } else {
      this.state = createSeedSnapshot();
      this.persistLocal();
    }

    this.emit('state_reset', { at: new Date().toISOString() });
    return { ok: true, supabase_reset: supabaseReset, note };
  }

  public async updateSiteThreshold(nguongLechPct: number) {
    if (this.supabase) {
      const { error } = await this.supabase
        .from('sites')
        .update({ nguong_lech_pct: nguongLechPct })
        .eq('ma_he', this.state.site.ma_he);
      this.assertNoDbError('updateSiteThreshold', error);
    }
    this.state.site.nguong_lech_pct = nguongLechPct;
    this.persistLocal();
    return this.state.site;
  }

  public getDevice(devId: string): Device | undefined {
    return this.state.devices.find((d) => d.dev_id === devId);
  }

  public hasAcceptedSeq(devId: string, seq: number): boolean {
    return this.state.raw_telemetry_logs.some(
      (r) => r.dev_id === devId && r.seq === seq && r.verification_status === 'accepted'
    );
  }

  public getNextSimSeq(devId: string): number {
    const dev = this.getDevice(devId);
    const maxFromLogs = this.state.raw_telemetry_logs
      .filter((r) => r.dev_id === devId)
      .reduce((m, r) => Math.max(m, r.seq), 0);
    return Math.max(dev?.last_seq ?? 0, maxFromLogs) + 1;
  }

  public hasOverlappingHourlySlot(maHe: string, batDau: string, ketThuc: string): HourlyRecord | undefined {
    const s = Date.parse(batDau);
    const e = Date.parse(ketThuc);
    return this.state.hourly_records.find((r) => {
      if (r.ma_he !== maHe || r.record_type !== 'goc') return false;
      const rs = Date.parse(r.bat_dau);
      const re = Date.parse(r.ket_thuc);
      return Number.isFinite(s) && Number.isFinite(e) && Number.isFinite(rs) && Number.isFinite(re) && s < re && e > rs;
    });
  }

  public getEffectiveHourlySlot(maHe: string, batDau: string): HourlyRecord | undefined {
    const key = buildHourlySlotKey(maHe, batDau);
    const effective = getEffectiveHourlyRecords(this.state.hourly_records);
    return effective.find((r) => buildHourlySlotKey(r.ma_he, r.bat_dau) === key);
  }

  public hasHourlySlot(maHe: string, batDau: string): boolean {
    return Boolean(this.getEffectiveHourlySlot(maHe, batDau));
  }

  public async appendReplacementForFaultyRecord(
    refRecordId: number,
    input: {
      tong_phat_kwh: number;
      ban_luoi_kwh: number;
      mua_luoi_kwh: number | null;
      giam_sat_ban_luoi_kwh: number;
      nguon_tong_phat?: string;
      nguon_ban_luoi?: string;
      replacement_reason: string;
      evidence_note: string;
    }
  ): Promise<HourlyRecord> {
    const target = this.state.hourly_records.find((r) => r.id === refRecordId);
    if (!target) {
      throw new Error(`Không tìm thấy bản ghi gốc id=${refRecordId}.`);
    }
    const effective = this.getEffectiveHourlySlot(target.ma_he, target.bat_dau);
    if (
      !effective ||
      (effective.trang_thai !== 'bat_thuong_vat_ly' && effective.trang_thai !== 'thieu_du_lieu')
    ) {
      throw new Error(
        'Chỉ bản ghi đang ở trạng thái "Bất thường vật lý" hoặc "Thiếu dữ liệu" mới được phép nạp bản ghi thay thế.'
      );
    }

    const reconciled = reconcileHourlyRecord(
      {
        ma_he: target.ma_he,
        bat_dau: target.bat_dau,
        ket_thuc: target.ket_thuc,
        tong_phat_kwh: input.tong_phat_kwh,
        ban_luoi_kwh: input.ban_luoi_kwh,
        mua_luoi_kwh: input.mua_luoi_kwh,
        giam_sat_ban_luoi_kwh: input.giam_sat_ban_luoi_kwh,
        nguon_tong_phat: input.nguon_tong_phat || target.nguon_tong_phat || 'inverter_api',
        nguon_ban_luoi: input.nguon_ban_luoi || target.nguon_ban_luoi || 'cong_to',
        muc_du_lieu: target.muc_du_lieu,
      },
      this.state.site
    );

    if (
      reconciled.trang_thai === 'bat_thuong_vat_ly' ||
      reconciled.trang_thai === 'thieu_du_lieu'
    ) {
      throw new Error(
        `Số liệu thay thế vẫn không hợp lệ (${reconciled.flag_reasons.join(' ')}). Vui lòng nhập số liệu đo đúng từ công tơ và bộ giám sát.`
      );
    }

    const core: HourlyRecordCore = {
      ...reconciled,
      record_type: 'dieu_chinh',
      ref_record_id: effective.id,
      adjustment_reason: `[Thay thế số đo] ${input.replacement_reason}`,
      evidence_note: input.evidence_note,
    };

    return this.appendHourlyCore(core);
  }

  public async appendRawTelemetry(entry: Omit<RawTelemetryLog, 'id'>): Promise<RawTelemetryLog> {
    const nextId =
      this.state.raw_telemetry_logs.length > 0
        ? Math.max(...this.state.raw_telemetry_logs.map((r) => r.id)) + 1
        : 1;
    const saved: RawTelemetryLog = { id: nextId, ...entry };
    this.state.raw_telemetry_logs.unshift(saved);
    if (this.state.raw_telemetry_logs.length > 200) {
      this.state.raw_telemetry_logs = this.state.raw_telemetry_logs.slice(0, 200);
    }

    if (this.supabase) {
      const insertRes = await this.supabase
        .from('raw_telemetry_logs')
        .insert({
          site_id: saved.site_id,
          dev_id: saved.dev_id,
          seq: saved.seq,
          device_ts: saved.ts,
          server_received_at: saved.server_received_at,
          imp_kwh: saved.imp_kwh,
          exp_kwh: saved.exp_kwh,
          power_w: saved.power_w,
          backfill: saved.backfill,
          signature_b64: saved.signature_b64,
          verification_status: saved.verification_status,
          reject_reason: saved.reject_reason,
          physical_check_status: saved.physical_check_status,
          physical_check_note: saved.physical_check_note,
          clock_drift_sec: saved.clock_drift_sec,
          canonical_payload: saved.canonical_payload,
        })
        .select('id')
        .maybeSingle();
      if (insertRes.error && insertRes.error.code !== '23505') {
        this.assertNoDbError('appendRawTelemetry', insertRes.error);
      }
      if (insertRes.data?.id) saved.id = Number(insertRes.data.id);

      if (entry.verification_status === 'accepted') {
        const dev = this.getDevice(entry.dev_id);
        if (dev) {
          if (!entry.backfill && entry.seq > dev.last_seq) {
            dev.last_seq = entry.seq;
          }
          dev.last_seen_at = entry.server_received_at;
          // Chỉ cập nhật last_seq theo chiều tăng đơn điệu (chống Lambda cũ ghi lùi seq!)
          const seqUpd = await this.supabase
            .from('devices')
            .update({ last_seq: dev.last_seq, last_seen_at: dev.last_seen_at })
            .eq('dev_id', dev.dev_id)
            .lt('last_seq', dev.last_seq);
          this.assertNoDbError('appendRawTelemetry:deviceSeq', seqUpd.error);
        }
      }
    } else {
      if (entry.verification_status === 'accepted') {
        const dev = this.getDevice(entry.dev_id);
        if (dev) {
          if (!entry.backfill && entry.seq > dev.last_seq) {
            dev.last_seq = entry.seq;
          }
          dev.last_seen_at = entry.server_received_at;
        }
      }
      this.persistLocal();
    }

    this.emit('telemetry', saved);
    return saved;
  }

  public async appendHourlyFromInput(input: HourlyReconciliationInput): Promise<HourlyRecord> {
    const core = reconcileHourlyRecord(input, this.state.site);
    return this.appendHourlyCore(core);
  }

  public async appendHourlyCore(core: HourlyRecordCore): Promise<HourlyRecord> {
    const normalizedCore: HourlyRecordCore = {
      ...core,
      bat_dau: normalizeIsoUtc7(core.bat_dau),
      ket_thuc: normalizeIsoUtc7(core.ket_thuc),
    };
    let record!: HourlyRecord;

    for (let attempt = 0; attempt < 3; attempt++) {
      if (this.supabase && attempt > 0) {
        await this.syncFromSupabase();
      }
      const sorted = [...this.state.hourly_records].sort((a, b) => a.chain_index - b.chain_index);
      const last = sorted.length > 0 ? sorted[sorted.length - 1] : null;
      const chain_index = last ? last.chain_index + 1 : 1;
      const prev_hash = last ? last.record_hash : GENESIS_HASH;
      const record_hash = computeHourlyRecordHash(normalizedCore, prev_hash);
      const nextId =
        this.state.hourly_records.length > 0
          ? Math.max(...this.state.hourly_records.map((r) => r.id)) + 1
          : 1;

      record = {
        ...normalizedCore,
        id: nextId,
        chain_index,
        prev_hash,
        record_hash,
        created_at: new Date().toISOString(),
      };

      if (this.supabase) {
        const { data, error } = await this.supabase
          .from('hourly_records')
          .insert({
            chain_index: record.chain_index,
            ma_he: record.ma_he,
            bat_dau: record.bat_dau,
            ket_thuc: record.ket_thuc,
            tong_phat_kwh: record.tong_phat_kwh,
            ban_luoi_kwh: record.ban_luoi_kwh,
            mua_luoi_kwh: record.mua_luoi_kwh,
            tu_dung_kwh: record.tu_dung_kwh,
            giam_sat_ban_luoi_kwh: record.giam_sat_ban_luoi_kwh,
            nguon_tong_phat: record.nguon_tong_phat,
            nguon_ban_luoi: record.nguon_ban_luoi,
            muc_du_lieu: record.muc_du_lieu,
            trang_thai: record.trang_thai,
            lech_nguon_pct: record.lech_nguon_pct,
            flag_reasons: record.flag_reasons,
            record_type: record.record_type,
            ref_record_id: record.ref_record_id,
            adjustment_reason: record.adjustment_reason,
            evidence_note: record.evidence_note,
            prev_hash: record.prev_hash,
            record_hash: record.record_hash,
          })
          .select('id')
          .single();

        if (error) {
          // Nếu 2 request đồng thời đụng nhau cùng chain_index (23505), đồng bộ lại rồi thử nối tiếp
          if (error.code === '23505' && attempt < 2) {
            continue;
          }
          this.assertNoDbError('appendHourlyCore', error);
        }
        if (data?.id) record.id = Number(data.id);
      }
      break;
    }

    this.state.hourly_records.push(record);
    // Tự động tính lại Bước 4 cho TẤT CẢ các kỳ đã lưu biên bản EVN ngay sau khi thêm bản ghi mới!
    const refreshedBills: Record<string, MonthlyBillSummary> = {};
    const existingMap = this.state.monthly_bills_by_period || {};
    for (const [ym, b] of Object.entries(existingMap)) {
      refreshedBills[ym] = reconcileMonthlyBill(
        this.state.hourly_records,
        b.evn_ban_luoi_kwh,
        b.evn_mua_luoi_kwh,
        b.ky_chot,
        b.so_bien_ban_evn
      );
    }
    const primaryYm = extractPeriodYearMonth(this.state.monthly_bill.ky_chot) || '2026-01';
    if (!refreshedBills[primaryYm]) {
      refreshedBills[primaryYm] = reconcileMonthlyBill(
        this.state.hourly_records,
        this.state.monthly_bill.evn_ban_luoi_kwh,
        this.state.monthly_bill.evn_mua_luoi_kwh,
        this.state.monthly_bill.ky_chot,
        this.state.monthly_bill.so_bien_ban_evn
      );
    }
    this.state.monthly_bills_by_period = refreshedBills;
    this.state.monthly_bill = refreshedBills[primaryYm];
    this.persistLocal();

    if (this.supabase) {
      const recYm = extractPeriodYearMonth(record.bat_dau) || primaryYm;
      const tasks: PromiseLike<unknown>[] = [
        this.supabase.from('monthly_bills').upsert({
          ma_he: this.state.site.ma_he,
          ky_chot: this.state.monthly_bill.ky_chot,
          evn_ban_luoi_kwh: this.state.monthly_bill.evn_ban_luoi_kwh,
          evn_mua_luoi_kwh: this.state.monthly_bill.evn_mua_luoi_kwh,
          he_thong_ban_luoi_kwh: this.state.monthly_bill.he_thong_ban_luoi_kwh,
          he_thong_mua_luoi_kwh: this.state.monthly_bill.he_thong_mua_luoi_kwh,
          sai_lech_pct: this.state.monthly_bill.sai_lech_pct,
          dat_nguong_2pct: this.state.monthly_bill.dat_nguong_2pct,
          ghi_chu: this.state.monthly_bill.ghi_chu,
          updated_at: this.state.monthly_bill.ngay_cap_nhat,
        }),
      ];
      if (refreshedBills[recYm]) {
        tasks.push(this.saveRuntimeKey(`monthly_bill_period:${recYm}`, refreshedBills[recYm]));
      }
      await Promise.all(tasks);
    }

    this.emit('hourly_record', record);
    return record;
  }

  public async appendAdjustmentForFlaggedRecord(
    refRecordId: number,
    adjustmentReason: string,
    evidenceNote: string
  ): Promise<HourlyRecord> {
    const target = this.state.hourly_records.find((r) => r.id === refRecordId);
    if (!target) {
      throw new Error(`Không tìm thấy bản ghi gốc id=${refRecordId}`);
    }
    const effective = this.getEffectiveHourlySlot(target.ma_he, target.bat_dau);
    if (effective?.trang_thai === 'da_giai_trinh') {
      throw new Error(
        `Khung giờ này đã được giải trình trước đó (bản ghi điều chỉnh #${effective.chain_index}). Không tạo thêm bản ghi giải trình trùng lặp trong chuỗi.`
      );
    }
    if (!effective || effective.trang_thai !== 'co_lech_nguon') {
      throw new Error(
        'Chỉ khung giờ lệch nguồn giữa IoT và công tơ mới được giải trình. Khung giờ bất thường vật lý hoặc thiếu dữ liệu không được giải trình để đưa vào hồ sơ.'
      );
    }
    const core: HourlyRecordCore = {
      ma_he: effective.ma_he,
      bat_dau: effective.bat_dau,
      ket_thuc: effective.ket_thuc,
      tong_phat_kwh: effective.tong_phat_kwh,
      ban_luoi_kwh: effective.ban_luoi_kwh,
      mua_luoi_kwh: effective.mua_luoi_kwh,
      tu_dung_kwh: effective.tu_dung_kwh,
      giam_sat_ban_luoi_kwh: effective.giam_sat_ban_luoi_kwh,
      nguon_tong_phat: effective.nguon_tong_phat,
      nguon_ban_luoi: effective.nguon_ban_luoi,
      muc_du_lieu: effective.muc_du_lieu,
      trang_thai: 'da_giai_trinh',
      lech_nguon_pct: effective.lech_nguon_pct,
      flag_reasons: effective.flag_reasons,
      record_type: 'dieu_chinh',
      ref_record_id: effective.id,
      adjustment_reason: adjustmentReason,
      evidence_note: evidenceNote,
    };
    return this.appendHourlyCore(core);
  }

  public async simulateTamperRecord(chainIndex: number, deltaKwh = 25): Promise<HourlyRecord> {
    if (this.state.tampered_simulation.active) {
      await this.restoreTamperedSimulation();
    }
    const target = this.state.hourly_records.find((r) => r.chain_index === chainIndex);
    if (!target) throw new Error(`Không tìm thấy bản ghi #${chainIndex}`);

    this.state.tampered_simulation = {
      active: true,
      tampered_chain_index: chainIndex,
      original_tu_dung_kwh: target.tu_dung_kwh,
    };
    target.tu_dung_kwh = Number(((target.tu_dung_kwh ?? 0) + deltaKwh).toFixed(3));
    this.persistLocal();
    await this.saveRuntimeKey('tampered_simulation', this.state.tampered_simulation);
    this.emit('tamper_simulated', { chain_index: chainIndex, deltaKwh });
    return target;
  }

  public async restoreTamperedSimulation(): Promise<boolean> {
    const sim = this.state.tampered_simulation;
    if (!sim.active || sim.tampered_chain_index === null) return false;
    const target = this.state.hourly_records.find(
      (r) => r.chain_index === sim.tampered_chain_index
    );
    if (target) {
      target.tu_dung_kwh = sim.original_tu_dung_kwh;
    }
    this.state.tampered_simulation = {
      active: false,
      tampered_chain_index: null,
      original_tu_dung_kwh: null,
    };
    this.persistLocal();
    await this.saveRuntimeKey('tampered_simulation', this.state.tampered_simulation);
    this.emit('tamper_restored', { restored: true });
    return true;
  }

  public async dispatchExternalAnchor(
    anchorType: 'hourly_external' | 'daily_email'
  ): Promise<HashAnchor> {
    const sorted = [...this.state.hourly_records].sort((a, b) => a.chain_index - b.chain_index);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const nextId =
      this.state.hash_anchors.length > 0
        ? Math.max(...this.state.hash_anchors.map((a) => a.id)) + 1
        : 1;
    const now = new Date();
    const anchor: HashAnchor = {
      id: nextId,
      ma_he: this.state.site.ma_he,
      anchor_type: anchorType,
      period_label:
        anchorType === 'hourly_external'
          ? `Chốt mã băm giờ (${formatVnTime(now)} UTC+7)`
          : `Email tổng hợp cuối ngày (${formatVnDate(now)})`,
      chain_index_from: first?.chain_index ?? 0,
      chain_index_to: last?.chain_index ?? 0,
      head_hash: last?.record_hash ?? GENESIS_HASH,
      recipients:
        anchorType === 'hourly_external'
          ? ['anchor-webhook@recxchange-audit.vn']
          : ['esg@nhamay-a.vn', 'dangky@irec-partner.vn'],
      sent_at: now.toISOString(),
    };
    this.state.hash_anchors.unshift(anchor);
    this.persistLocal();
    if (this.supabase) {
      await this.supabase.from('hash_anchors').insert({
        ma_he: anchor.ma_he,
        anchor_type: anchor.anchor_type,
        period_label: anchor.period_label,
        chain_index_from: anchor.chain_index_from,
        chain_index_to: anchor.chain_index_to,
        head_hash: anchor.head_hash,
        recipients: anchor.recipients,
        sent_at: anchor.sent_at,
      });
    }
    return anchor;
  }

  public async createAuditLink(
    label: string,
    createdBy: string,
    expiresDays = 30
  ): Promise<AuditLink> {
    const token = `audit-${this.state.site.ma_he.toLowerCase()}-${crypto.randomBytes(6).toString('hex')}`;
    const expires = new Date(Date.now() + expiresDays * 86400 * 1000).toISOString();
    const link: AuditLink = {
      token,
      ma_he: this.state.site.ma_he,
      label,
      created_by: createdBy,
      expires_at: expires,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    this.state.audit_links.unshift(link);
    this.persistLocal();
    if (this.supabase) {
      await this.supabase.from('audit_links').insert(link);
    }
    return link;
  }

  public getIssueReports(): IssueReport[] {
    if (!Array.isArray(this.state.issue_reports)) {
      this.state.issue_reports = [];
    }
    return this.sortIssues(this.state.issue_reports);
  }

  /**
   * Đọc trực tiếp từng dòng issue:* và issue_comment:* từ Supabase (1 truy vấn nhẹ, không đọc 9 bảng).
   */
  public async fetchIssuesFresh(): Promise<IssueReport[]> {
    if (!this.supabase) return this.getIssueReports();
    const { data, error } = await this.supabase
      .from('system_runtime_state')
      .select('key, value')
      .or('key.like.issue:%,key.like.issue_comment:%,key.eq.issue_reports');
    this.assertNoDbError('fetchIssuesFresh', error);
    const parsed = this.parseIssuesFromRuntimeRows(
      (data || []) as Array<{ key: string; value: unknown }>
    );
    this.state.issue_reports = parsed;
    return parsed;
  }

  /**
   * Đọc tươi đúng 1 báo cáo kèm toàn bộ luồng trao đổi từ Supabase theo ID (không phụ thuộc RAM).
   */
  public async fetchIssueByIdFresh(id: number): Promise<IssueReport | null> {
    if (!this.supabase) {
      return (this.state.issue_reports || []).find((r) => r.id === id) || null;
    }
    const { data, error } = await this.supabase
      .from('system_runtime_state')
      .select('key, value')
      .or(`key.eq.issue:${id},key.like.issue_comment:${id}:%,key.eq.issue_reports`);
    this.assertNoDbError(`fetchIssueByIdFresh:${id}`, error);
    const parsed = this.parseIssuesFromRuntimeRows(
      (data || []) as Array<{ key: string; value: unknown }>
    );
    return parsed.find((r) => r.id === id) || null;
  }

  public async getAuditLinkFresh(token: string): Promise<AuditLink | undefined> {
    if (!this.supabase) return this.getAuditLink(token);
    const { data, error } = await this.supabase
      .from('audit_links')
      .select('*')
      .eq('token', token)
      .maybeSingle();
    this.assertNoDbError('getAuditLinkFresh', error);
    if (!data || !data.is_active) return undefined;
    const exp = Date.parse(data.expires_at);
    if (!Number.isNaN(exp) && exp <= Date.now()) return undefined;
    return data as AuditLink;
  }

  /**
   * Đếm số lượt gửi câu hỏi / trả lời trên 1 đường dẫn kiểm toán trong `windowSec` giây gần nhất (toàn cục trên Postgres).
   */
  public async countRecentAuditWrites(token: string, windowSec = 30): Promise<number> {
    if (!this.supabase) return 0;
    const sinceIso = new Date(Date.now() - windowSec * 1000).toISOString();
    const { count, error } = await this.supabase
      .from('access_audit_logs')
      .select('id', { count: 'exact', head: true })
      .in('action', ['audit_report_issue', 'audit_reply_issue'])
      .contains('metadata', { audit_token: token })
      .gte('created_at', sinceIso);
    if (error) return 0;
    return count ?? 0;
  }

  public async createIssueReport(
    input: {
      reporter_role: UserRole | 'audit_link';
      reporter_name: string;
      reporter_email: string | null;
      audit_link_token?: string | null;
      category: IssueCategory;
      severity: IssueSeverity;
      description: string;
      ref_type?: IssueRefType;
      ref_label?: string | null;
      ref_hash?: string | null;
    },
    auditMeta?: { actor_role: string; actor_name: string; action: string }
  ): Promise<IssueReport> {
    if (!Array.isArray(this.state.issue_reports)) {
      this.state.issue_reports = [];
    }
    const cleanDesc = input.description.trim();
    const cleanRefLabel = input.ref_label?.trim() || null;

    let nextId: number;
    if (this.supabase) {
      nextId = await this.allocateAtomicIdAndLog({
        actor_role: auditMeta?.actor_role || (input.reporter_role === 'audit_link' ? 'kiem_toan_vien' : input.reporter_role),
        actor_name: auditMeta?.actor_name || input.reporter_name,
        action: auditMeta?.action || (input.reporter_role === 'audit_link' ? 'audit_report_issue' : 'report_issue'),
        target: `[${input.category}] ${cleanRefLabel || cleanDesc.slice(0, 60)}`,
        metadata: input.audit_link_token ? { audit_token: input.audit_link_token } : {},
      });
    } else {
      nextId =
        this.state.issue_reports.length > 0
          ? Math.max(...this.state.issue_reports.map((r) => r.id)) + 1
          : 1;
      if (auditMeta) {
        await this.logAccess(
          auditMeta.actor_role,
          auditMeta.actor_name,
          auditMeta.action,
          `#${nextId} [${input.category}] ${cleanRefLabel || cleanDesc.slice(0, 60)}`,
          input.audit_link_token ? { audit_token: input.audit_link_token } : {}
        );
      }
    }

    const now = new Date().toISOString();
    const report: IssueReport = {
      id: nextId,
      site_id: this.state.site.ma_he || 'BD-001',
      reporter_role: input.reporter_role,
      reporter_name: input.reporter_name,
      reporter_email: input.reporter_email,
      audit_link_token: input.audit_link_token || null,
      category: input.category,
      severity: input.severity,
      description: cleanDesc,
      ref_type: input.ref_type || 'general',
      ref_label: cleanRefLabel,
      ref_hash: input.ref_hash?.trim() || null,
      status: 'moi',
      admin_reply: null,
      comments: [],
      created_at: now,
      updated_at: now,
    };

    if (this.supabase) {
      // Lưu mỗi báo cáo vào 1 dòng độc lập key="issue:<id>" -> 100% không ghi đè nhau khi gửi song song!
      await this.saveRuntimeKey(`issue:${report.id}`, report);
    } else {
      this.state.issue_reports.unshift(report);
      if (this.state.issue_reports.length > 200) {
        this.state.issue_reports = this.state.issue_reports.slice(0, 200);
      }
      this.persistLocal();
    }
    this.emit('issue_updated', report);
    return report;
  }

  public async updateIssueReport(
    id: number,
    patch: { status?: IssueStatus; admin_reply?: string },
    authorName = 'Quản trị viên hệ thống'
  ): Promise<IssueReport> {
    const target = await this.fetchIssueByIdFresh(id);
    if (!target) {
      throw new Error(`Không tìm thấy báo cáo #${id}.`);
    }
    const now = new Date().toISOString();
    if (patch.status) target.status = patch.status;

    const cleanReply = patch.admin_reply !== undefined ? patch.admin_reply.trim() : '';
    const hasNewReply = Boolean(cleanReply && cleanReply !== target.admin_reply);
    if (hasNewReply) {
      target.admin_reply = cleanReply;
    }
    target.updated_at = now;

    if (this.supabase) {
      // Lưu trạng thái trên dòng issue:<id> (không giữ mảng comments trong dòng issue để tránh ghi đè luồng trao đổi song song)
      const { comments: _detached, ...baseIssue } = target;
      await this.saveRuntimeKey(`issue:${target.id}`, { ...baseIssue, comments: [] });

      if (hasNewReply) {
        const commentId = await this.allocateAtomicIdAndLog({
          actor_role: 'quan_tri',
          actor_name: authorName,
          action: 'update_issue',
          target: `#${target.id} -> ${target.status}`,
        });
        await this.saveRuntimeKey(`issue_comment:${target.id}:${commentId}`, {
          issue_id: target.id,
          id: commentId,
          author_role: 'quan_tri',
          author_name: authorName,
          body: cleanReply,
          created_at: now,
        });
      } else {
        await this.logAccess('quan_tri', authorName, 'update_issue', `#${target.id} -> ${target.status}`);
      }
      const fresh = (await this.fetchIssueByIdFresh(id)) || target;
      this.emit('issue_updated', fresh);
      return fresh;
    }

    if (hasNewReply) {
      if (!Array.isArray(target.comments)) target.comments = [];
      target.comments.push({
        id: target.comments.length + 1,
        author_role: 'quan_tri',
        author_name: authorName,
        body: cleanReply,
        created_at: now,
      });
    }
    await this.logAccess('quan_tri', authorName, 'update_issue', `#${target.id} -> ${target.status}`);
    this.persistLocal();
    this.emit('issue_updated', target);
    return target;
  }

  public async appendIssueComment(
    id: number,
    author: { role: UserRole | 'audit_link'; name: string },
    body: string,
    auditMeta?: { actor_role: string; actor_name: string; action: string; audit_token?: string }
  ): Promise<IssueReport> {
    const target = await this.fetchIssueByIdFresh(id);
    if (!target) {
      throw new Error(`Không tìm thấy báo cáo #${id}.`);
    }
    const now = new Date().toISOString();
    const clean = body.trim();

    if (this.supabase) {
      // Mỗi phản hồi là 1 dòng độc lập key="issue_comment:<issueId>:<commentId>" -> gửi song song không bao giờ mất!
      const commentId = await this.allocateAtomicIdAndLog({
        actor_role: auditMeta?.actor_role || (author.role === 'audit_link' ? 'kiem_toan_vien' : author.role),
        actor_name: auditMeta?.actor_name || author.name,
        action: auditMeta?.action || (author.role === 'audit_link' ? 'audit_reply_issue' : 'reply_issue'),
        target: `#${target.id}: ${clean.slice(0, 60)}`,
        metadata: auditMeta?.audit_token ? { audit_token: auditMeta.audit_token } : {},
      });
      await this.saveRuntimeKey(`issue_comment:${target.id}:${commentId}`, {
        issue_id: target.id,
        id: commentId,
        author_role: author.role,
        author_name: author.name,
        body: clean,
        created_at: now,
      });
      if (author.role === 'quan_tri') {
        const { comments: _detached, ...baseIssue } = target;
        await this.saveRuntimeKey(`issue:${target.id}`, {
          ...baseIssue,
          admin_reply: clean,
          updated_at: now,
          comments: [],
        });
      }
      const fresh = (await this.fetchIssueByIdFresh(id)) || target;
      this.emit('issue_updated', fresh);
      return fresh;
    }

    if (!Array.isArray(target.comments)) target.comments = [];
    target.comments.push({
      id: target.comments.length + 1,
      author_role: author.role,
      author_name: author.name,
      body: clean,
      created_at: now,
    });
    if (author.role === 'quan_tri') {
      target.admin_reply = clean;
    }
    target.updated_at = now;
    if (auditMeta) {
      await this.logAccess(
        auditMeta.actor_role,
        auditMeta.actor_name,
        auditMeta.action,
        `#${target.id}: ${clean.slice(0, 60)}`,
        auditMeta.audit_token ? { audit_token: auditMeta.audit_token } : {}
      );
    }
    this.persistLocal();
    this.emit('issue_updated', target);
    return target;
  }

  public getAuditLink(token: string): AuditLink | undefined {
    const now = Date.now();
    return this.state.audit_links.find((l) => {
      if (l.token !== token || !l.is_active) return false;
      const exp = Date.parse(l.expires_at);
      return Number.isNaN(exp) || exp > now;
    });
  }

  public async logAccess(
    actor_role: string,
    actor_name: string,
    action: string,
    target: string,
    metadata: Record<string, unknown> = {}
  ): Promise<AccessAuditLog> {
    const nextId =
      this.state.access_audit_logs.length > 0
        ? Math.max(...this.state.access_audit_logs.map((l) => l.id)) + 1
        : 1;
    const entry: AccessAuditLog = {
      id: nextId,
      actor_role,
      actor_name,
      action,
      target,
      metadata,
      created_at: new Date().toISOString(),
    };
    this.state.access_audit_logs.unshift(entry);
    if (this.state.access_audit_logs.length > 200) {
      this.state.access_audit_logs = this.state.access_audit_logs.slice(0, 200);
    }
    this.persistLocal();
    if (this.supabase) {
      await this.supabase.from('access_audit_logs').insert({
        actor_role,
        actor_name,
        action,
        target,
        metadata,
      });
    }
    return entry;
  }

  public async updateMonthlyBill(
    evnExportKwh: number,
    evnImportKwh: number,
    kyChot: string,
    soBienBanEvn: string
  ): Promise<MonthlyBillSummary> {
    const ym = extractPeriodYearMonth(kyChot);
    if (!ym) {
      throw new Error(
        'Kỳ chốt không hợp lệ. Vui lòng nhập tháng/năm có thật theo dạng MM/YYYY (VD: 01/2026, tháng từ 01 đến 12).'
      );
    }
    const bill = reconcileMonthlyBill(
      this.state.hourly_records,
      evnExportKwh,
      evnImportKwh,
      kyChot,
      soBienBanEvn
    );
    if (!this.state.monthly_bills_by_period) {
      this.state.monthly_bills_by_period = {};
    }
    this.state.monthly_bills_by_period[ym] = bill;
    // Giữ nguyên biên bản 2026-01 làm mặc định trên bảng chính nếu cập nhật kỳ khác (không làm mất kỳ 01!)
    if (ym === '2026-01' || !this.state.monthly_bills_by_period['2026-01']) {
      this.state.monthly_bill = bill;
    }
    this.persistLocal();

    if (this.supabase) {
      const [billUpsert] = await Promise.all([
        this.supabase.from('monthly_bills').upsert({
          ma_he: this.state.site.ma_he,
          ky_chot: this.state.monthly_bill.ky_chot,
          evn_ban_luoi_kwh: this.state.monthly_bill.evn_ban_luoi_kwh,
          evn_mua_luoi_kwh: this.state.monthly_bill.evn_mua_luoi_kwh,
          he_thong_ban_luoi_kwh: this.state.monthly_bill.he_thong_ban_luoi_kwh,
          he_thong_mua_luoi_kwh: this.state.monthly_bill.he_thong_mua_luoi_kwh,
          sai_lech_pct: this.state.monthly_bill.sai_lech_pct,
          dat_nguong_2pct: this.state.monthly_bill.dat_nguong_2pct,
          ghi_chu: this.state.monthly_bill.ghi_chu,
          updated_at: this.state.monthly_bill.ngay_cap_nhat,
        }),
        this.saveRuntimeKey('monthly_bill_doc', { so_bien_ban_evn: this.state.monthly_bill.so_bien_ban_evn }),
        this.saveRuntimeKey(`monthly_bill_period:${ym}`, bill),
      ]);
      this.assertNoDbError('updateMonthlyBill', billUpsert.error);
    }

    return bill;
  }

  public async updateDemoMode(patch: Partial<Omit<StoreSnapshot['demo_mode'], 'points'>>) {
    this.state.demo_mode = { ...this.state.demo_mode, ...patch };
    this.persistLocal();
    await this.saveRuntimeKey('demo_mode', this.state.demo_mode);
    this.emit('demo_mode', this.state.demo_mode);
    return this.state.demo_mode;
  }

  public async pushDemoPoint(point: DemoPoint) {
    this.state.demo_mode.points.push(point);
    if (this.state.demo_mode.points.length > 30) {
      this.state.demo_mode.points = this.state.demo_mode.points.slice(-30);
    }
    this.persistLocal();
    await this.saveRuntimeKey('demo_mode', this.state.demo_mode);
    this.emit('demo_point', point);
  }
}

export const store = new RecxStore();
