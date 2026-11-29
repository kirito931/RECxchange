import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  DEMO_USERS,
  issueSessionToken,
  verifySessionToken,
  type AuthTokenPayload,
} from '../crypto/authToken.js';
import { signTelemetry, verifyHashChain } from '../crypto/signing.js';
import {
  buildDossierReport,
  evaluateReadinessGates,
  extractPeriodYearMonth,
  isManualReplacementRecord,
  isWholeOneHourSlot,
  runAntiTamper201010Test,
} from '../engine/reconciliation.js';
import { mqttWorker } from '../ingestion/mqttWorker.js';
import { processIncomingTelemetry } from '../ingestion/telemetryService.js';
import { store } from '../storage/store.js';
import type { IssueReport, TelemetryDataFields, UserRole } from '../types.js';

export const apiRouter = Router();
const DEMO_RESET_ENABLED = env.ENABLE_DEMO_RESET;

// Chặn trình duyệt / proxy giữ cache dữ liệu API cũ
apiRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  next();
});

// Kiểm tra quyền xem/trao đổi báo cáo thống nhất cho GET /dashboard, GET /issues và POST /issues/:id/reply
function canActorAccessIssue(
  actor: AuthTokenPayload,
  issue: IssueReport,
  siteId: string
): boolean {
  if (actor.role === 'quan_tri') return true;
  if (actor.role === 'nha_may') {
    return (
      issue.reporter_email === actor.email ||
      issue.reporter_role === 'nha_may' ||
      (issue.site_id === siteId &&
        (issue.reporter_role === 'audit_link' || issue.reporter_role === 'kiem_toan_vien'))
    );
  }
  return (
    issue.reporter_email === actor.email ||
    issue.reporter_role === actor.role ||
    issue.reporter_role === 'audit_link'
  );
}

// Giới hạn tần suất gửi trên cổng kiểm toán công khai (tối đa 5 lượt / 30 giây theo token)
const auditWriteBuckets = new Map<string, number[]>();
const AUDIT_RATE_WINDOW_MS = 30_000;
const AUDIT_RATE_MAX_WRITES = 5;

async function checkAuditRateLimit(token: string, res: Response): Promise<boolean> {
  const now = Date.now();
  const prev = (auditWriteBuckets.get(token) || []).filter((ts) => now - ts < AUDIT_RATE_WINDOW_MS);
  if (prev.length >= AUDIT_RATE_MAX_WRITES) {
    res.status(429).json({
      error: 'Bạn gửi quá nhanh (tối đa 5 lượt trong 30 giây). Vui lòng thử lại sau ít giây.',
    });
    return false;
  }
  const pgRecent = await store.countRecentAuditWrites(token, Math.round(AUDIT_RATE_WINDOW_MS / 1000));
  if (pgRecent >= AUDIT_RATE_MAX_WRITES) {
    res.status(429).json({
      error: 'Bạn gửi quá nhanh (tối đa 5 lượt trong 30 giây). Vui lòng thử lại sau ít giây.',
    });
    return false;
  }
  prev.push(now);
  auditWriteBuckets.set(token, prev);
  return true;
}

function requireDemoEnabled(res: Response): boolean {
  if (!DEMO_RESET_ENABLED) {
    res.status(403).json({
      error: 'API chế độ demo đã bị tắt trong môi trường vận hành chính thức.',
    });
    return false;
  }
  return true;
}

// Chỉ nhận Bearer Token qua HTTP Header (không chấp nhận ?token= trên URL để tránh lộ lịch sử/log)
function extractBearerToken(req: Request): string | null {
  const auth = req.header('authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

function requireAuth(
  req: Request,
  res: Response,
  allowedRoles?: UserRole[]
): AuthTokenPayload | null {
  const token = extractBearerToken(req);
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({
      error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
    });
    return null;
  }
  if (allowedRoles && !allowedRoles.includes(payload.role)) {
    res.status(403).json({
      error: `Tài khoản "${payload.email}" (vai trò ${payload.role}) không có quyền thực hiện thao tác này.`,
    });
    return null;
  }
  return payload;
}

// 0. Đăng nhập & cấp Bearer Token ký số HMAC-SHA256
apiRouter.post('/auth/login', async (req, res) => {
  const schema = z.object({
    email: z.string().email('Email không đúng định dạng'),
    password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
    role: z.enum(['nha_may', 'don_vi_dang_ky', 'kiem_toan_vien', 'quan_tri']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin đăng nhập không hợp lệ.' });
    return;
  }

  const cleanEmail = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;

  const matched = Object.values(DEMO_USERS).find((u) => u.email.toLowerCase() === cleanEmail);
  if (matched) {
    if (matched.password !== password) {
      res.status(401).json({ error: 'Mật khẩu không đúng cho tài khoản này.' });
      return;
    }
    const token = issueSessionToken({
      email: matched.email,
      full_name: matched.full_name,
      organization: matched.organization,
      role: matched.role,
      auth_mode: 'demo',
    });
    res.json({
      token,
      session: {
        email: matched.email,
        full_name: matched.full_name,
        organization: matched.organization,
        role: matched.role,
        auth_mode: 'demo',
        logged_in_at: new Date().toISOString(),
      },
    });
    return;
  }

  res.status(401).json({
    error:
      'Email không thuộc danh sách tài khoản được cấp quyền trên hệ thống. Vui lòng dùng tài khoản hợp lệ hoặc nút "Vào nhanh bản Demo".',
  });
});

apiRouter.get('/health', (_req, res) => {
  const snap = store.getSnapshot();
  res.json({
    ok: true,
    storage_mode: store.getStorageMode(),
    demo_reset_enabled: DEMO_RESET_ENABLED,
    mqtt: mqttWorker.getStatus(),
    site: snap.site.ma_he,
    chain_records: snap.hourly_records.length,
    server_time: new Date().toISOString(),
  });
});

// Dashboard: trả kèm readiness_gates (4 điều kiện cổng kiểm tra xuất hồ sơ)
apiRouter.get('/dashboard', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const snap = await store.syncFromSupabase();
  const gateEval = evaluateReadinessGates(
    snap.hourly_records,
    snap.monthly_bill,
    null,
    snap.monthly_bills_by_period
  );
  const { effective, chainCheck } = gateEval;

  const totalDayGen = Number(
    effective.reduce((sum, r) => sum + (r.tong_phat_kwh ?? 0), 0).toFixed(1)
  );
  const totalDaySelfUse = chainCheck.valid
    ? Number(
        effective
          .filter((r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh')
          .reduce((sum, r) => sum + (r.tu_dung_kwh ?? 0), 0)
          .toFixed(1)
      )
    : 0;
  const matched3Sources = effective.filter(
    (r) =>
      (r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh') &&
      r.giam_sat_ban_luoi_kwh !== null
  ).length;
  const flaggedHours = effective.filter(
    (r) =>
      r.trang_thai === 'co_lech_nguon' ||
      r.trang_thai === 'thieu_du_lieu' ||
      r.trang_thai === 'bat_thuong_vat_ly'
  );
  const rejectedLogs = snap.raw_telemetry_logs.filter(
    (l) => l.verification_status === 'rejected'
  );

  // Sắp xếp nhật ký mới nhất lên trên theo thứ tự ghi nhận thực tế (id DESC)
  const sortedLogs = [...snap.raw_telemetry_logs]
    .sort((a, b) => b.id - a.id)
    .slice(0, 50);
  const sortedAnchors = [...snap.hash_anchors].sort((a, b) => b.id - a.id);

  const allIssues = snap.issue_reports || [];
  const visibleIssues = allIssues.filter((i) => canActorAccessIssue(actor, i, snap.site.ma_he));
  const openIssuesCount = visibleIssues.filter((i) => i.status !== 'da_xong').length;

  res.json({
    storage_mode: store.getStorageMode(),
    demo_reset_enabled: DEMO_RESET_ENABLED,
    mqtt: mqttWorker.getStatus(),
    site: snap.site,
    devices: snap.devices.map(({ private_key_pem_demo: _hidden, ...pub }) => pub),
    kpis: {
      san_luong_trong_ngay_kwh: totalDayGen,
      tu_dung_hop_le_kwh: totalDaySelfUse,
      gio_khop_du_3_nguon: matched3Sources,
      tong_gio_co_nang: effective.length,
      gio_bi_gan_co: flaggedHours.length,
      ban_ghi_bi_tu_choi: rejectedLogs.length,
    },
    export_blocked: !gateEval.all_passed,
    block_reason: gateEval.block_reason,
    readiness_gates: gateEval.gates,
    effective_hourly: effective,
    all_chain_records: snap.hourly_records,
    raw_telemetry_logs: sortedLogs,
    hash_anchors: sortedAnchors,
    monthly_bill: snap.monthly_bill,
    monthly_bills_by_period: snap.monthly_bills_by_period || {},
    chain_integrity: chainCheck,
    tampered_simulation: snap.tampered_simulation,
    demo_mode: snap.demo_mode,
    audit_links: snap.audit_links,
    access_audit_logs: snap.access_audit_logs.slice(0, 30),
    issue_reports: visibleIssues,
    open_issues_count: openIssuesCount,
  });
});

apiRouter.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);
  const unsubscribe = store.subscribe((evt) => {
    res.write(`data: ${JSON.stringify(evt)}\n\n`);
  });
  const keepAlive = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});

apiRouter.post('/telemetry', async (req, res) => {
  try {
    await store.syncFromSupabase();
    const outcome = await processIncomingTelemetry(req.body, 'http_post');
    res.status(outcome.accepted ? 201 : 422).json(outcome);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi dữ liệu' });
  }
});

apiRouter.get('/simulator/device-credentials', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
  if (!requireDemoEnabled(res)) return;
  await store.syncFromSupabase();
  const dev = store.getDevice('GW01');
  if (!dev || !dev.private_key_pem_demo) {
    res.status(404).json({ error: 'Không có thiết bị demo GW01' });
    return;
  }
  res.json({
    site_id: dev.site_id,
    dev_id: dev.dev_id,
    next_seq: store.getNextSimSeq('GW01'),
    private_key_pem: dev.private_key_pem_demo,
    public_key_pem: dev.public_key_pem,
  });
});

apiRouter.post('/demo/config', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;
  if (!requireDemoEnabled(res)) return;
  const schema = z.object({
    enabled: z.boolean().optional(),
    mock_inverter_w: z.number().min(50).max(500000).optional(),
    bulb_load_w: z.number().min(0).max(10000).optional(),
    reverse_export_dpdt: z.boolean().optional(),
    interval_sec: z.number().min(2).max(60).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Tham số chế độ Demo không hợp lệ.' });
    return;
  }
  await store.syncFromSupabase();
  const updated = await store.updateDemoMode(parsed.data);
  res.json(updated);
});

apiRouter.post('/demo/simulate-tick', async (req, res) => {
  // Kiểm tra quyền truy cập TRƯỚC khi kiểm tra tên kịch bản (Kiểm toán / Đơn vị ĐK gọi sai vẫn bị chặn 403)
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;
  if (!requireDemoEnabled(res)) return;

  const scenarioSchema = z.object({
    scenario: z
      .enum(['normal', 'bulb_on_100w', 'bulb_on_200w', 'over_export_flag', 'forged_sig'])
      .default('normal'),
  });
  const parsedScenario = scenarioSchema.safeParse(req.body || {});
  if (!parsedScenario.success) {
    res.status(400).json({
      error:
        'Tên kịch bản demo không hợp lệ. Chỉ chấp nhận: normal, bulb_on_100w, bulb_on_200w, over_export_flag, forged_sig.',
    });
    return;
  }
  const { scenario } = parsedScenario.data;
  if (scenario === 'forged_sig' && actor.role !== 'quan_tri') {
    res.status(403).json({
      error: `Tài khoản "${actor.email}" (vai trò ${actor.role}) không có quyền gửi gói giả sai chữ ký.`,
    });
    return;
  }

  await store.syncFromSupabase();
  const dev = store.getDevice('GW01');
  if (!dev || !dev.private_key_pem_demo) {
    res.status(404).json({ error: 'Thiếu khóa thiết bị demo GW01. Hãy bấm Reset dữ liệu mẫu.' });
    return;
  }

  const demo = store.getSnapshot().demo_mode;
  const invW = demo.mock_inverter_w;
  let powerW = demo.bulb_load_w;
  if (scenario === 'bulb_on_100w') {
    powerW = 100;
    await store.updateDemoMode({ enabled: true, bulb_load_w: 100, reverse_export_dpdt: false });
  } else if (scenario === 'bulb_on_200w') {
    powerW = 200;
    await store.updateDemoMode({ enabled: true, bulb_load_w: 200, reverse_export_dpdt: false });
  } else if (scenario === 'over_export_flag') {
    powerW = -(invW + 150);
    await store.updateDemoMode({ enabled: true, reverse_export_dpdt: true });
  } else if (!demo.enabled) {
    await store.updateDemoMode({ enabled: true });
  } else if (demo.reverse_export_dpdt) {
    powerW = -(invW + 120);
  }

  // Không bao giờ dùng trùng seq kể cả với gói giả vừa bị từ chối!
  const nextSeq = store.getNextSimSeq(dev.dev_id);
  const fields: TelemetryDataFields = {
    site_id: dev.site_id,
    dev_id: dev.dev_id,
    seq: nextSeq,
    ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    imp_kwh: Number((15250 + nextSeq * 0.02).toFixed(3)),
    exp_kwh: Number((1190 + nextSeq * 0.015).toFixed(3)),
    power_w: powerW,
    backfill: false,
  };

  const signed = signTelemetry(fields, dev.private_key_pem_demo);
  const sig = scenario === 'forged_sig' ? 'TAMPERED_DEMO_SIGNATURE_INVALID==' : signed.sig;
  const outcome = await processIncomingTelemetry({ ...fields, sig }, 'simulator');
  res.json(outcome);
});

apiRouter.patch('/site/threshold', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
  const val = Number(req.body?.nguong_lech_pct);
  if (!Number.isFinite(val) || val < 0.5 || val > 25) {
    res.status(400).json({ error: 'Ngưỡng lệch phải nằm trong khoảng 0,5% – 25%.' });
    return;
  }
  await store.syncFromSupabase();
  const site = await store.updateSiteThreshold(val);
  await store.logAccess(
    actor.role,
    `${actor.full_name} (${actor.email})`,
    'update_threshold',
    `Ngưỡng lệch theo giờ -> ${val}% (áp dụng cho bản ghi mới)`
  );
  res.json(site);
});

// Nhập CSV chặt chẽ: BẮT BUỘC mốc tròn giờ đúng 1 giờ (chặn 09:30–10:30), chống chồng lấn & trùng lặp, tự tính lại Bước 4 EVN!
apiRouter.post('/reconciliation/import-csv', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;

  const csvText = String(req.body?.csv || '')
    .replace(/^\uFEFF/, '')
    .trim();
  const mucDuLieu = req.body?.muc_du_lieu === 'thang' ? 'thang' : 'gio';
  if (!csvText) {
    res.status(400).json({ error: 'Nội dung CSV đang trống.' });
    return;
  }
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    res.status(400).json({ error: 'CSV cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu.' });
    return;
  }

  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const requiredCols = ['bat_dau', 'ket_thuc', 'tong_phat_kwh', 'ban_luoi_kwh'];
  const missingCols = requiredCols.filter((c) => !header.includes(c));
  if (missingCols.length > 0) {
    res.status(400).json({
      error: `Thiếu cột CSV: ${missingCols.join(', ')}.`,
    });
    return;
  }

  const idx = (name: string) => header.indexOf(name);
  await store.syncFromSupabase();
  const site = store.getSnapshot().site;

  const parsedRows: Array<{
    lineNo: number;
    bat_dau: string;
    ket_thuc: string;
    tong_phat_kwh: number | null;
    ban_luoi_kwh: number | null;
    mua_luoi_kwh: number | null;
    giam_sat_ban_luoi_kwh: number | null;
    nguon_tong_phat: string;
    nguon_ban_luoi: string;
  }> = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const batDau = cols[idx('bat_dau')] || '';
    const ketThuc = cols[idx('ket_thuc')] || '';
    if (!batDau || Number.isNaN(Date.parse(batDau)) || !ketThuc || Number.isNaN(Date.parse(ketThuc))) {
      res.status(400).json({
        error: `Dòng ${i + 1}: bat_dau/ket_thuc sai định dạng ISO-8601 (VD: 2026-01-16T09:00:00+07:00).`,
      });
      return;
    }

    if (Date.parse(ketThuc) <= Date.parse(batDau)) {
      res.status(400).json({
        error: `Dòng ${i + 1}: Thời điểm kết thúc phải sau thời điểm bắt đầu.`,
      });
      return;
    }

    if (mucDuLieu === 'gio' && !isWholeOneHourSlot(batDau, ketThuc)) {
      res.status(400).json({
        error: `Dòng ${i + 1}: Không chấp nhận giờ lẻ (${batDau} – ${ketThuc}). Cần mốc tròn 1 giờ (VD: 09:00–10:00).`,
      });
      return;
    }

    const parseNumStrict = (colName: string): number | null => {
      const ci = idx(colName);
      if (ci < 0) return null;
      const raw = cols[ci];
      if (raw === '' || raw === undefined) return null;
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        throw new Error(`Dòng ${i + 1}: Giá trị "${raw}" ở cột ${colName} không phải là số hợp lệ.`);
      }
      return n;
    };

    try {
      parsedRows.push({
        lineNo: i + 1,
        bat_dau: batDau,
        ket_thuc: ketThuc,
        tong_phat_kwh: parseNumStrict('tong_phat_kwh'),
        ban_luoi_kwh: parseNumStrict('ban_luoi_kwh'),
        mua_luoi_kwh: parseNumStrict('mua_luoi_kwh'),
        giam_sat_ban_luoi_kwh: parseNumStrict('giam_sat_ban_luoi_kwh'),
        nguon_tong_phat: cols[idx('nguon_tong_phat')] || 'inverter_api',
        nguon_ban_luoi:
          cols[idx('nguon_ban_luoi')] || (mucDuLieu === 'thang' ? 'bien_ban_thang' : 'cong_to'),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi đọc dòng CSV.' });
      return;
    }
  }

  // Hàm so sánh số liệu giữa 2 dòng cùng khung giờ để phát hiện xung đột (thay vì bỏ qua âm thầm)
  const eqNum = (a: number | null | undefined, b: number | null | undefined) => {
    if (a == null && b == null) return true;
    if (a == null || b == null) return false;
    return Math.abs(a - b) < 0.001;
  };
  const isSameMetrics = (
    a: {
      tong_phat_kwh: number | null;
      ban_luoi_kwh: number | null;
      mua_luoi_kwh: number | null;
      giam_sat_ban_luoi_kwh: number | null;
    },
    b: {
      tong_phat_kwh: number | null;
      ban_luoi_kwh: number | null;
      mua_luoi_kwh: number | null;
      giam_sat_ban_luoi_kwh: number | null;
    }
  ) =>
    eqNum(a.tong_phat_kwh, b.tong_phat_kwh) &&
    eqNum(a.ban_luoi_kwh, b.ban_luoi_kwh) &&
    eqNum(a.mua_luoi_kwh, b.mua_luoi_kwh) &&
    eqNum(a.giam_sat_ban_luoi_kwh, b.giam_sat_ban_luoi_kwh);

  const describeMetricDiffs = (
    oldM: {
      tong_phat_kwh: number | null;
      ban_luoi_kwh: number | null;
      mua_luoi_kwh: number | null;
      giam_sat_ban_luoi_kwh: number | null;
    },
    newM: {
      tong_phat_kwh: number | null;
      ban_luoi_kwh: number | null;
      mua_luoi_kwh: number | null;
      giam_sat_ban_luoi_kwh: number | null;
    }
  ): string => {
    const diffs: string[] = [];
    const fmt = (v: number | null) =>
      v === null || v === undefined ? 'trống' : `${v.toLocaleString('vi-VN')} kWh`;
    if (!eqNum(oldM.tong_phat_kwh, newM.tong_phat_kwh)) {
      diffs.push(`Tổng phát cũ: ${fmt(oldM.tong_phat_kwh)}, mới: ${fmt(newM.tong_phat_kwh)}`);
    }
    if (!eqNum(oldM.ban_luoi_kwh, newM.ban_luoi_kwh)) {
      diffs.push(`Bán lưới cũ: ${fmt(oldM.ban_luoi_kwh)}, mới: ${fmt(newM.ban_luoi_kwh)}`);
    }
    if (!eqNum(oldM.mua_luoi_kwh, newM.mua_luoi_kwh)) {
      diffs.push(`Mua lưới cũ: ${fmt(oldM.mua_luoi_kwh)}, mới: ${fmt(newM.mua_luoi_kwh)}`);
    }
    if (!eqNum(oldM.giam_sat_ban_luoi_kwh, newM.giam_sat_ban_luoi_kwh)) {
      diffs.push(
        `IoT giám sát cũ: ${fmt(oldM.giam_sat_ban_luoi_kwh)}, mới: ${fmt(newM.giam_sat_ban_luoi_kwh)}`
      );
    }
    return diffs.join('; ') || 'số liệu khác nhau';
  };

  // Kiểm tra xung đột & chồng lấn toàn lô TRƯỚC khi ghi để đảm bảo tính nguyên tử (atomic)
  const actions: Array<
    | { kind: 'insert'; row: (typeof parsedRows)[number] }
    | { kind: 'replace'; row: (typeof parsedRows)[number]; targetId: number; targetChainIndex: number }
  > = [];
  let skippedDuplicates = 0;

  for (const row of parsedRows) {
    const rStart = Date.parse(row.bat_dau);
    const rEnd = Date.parse(row.ket_thuc);

    // 1. Kiểm tra trùng lặp hoặc xung đột bên trong chính tệp CSV
    const sameInBatch = actions.find((a) => Date.parse(a.row.bat_dau) === rStart);
    if (sameInBatch) {
      if (isSameMetrics(sameInBatch.row, row)) {
        skippedDuplicates++;
        continue;
      }
      res.status(400).json({
        error: `Dòng ${row.lineNo} xung đột với dòng ${sameInBatch.row.lineNo} trong cùng tệp CSV: cùng khung giờ (${row.bat_dau}) nhưng khác số liệu (${describeMetricDiffs(sameInBatch.row, row)}).`,
      });
      return;
    }

    const overlapBatch = actions.find(
      (a) => rStart < Date.parse(a.row.ket_thuc) && rEnd > Date.parse(a.row.bat_dau)
    );
    if (overlapBatch) {
      res.status(400).json({
        error: `Dòng ${row.lineNo}: Khung giờ (${row.bat_dau} – ${row.ket_thuc}) bị chồng lấn với dòng ${overlapBatch.row.lineNo} trong cùng tệp CSV.`,
      });
      return;
    }

    // 2. Kiểm tra với bản ghi hiệu lực đã có trong sổ cái
    const existingSlot = store.getEffectiveHourlySlot(site.ma_he, row.bat_dau);
    if (existingSlot) {
      // Nếu bản ghi hiện tại đang bị lỗi bất thường vật lý hoặc thiếu dữ liệu -> cho phép nạp bản thay thế append-only!
      if (
        existingSlot.trang_thai === 'bat_thuong_vat_ly' ||
        existingSlot.trang_thai === 'thieu_du_lieu'
      ) {
        if (
          row.tong_phat_kwh === null ||
          row.ban_luoi_kwh === null ||
          (mucDuLieu === 'gio' && row.giam_sat_ban_luoi_kwh === null)
        ) {
          res.status(400).json({
            error: `Dòng ${row.lineNo}: Không thể thay thế bản ghi #${existingSlot.chain_index} vì số liệu nạp lại vẫn thiếu nguồn (cần đủ Inverter, Công tơ EVN và Bộ giám sát IoT).`,
          });
          return;
        }
        actions.push({
          kind: 'replace',
          row,
          targetId: existingSlot.id,
          targetChainIndex: existingSlot.chain_index,
        });
        continue;
      }

      // Nếu bản ghi đã tồn tại hợp lệ -> giống hệt thì bỏ qua trùng lặp, khác số liệu thì báo đúng trường bị lệch!
      if (isSameMetrics(existingSlot, row)) {
        skippedDuplicates++;
        continue;
      }
      res.status(400).json({
        error: `Dòng ${row.lineNo}: Khung giờ (${row.bat_dau}) đã có trong sổ cái (#${existingSlot.chain_index}) nhưng số liệu khác (${describeMetricDiffs(existingSlot, row)}). Hệ thống không tự ghi đè sổ cái.`,
      });
      return;
    }

    const overlapExisting = store.hasOverlappingHourlySlot(site.ma_he, row.bat_dau, row.ket_thuc);
    if (overlapExisting) {
      res.status(400).json({
        error: `Dòng ${row.lineNo}: Khung giờ (${row.bat_dau} – ${row.ket_thuc}) bị chồng lấn với bản ghi #${overlapExisting.chain_index} (${overlapExisting.bat_dau} – ${overlapExisting.ket_thuc}).`,
      });
      return;
    }

    actions.push({ kind: 'insert', row });
  }

  const added: unknown[] = [];
  let replacedCount = 0;

  try {
    for (const act of actions) {
      if (act.kind === 'replace') {
        const rec = await store.appendReplacementForFaultyRecord(act.targetId, {
          tong_phat_kwh: act.row.tong_phat_kwh!,
          ban_luoi_kwh: act.row.ban_luoi_kwh!,
          mua_luoi_kwh: act.row.mua_luoi_kwh,
          giam_sat_ban_luoi_kwh: act.row.giam_sat_ban_luoi_kwh!,
          nguon_tong_phat: act.row.nguon_tong_phat,
          nguon_ban_luoi: act.row.nguon_ban_luoi,
          replacement_reason: `Nạp lại số liệu đo đúng qua CSV thay cho bản ghi lỗi #${act.targetChainIndex}`,
          evidence_note: 'Tệp CSV đối chiếu nạp lại',
        });
        added.push(rec);
        replacedCount++;
      } else {
        const rec = await store.appendHourlyFromInput({
          ma_he: site.ma_he,
          bat_dau: act.row.bat_dau,
          ket_thuc: act.row.ket_thuc,
          tong_phat_kwh: act.row.tong_phat_kwh,
          ban_luoi_kwh: act.row.ban_luoi_kwh,
          mua_luoi_kwh: act.row.mua_luoi_kwh,
          giam_sat_ban_luoi_kwh: act.row.giam_sat_ban_luoi_kwh,
          nguon_tong_phat: act.row.nguon_tong_phat,
          nguon_ban_luoi: act.row.nguon_ban_luoi,
          muc_du_lieu: mucDuLieu,
        });
        added.push(rec);
      }
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi nạp dữ liệu CSV.' });
    return;
  }

  if (added.length > 0) {
    await store.logAccess(
      actor.role,
      `${actor.full_name} (${actor.email})`,
      'import_csv',
      `Nhập ${added.length - replacedCount} bản ghi mới${replacedCount > 0 ? `, thay thế ${replacedCount} bản ghi lỗi` : ''} (${mucDuLieu})${skippedDuplicates > 0 ? `, bỏ qua ${skippedDuplicates} dòng trùng` : ''}`
    );
  }

  const updatedBill = store.getSnapshot().monthly_bill;

  res.status(added.length > 0 ? 201 : 200).json({
    imported: added.length,
    replaced: replacedCount,
    skipped_duplicates: skippedDuplicates,
    monthly_bill: updatedBill,
    records: added,
    message:
      added.length === 0 && skippedDuplicates > 0
        ? `Bỏ qua ${skippedDuplicates} dòng trùng đã có trong sổ cái.`
        : replacedCount > 0
          ? `Đã nạp ${added.length - replacedCount} dòng mới và thay thế ${replacedCount} bản ghi lỗi. EVN ${updatedBill.ky_chot}: lệch ${updatedBill.sai_lech_pct.toLocaleString('vi-VN')}%.`
          : `Đã nạp ${added.length} dòng mới. EVN ${updatedBill.ky_chot}: lệch ${updatedBill.sai_lech_pct.toLocaleString('vi-VN')}%.`,
  });
});

// Nạp bản ghi thay thế số đo đúng cho giờ bất thường vật lý / thiếu dữ liệu (Append-Only, giữ nguyên bản gốc!)
apiRouter.post('/reconciliation/replace', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;
  const schema = z.object({
    ref_record_id: z.number().int().positive(),
    tong_phat_kwh: z.number().nonnegative(),
    ban_luoi_kwh: z.number().nonnegative(),
    mua_luoi_kwh: z.number().nonnegative().nullable().optional(),
    giam_sat_ban_luoi_kwh: z.number().nonnegative(),
    replacement_reason: z.string().trim().min(5, 'Lý do thay thế cần tối thiểu 5 ký tự.'),
    evidence_note: z.string().trim().min(3, 'Ghi chú bằng chứng cần tối thiểu 3 ký tự.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Số liệu thay thế không hợp lệ.' });
    return;
  }
  try {
    await store.syncFromSupabase();
    const rec = await store.appendReplacementForFaultyRecord(parsed.data.ref_record_id, {
      tong_phat_kwh: parsed.data.tong_phat_kwh,
      ban_luoi_kwh: parsed.data.ban_luoi_kwh,
      mua_luoi_kwh: parsed.data.mua_luoi_kwh ?? null,
      giam_sat_ban_luoi_kwh: parsed.data.giam_sat_ban_luoi_kwh,
      nguon_tong_phat: 'nhap_tay',
      nguon_ban_luoi: 'nhap_tay',
      replacement_reason: parsed.data.replacement_reason,
      evidence_note: parsed.data.evidence_note,
    });
    await store.logAccess(
      actor.role,
      `${actor.full_name} (${actor.email})`,
      'replace_faulty_record',
      `Bản ghi thay thế #${rec.chain_index} cho bản ghi lỗi #${parsed.data.ref_record_id}`
    );
    res.status(201).json({
      record: rec,
      monthly_bill: store.getSnapshot().monthly_bill,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi nạp bản ghi thay thế.' });
  }
});

// Giải trình giờ lệch nguồn: CHỈ Nhà máy được giải trình (Quản trị KHÔNG giải trình thay nhà máy!) & CẤM giải trình bất thường vật lý!
apiRouter.post('/reconciliation/explain', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may']);
  if (!actor) return;
  const schema = z.object({
    ref_record_id: z.number().int().positive(),
    adjustment_reason: z.string().trim().min(5, 'Lý do giải trình cần tối thiểu 5 ký tự.'),
    evidence_note: z.string().trim().min(3, 'Ghi chú bằng chứng cần tối thiểu 3 ký tự.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu giải trình chưa đủ.' });
    return;
  }
  try {
    await store.syncFromSupabase();
    const rec = await store.appendAdjustmentForFlaggedRecord(
      parsed.data.ref_record_id,
      parsed.data.adjustment_reason,
      parsed.data.evidence_note
    );
    await store.logAccess(
      actor.role,
      `${actor.full_name} (${actor.email})`,
      'explain_flag',
      `Bản ghi điều chỉnh #${rec.chain_index} cho bản ghi gốc #${parsed.data.ref_record_id}`
    );
    res.status(201).json(rec);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi giải trình' });
  }
});

apiRouter.post('/reconciliation/monthly-bill', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;
  const schema = z.object({
    evn_ban_luoi_kwh: z
      .number({
        required_error: 'Vui lòng nhập sản lượng bán lưới trên biên bản EVN.',
        invalid_type_error: 'Sản lượng bán lưới EVN phải là số hợp lệ.',
      })
      .nonnegative('Sản lượng bán lưới EVN không được âm.'),
    evn_mua_luoi_kwh: z
      .number({
        required_error: 'Vui lòng nhập sản lượng mua lưới trên biên bản EVN.',
        invalid_type_error: 'Sản lượng mua lưới EVN phải là số hợp lệ.',
      })
      .nonnegative('Sản lượng mua lưới EVN không được âm.'),
    ky_chot: z
      .string({ required_error: 'Vui lòng nhập kỳ chốt chỉ số điện lực (VD: 01/2026).' })
      .trim()
      .min(2, 'Tên kỳ chốt không hợp lệ (tối thiểu 2 ký tự).'),
    so_bien_ban_evn: z
      .string({
        required_error:
          'Vui lòng nhập số hiệu biên bản hoặc tên tệp chốt chỉ số EVN (tối thiểu 4 ký tự).',
      })
      .trim()
      .min(4, 'Vui lòng nhập số hiệu biên bản hoặc tên tệp chốt chỉ số EVN (tối thiểu 4 ký tự).'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Thông số biên bản điện lực không hợp lệ.',
    });
    return;
  }
  if (!extractPeriodYearMonth(parsed.data.ky_chot)) {
    res.status(400).json({
      error:
        'Kỳ chốt không hợp lệ (tháng phải nằm từ 01 đến 12, VD: "01/2026" hoặc "02/2026").',
    });
    return;
  }
  await store.syncFromSupabase();
  const bill = await store.updateMonthlyBill(
    parsed.data.evn_ban_luoi_kwh,
    parsed.data.evn_mua_luoi_kwh,
    parsed.data.ky_chot,
    parsed.data.so_bien_ban_evn
  );
  await store.logAccess(
    actor.role,
    `${actor.full_name} (${actor.email})`,
    'update_monthly_bill',
    `Đối chiếu EVN kỳ ${bill.ky_chot} · Biên bản ${bill.so_bien_ban_evn} (bán ${bill.evn_ban_luoi_kwh} / mua ${bill.evn_mua_luoi_kwh} kWh)`
  );
  res.json(bill);
});

apiRouter.get('/ledger/verify', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  await store.syncFromSupabase();
  const snap = store.getSnapshot();
  const result = verifyHashChain(snap.hourly_records);
  await store.logAccess(
    actor.role,
    `${actor.full_name} (${actor.email})`,
    'verify_chain',
    `Kết quả: ${result.valid ? 'ĐẠT' : `PHÁT HIỆN CAN THIỆP (#${result.broken_indices.join(', #')})`}`
  );
  res.json(result);
});

apiRouter.post('/ledger/simulate-tamper', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
  if (!requireDemoEnabled(res)) return;
  const chainIndex = Number(req.body?.chain_index || 6);
  const delta = Number(req.body?.delta_kwh || 25);
  try {
    await store.syncFromSupabase();
    const mutated = await store.simulateTamperRecord(chainIndex, delta);
    const verification = verifyHashChain(store.getSnapshot().hourly_records);
    res.json({ mutated, verification });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi mô phỏng' });
  }
});

apiRouter.post('/ledger/restore-tamper', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
  if (!requireDemoEnabled(res)) return;
  await store.syncFromSupabase();
  const restored = await store.restoreTamperedSimulation();
  const verification = verifyHashChain(store.getSnapshot().hourly_records);
  res.json({ restored, verification });
});

apiRouter.post('/ledger/anchor', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;
  await store.syncFromSupabase();
  const anchorType = req.body?.anchor_type === 'daily_email' ? 'daily_email' : 'hourly_external';
  const anchor = await store.dispatchExternalAnchor(anchorType);
  res.status(201).json(anchor);
});

apiRouter.post('/tests/anti-tamper-20-10-10', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri', 'don_vi_dang_ky', 'kiem_toan_vien']);
  if (!actor) return;
  await store.syncFromSupabase();
  const result = runAntiTamper201010Test(store.getSnapshot().site);
  await store.logAccess(
    actor.role,
    `${actor.full_name} (${actor.email})`,
    'run_20_10_10',
    `Bài thử 20–10–10: ${result.overall_pass ? 'ĐẠT 100%' : 'CHƯA ĐẠT'}`
  );
  res.json(result);
});

// Hồ sơ I-REC & Scope 2: tách riêng theo từng kỳ báo cáo (period=YYYY-MM) & kiểm tra đủ 4 cổng điều kiện
apiRouter.get('/dossier', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  await store.syncFromSupabase();
  const snap = store.getSnapshot();
  const periodYm = typeof req.query.period === 'string' && /^\d{4}-\d{2}$/.test(req.query.period)
    ? req.query.period
    : null;

  const irecOpts =
    actor.role === 'kiem_toan_vien'
      ? { retiredIrecMwh: 0, periodYm }
      : {
          retiredIrecMwh: Number(req.query.retired_irec_mwh || 0),
          certCode: typeof req.query.irec_cert_code === 'string' ? req.query.irec_cert_code : '',
          proofNote: typeof req.query.irec_proof === 'string' ? req.query.irec_proof : '',
          periodYm,
        };

  const dossier = buildDossierReport(
    snap.site,
    snap.hourly_records,
    snap.hash_anchors,
    snap.monthly_bill,
    irecOpts,
    snap.audit_links,
    snap.monthly_bills_by_period
  );

  if (req.query.log_export === 'true') {
    if (dossier.export_blocked) {
      res.status(409).json({
        error: dossier.block_reason,
        export_blocked: true,
        readiness_gates: dossier.readiness_gates,
      });
      return;
    }
    await store.logAccess(
      actor.role,
      `${actor.full_name} (${actor.email})`,
      'export_dossier',
      `Xuất hồ sơ kỳ ${dossier.selected_period_label} (${req.query.format || 'json'})`
    );
  }
  res.json(dossier);
});

apiRouter.get('/dossier/export-csv', async (req, res) => {
  await store.syncFromSupabase();
  const auditToken = typeof req.query.audit_token === 'string' ? req.query.audit_token : '';
  const periodYm = typeof req.query.period === 'string' && /^\d{4}-\d{2}$/.test(req.query.period)
    ? req.query.period
    : null;
  let actorRole = 'kiem_toan_vien';
  let actorName = 'Cổng kiểm toán chỉ đọc';

  if (auditToken) {
    const link = store.getAuditLink(auditToken);
    if (!link) {
      res.status(401).json({ error: 'Đường dẫn kiểm toán không hợp lệ.' });
      return;
    }
    actorName = `Kiểm toán viên (${link.label})`;
  } else {
    const actor = requireAuth(req, res);
    if (!actor) return;
    actorRole = actor.role;
    actorName = `${actor.full_name} (${actor.email})`;
  }

  const snap = store.getSnapshot();
  const gateEval = evaluateReadinessGates(
    snap.hourly_records,
    snap.monthly_bill,
    periodYm,
    snap.monthly_bills_by_period
  );
  if (!gateEval.all_passed) {
    res.status(409).json({
      error: gateEval.block_reason,
      readiness_gates: gateEval.gates,
    });
    return;
  }

  const effective = gateEval.period_effective;
  const headers = [
    'ma_he',
    'bat_dau',
    'ket_thuc',
    'tong_phat_kwh',
    'ban_luoi_kwh',
    'mua_luoi_kwh',
    'tu_dung_kwh',
    'giam_sat_ban_luoi_kwh',
    'nguon_tong_phat',
    'nguon_ban_luoi',
    'muc_du_lieu',
    'trang_thai',
    'tinh_vao_ho_so',
    'nguon_xac_thuc',
    'lech_nguon_pct',
    'record_type',
    'record_hash',
  ];
  const rows = effective.map((r) => {
    const included = r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh';
    const provenance = isManualReplacementRecord(r) ? 'nhap_tay_thay_the' : 'thiet_bi_tu_dong';
    return [
      r.ma_he,
      r.bat_dau,
      r.ket_thuc,
      r.tong_phat_kwh ?? '',
      r.ban_luoi_kwh ?? '',
      r.mua_luoi_kwh ?? '',
      r.tu_dung_kwh ?? '',
      r.giam_sat_ban_luoi_kwh ?? '',
      r.nguon_tong_phat,
      r.nguon_ban_luoi,
      r.muc_du_lieu,
      r.trang_thai,
      included ? 'CO' : 'KHONG',
      provenance,
      r.lech_nguon_pct ?? '',
      r.record_type,
      r.record_hash,
    ].join(',');
  });
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const periodLabelVn = /^\d{4}-\d{2}$/.test(gateEval.selected_period)
    ? `${gateEval.selected_period.slice(5)}/${gateEval.selected_period.slice(0, 4)}`
    : gateEval.selected_period;
  await store.logAccess(
    actorRole,
    actorName,
    'export_csv',
    `Xuất bảng sản lượng kỳ ${periodLabelVn} (${effective.length} dòng)`
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="RECxchange_${snap.site.ma_he}_${gateEval.selected_period}_ho_so_dien_sach.csv"`
  );
  res.send(csv);
});

apiRouter.post('/audit-links', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'don_vi_dang_ky', 'quan_tri']);
  if (!actor) return;
  const label = String(req.body?.label || 'Đường dẫn chỉ đọc cho kiểm toán viên').trim();
  const days = Number(req.body?.expires_days || 30);
  await store.syncFromSupabase();
  const link = await store.createAuditLink(label, `${actor.full_name} (${actor.email})`, days);
  await store.logAccess(actor.role, `${actor.full_name} (${actor.email})`, 'create_audit_link', link.token);
  res.status(201).json(link);
});

apiRouter.get('/audit/:token', async (req, res) => {
  const snap = await store.syncFromSupabase();
  const now = Date.now();
  const link = snap.audit_links.find((l) => {
    if (l.token !== req.params.token || !l.is_active) return false;
    const exp = Date.parse(l.expires_at);
    return Number.isNaN(exp) || exp > now;
  });
  if (!link) {
    res.status(404).json({ error: 'Đường dẫn kiểm toán không tồn tại hoặc đã hết hạn.' });
    return;
  }
  const dossier = buildDossierReport(
    snap.site,
    snap.hourly_records,
    snap.hash_anchors,
    snap.monthly_bill,
    {},
    snap.audit_links,
    snap.monthly_bills_by_period
  );
  const chainCheck = verifyHashChain(snap.hourly_records);
  await store.logAccess('kiem_toan_vien', `Khách truy cập (${link.label})`, 'audit_link_access', link.token);
  const auditIssues = (snap.issue_reports || []).filter(
    (i) => i.audit_link_token === link.token || (i.reporter_role === 'audit_link' && !i.audit_link_token)
  );
  res.json({
    audit_link: link,
    read_only: true,
    dossier,
    chain_integrity: chainCheck,
    hash_anchors: snap.hash_anchors,
    raw_rejected_count: snap.raw_telemetry_logs.filter((l) => l.verification_status === 'rejected')
      .length,
    audit_issues: auditIssues,
  });
});

// Báo vấn đề dùng chung (Nhà máy, Đơn vị ĐK, Kiểm toán, Quản trị + Cổng kiểm toán chỉ đọc)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const IssueCreateSchema = z.object({
  category: z.enum(['so_lieu', 'thiet_bi', 'ho_so', 'khac'], {
    errorMap: () => ({ message: 'Loại vấn đề không hợp lệ (chọn: so_lieu, thiet_bi, ho_so, khac).' }),
  }),
  severity: z
    .enum(['thap', 'trung_binh', 'cao'], {
      errorMap: () => ({ message: 'Mức độ không hợp lệ (chọn: thap, trung_binh, cao).' }),
    })
    .default('trung_binh'),
  description: z
    .string({ required_error: 'Vui lòng nhập mô tả vấn đề.', invalid_type_error: 'Mô tả vấn đề phải là văn bản.' })
    .trim()
    .min(5, 'Mô tả vấn đề cần tối thiểu 5 ký tự.')
    .max(1500, 'Mô tả vấn đề tối đa 1.500 ký tự.'),
  ref_type: z
    .enum(['hourly_record', 'telemetry', 'dossier', 'general'], {
      errorMap: () => ({ message: 'Loại đối tượng tham chiếu không hợp lệ.' }),
    })
    .optional(),
  ref_label: z.string().trim().max(180, 'Nhãn tham chiếu tối đa 180 ký tự.').nullable().optional(),
  ref_hash: z.string().trim().max(128, 'Mã băm tham chiếu tối đa 128 ký tự.').nullable().optional(),
  reporter_contact_name: z.string().trim().max(120, 'Tên người gửi tối đa 120 ký tự.').optional(),
  reporter_contact_email: z.string().trim().max(160, 'Email liên hệ tối đa 160 ký tự.').optional(),
  // Hỗ trợ bí danh phổ biến khi gọi API trực tiếp trên cổng kiểm toán
  name: z.string().trim().max(120, 'Tên người gửi tối đa 120 ký tự.').optional(),
  reporter_name: z.string().trim().max(120, 'Tên người gửi tối đa 120 ký tự.').optional(),
  email: z.string().trim().max(160, 'Email liên hệ tối đa 160 ký tự.').optional(),
  reporter_email: z.string().trim().max(160, 'Email liên hệ tối đa 160 ký tự.').optional(),
});

apiRouter.get('/issues', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  const siteId = store.getSnapshot().site.ma_he || 'BD-001';
  const allIssues = await store.fetchIssuesFresh();
  const issues = allIssues.filter((i) => canActorAccessIssue(actor, i, siteId));
  res.json({
    issues,
    open_count: issues.filter((i) => i.status !== 'da_xong').length,
  });
});

apiRouter.post('/issues', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  const parsed = IssueCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Nội dung báo cáo chưa hợp lệ.' });
    return;
  }
  const report = await store.createIssueReport(
    {
      reporter_role: actor.role,
      reporter_name: `${actor.full_name} (${actor.email})`,
      reporter_email: actor.email,
      category: parsed.data.category,
      severity: parsed.data.severity,
      description: parsed.data.description,
      ref_type: parsed.data.ref_type,
      ref_label: parsed.data.ref_label,
      ref_hash: parsed.data.ref_hash,
    },
    {
      actor_role: actor.role,
      actor_name: `${actor.full_name} (${actor.email})`,
      action: 'report_issue',
    }
  );
  res.status(201).json(report);
});

apiRouter.patch('/issues/:id', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
  const issueId = Number(req.params.id);
  if (!Number.isInteger(issueId) || issueId <= 0) {
    res.status(400).json({ error: 'Mã báo cáo không hợp lệ.' });
    return;
  }
  const schema = z.object({
    status: z
      .enum(['moi', 'dang_xu_ly', 'da_xong'], {
        errorMap: () => ({ message: 'Trạng thái không hợp lệ (chọn: moi, dang_xu_ly, da_xong).' }),
      })
      .optional(),
    admin_reply: z.string().trim().max(1500, 'Phản hồi tối đa 1.500 ký tự.').optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Tham số cập nhật không hợp lệ.' });
    return;
  }
  try {
    const updated = await store.updateIssueReport(
      issueId,
      parsed.data,
      `${actor.full_name} (${actor.email})`
    );
    res.json(updated);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Không tìm thấy báo cáo.' });
  }
});

// Phản hồi tiếp trong cùng một báo cáo — kiểm tra chặt quyền xem (chống IDOR đọc/chen vào báo cáo người khác!)
apiRouter.post('/issues/:id/reply', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  const issueId = Number(req.params.id);
  if (!Number.isInteger(issueId) || issueId <= 0) {
    res.status(400).json({ error: 'Mã báo cáo không hợp lệ.' });
    return;
  }
  const schema = z.object({
    body: z
      .string({ required_error: 'Vui lòng nhập nội dung phản hồi.', invalid_type_error: 'Nội dung phản hồi phải là văn bản.' })
      .trim()
      .min(2, 'Nội dung phản hồi cần tối thiểu 2 ký tự.')
      .max(1500, 'Nội dung phản hồi tối đa 1.500 ký tự.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Nội dung phản hồi chưa hợp lệ.' });
    return;
  }
  const existing = await store.fetchIssueByIdFresh(issueId);
  const siteId = store.getSnapshot().site.ma_he || 'BD-001';
  if (!existing || !canActorAccessIssue(actor, existing, siteId)) {
    res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
    return;
  }
  try {
    const updated = await store.appendIssueComment(
      issueId,
      { role: actor.role, name: `${actor.full_name} (${actor.email})` },
      parsed.data.body,
      {
        actor_role: actor.role,
        actor_name: `${actor.full_name} (${actor.email})`,
        action: 'reply_issue',
      }
    );
    res.json(updated);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Không tìm thấy báo cáo.' });
  }
});

apiRouter.post('/audit/:token/issues', async (req, res) => {
  const link = await store.getAuditLinkFresh(req.params.token);
  if (!link) {
    res.status(404).json({ error: 'Đường dẫn kiểm toán không tồn tại hoặc đã hết hạn.' });
    return;
  }
  if (!(await checkAuditRateLimit(link.token, res))) return;

  const parsed = IssueCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Nội dung báo cáo chưa hợp lệ.' });
    return;
  }
  const contactName = (
    parsed.data.reporter_contact_name ||
    parsed.data.name ||
    parsed.data.reporter_name ||
    ''
  ).trim();
  const contactEmailRaw = (
    parsed.data.reporter_contact_email ||
    parsed.data.email ||
    parsed.data.reporter_email ||
    ''
  ).trim();
  if (contactEmailRaw && !EMAIL_REGEX.test(contactEmailRaw)) {
    res.status(400).json({ error: 'Email liên hệ không đúng định dạng.' });
    return;
  }
  const contactEmail = contactEmailRaw || null;
  const reporterName = contactName
    ? `${contactName}${contactEmail ? ` (${contactEmail})` : ''} – ${link.label}`
    : contactEmail
      ? `Kiểm toán viên (${contactEmail}) – ${link.label}`
      : `Kiểm toán viên – ${link.label}`;
  const report = await store.createIssueReport(
    {
      reporter_role: 'audit_link',
      reporter_name: reporterName,
      reporter_email: contactEmail,
      audit_link_token: link.token,
      category: parsed.data.category,
      severity: parsed.data.severity,
      description: parsed.data.description,
      ref_type: parsed.data.ref_type,
      ref_label: parsed.data.ref_label,
      ref_hash: parsed.data.ref_hash,
    },
    {
      actor_role: 'kiem_toan_vien',
      actor_name: reporterName,
      action: 'audit_report_issue',
    }
  );
  res.status(201).json(report);
});

// Kiểm toán viên trên đường dẫn chỉ đọc trả lời tiếp trong cùng câu hỏi kiểm toán của đường dẫn đó
apiRouter.post('/audit/:token/issues/:id/reply', async (req, res) => {
  const link = await store.getAuditLinkFresh(req.params.token);
  if (!link) {
    res.status(404).json({ error: 'Đường dẫn kiểm toán không tồn tại hoặc đã hết hạn.' });
    return;
  }
  if (!(await checkAuditRateLimit(link.token, res))) return;

  const issueId = Number(req.params.id);
  if (!Number.isInteger(issueId) || issueId <= 0) {
    res.status(400).json({ error: 'Mã câu hỏi không hợp lệ.' });
    return;
  }
  const existing = await store.fetchIssueByIdFresh(issueId);
  if (!existing || existing.audit_link_token !== link.token) {
    res.status(404).json({ error: 'Không tìm thấy câu hỏi kiểm toán trên đường dẫn này.' });
    return;
  }
  const schema = z.object({
    body: z
      .string({ required_error: 'Vui lòng nhập nội dung phản hồi.', invalid_type_error: 'Nội dung phản hồi phải là văn bản.' })
      .trim()
      .min(2, 'Nội dung phản hồi cần tối thiểu 2 ký tự.')
      .max(1500, 'Nội dung phản hồi tối đa 1.500 ký tự.'),
    author_name: z.string().trim().max(120, 'Tên người gửi tối đa 120 ký tự.').optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Nội dung phản hồi chưa hợp lệ.' });
    return;
  }
  const authorName =
    parsed.data.author_name?.trim() || existing.reporter_name || `Kiểm toán viên – ${link.label}`;
  try {
    const updated = await store.appendIssueComment(
      issueId,
      { role: 'audit_link', name: authorName },
      parsed.data.body,
      {
        actor_role: 'kiem_toan_vien',
        actor_name: authorName,
        action: 'audit_reply_issue',
        audit_token: link.token,
      }
    );
    res.json(updated);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Không tìm thấy câu hỏi.' });
  }
});

// Reset dữ liệu mẫu: CHỈ Quản trị & chỉ bật khi ENABLE_DEMO_RESET !== 'false' (có ghi nhật ký thao tác!)
apiRouter.post('/admin/reset', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
  if (!DEMO_RESET_ENABLED) {
    res.status(403).json({
      error: 'Tính năng đặt lại dữ liệu demo đã bị tắt trong môi trường vận hành chính thức.',
    });
    return;
  }
  const result = await store.resetToSeed();
  if (result.ok) {
    await store.logAccess(
      actor.role,
      `${actor.full_name} (${actor.email})`,
      'reset_demo_data',
      'Đặt lại toàn bộ dữ liệu mẫu về 13 bản ghi chuẩn (15/01/2026)'
    );
  }
  res.status(result.ok ? 200 : 500).json(result);
});

// Tự động bắt lỗi async Promise rejection cho Express 4 trên toàn bộ route của apiRouter
for (const layer of (apiRouter as unknown as { stack: Array<{ route?: { stack: Array<{ handle: (...args: any[]) => unknown }> } }> }).stack) {
  if (!layer.route) continue;
  for (const routeLayer of layer.route.stack) {
    const orig = routeLayer.handle;
    routeLayer.handle = function wrappedAsyncHandler(req: Request, res: Response, next: (err?: unknown) => void) {
      try {
        const ret = orig.call(this, req, res, next);
        if (ret && typeof (ret as Promise<unknown>).catch === 'function') {
          (ret as Promise<unknown>).catch(next);
        }
      } catch (err) {
        next(err);
      }
    };
  }
}
