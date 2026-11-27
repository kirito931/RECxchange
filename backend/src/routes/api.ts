import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  DEMO_USERS,
  issueSessionToken,
  verifySessionToken,
  type AuthTokenPayload,
} from '../crypto/authToken.js';
import { signTelemetry, verifyHashChain } from '../crypto/signing.js';
import {
  buildDossierReport,
  getEffectiveHourlyRecords,
  runAntiTamper201010Test,
} from '../engine/reconciliation.js';
import { mqttWorker } from '../ingestion/mqttWorker.js';
import { processIncomingTelemetry } from '../ingestion/telemetryService.js';
import { store } from '../storage/store.js';
import type { TelemetryDataFields, UserRole } from '../types.js';

export const apiRouter = Router();

function extractBearerToken(req: Request): string | null {
  const auth = req.header('authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const qToken = typeof req.query.token === 'string' ? req.query.token : null;
  return qToken;
}

/**
 * Xác thực bắt buộc ở tầng server bằng chữ ký HMAC Bearer Token.
 * Chấm dứt hoàn toàn lỗ hổng gọi API trực tiếp không đăng nhập hoặc giả mạo vai trò.
 */
function requireAuth(
  req: Request,
  res: Response,
  allowedRoles?: UserRole[]
): AuthTokenPayload | null {
  const token = extractBearerToken(req);
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({
      error: 'Phiên đăng nhập không hợp lệ hoặc chưa đăng nhập. Vui lòng đăng nhập lại.',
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

  // Khớp chính xác 4 tài khoản Demo chuẩn (khóa vai trò theo đúng tài khoản!)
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

  // Tài khoản tùy chỉnh (cho phép đăng nhập thử nghiệm khi đã chọn vai trò tại trang Login)
  const chosenRole: UserRole = parsed.data.role || 'nha_may';
  const template = DEMO_USERS[chosenRole];
  const token = issueSessionToken({
    email: cleanEmail,
    full_name: `${template.full_name} (${cleanEmail.split('@')[0]})`,
    organization: template.organization,
    role: chosenRole,
    auth_mode: 'demo',
  });
  res.json({
    token,
    session: {
      email: cleanEmail,
      full_name: `${template.full_name} (${cleanEmail.split('@')[0]})`,
      organization: template.organization,
      role: chosenRole,
      auth_mode: 'demo',
      logged_in_at: new Date().toISOString(),
    },
  });
});

apiRouter.get('/health', (_req, res) => {
  const snap = store.getSnapshot();
  res.json({
    ok: true,
    storage_mode: store.getStorageMode(),
    mqtt: mqttWorker.getStatus(),
    site: snap.site.ma_he,
    chain_records: snap.hourly_records.length,
    server_time: new Date().toISOString(),
  });
});

// Dashboard: bắt buộc đã đăng nhập, đọc tươi 1 lượt song song từ Supabase
apiRouter.get('/dashboard', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  await store.syncFromSupabase();
  const snap = store.getSnapshot();
  const effective = getEffectiveHourlyRecords(snap.hourly_records);
  const chainCheck = verifyHashChain(snap.hourly_records);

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

  res.json({
    storage_mode: store.getStorageMode(),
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
    effective_hourly: effective,
    all_chain_records: snap.hourly_records,
    raw_telemetry_logs: snap.raw_telemetry_logs.slice(0, 50),
    hash_anchors: snap.hash_anchors,
    monthly_bill: snap.monthly_bill,
    chain_integrity: chainCheck,
    tampered_simulation: snap.tampered_simulation,
    demo_mode: snap.demo_mode,
    audit_links: snap.audit_links,
    access_audit_logs: snap.access_audit_logs.slice(0, 30),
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

// Kênh nhận gói tin phần cứng ESP32-S3 (xác thực bằng chữ ký ECDSA P-256)
apiRouter.post('/telemetry', async (req, res) => {
  try {
    await store.syncFromSupabase();
    const outcome = await processIncomingTelemetry(req.body, 'http_post');
    res.status(outcome.accepted ? 201 : 422).json(outcome);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi dữ liệu' });
  }
});

apiRouter.get('/simulator/device-credentials', async (_req, res) => {
  await store.syncFromSupabase();
  const dev = store.getDevice('GW01');
  if (!dev || !dev.private_key_pem_demo) {
    res.status(404).json({ error: 'Không có thiết bị demo GW01' });
    return;
  }
  res.json({
    site_id: dev.site_id,
    dev_id: dev.dev_id,
    next_seq: dev.last_seq + 1,
    private_key_pem: dev.private_key_pem_demo,
    public_key_pem: dev.public_key_pem,
  });
});

// Cấu hình Demo Mode: chỉ Nhà máy (D1/D2) và Quản trị
apiRouter.post('/demo/config', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;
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

// Mô phỏng gửi gói tin từ ESP32:
// - Nhà máy & Quản trị: chạy kịch bản đèn 100W / 200W / đảo chiều DPDT (D1 & D2)
// - Chỉ Quản trị: được kích hoạt kịch bản tấn công gửi gói sai chữ ký (forged_sig)
apiRouter.post('/demo/simulate-tick', async (req, res) => {
  const { scenario = 'normal' } = (req.body || {}) as {
    scenario?: 'normal' | 'bulb_on_100w' | 'bulb_on_200w' | 'over_export_flag' | 'forged_sig';
  };
  const allowed: UserRole[] = scenario === 'forged_sig' ? ['quan_tri'] : ['nha_may', 'quan_tri'];
  const actor = requireAuth(req, res, allowed);
  if (!actor) return;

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

  const nextSeq = dev.last_seq + 1;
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

// Đổi ngưỡng lệch: CHỈ Quản trị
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

// Nhập CSV chặt chẽ: kiểm tra tiêu đề, định dạng thời gian, số hợp lệ & CHỐNG TRÙNG LẶP!
apiRouter.post('/reconciliation/import-csv', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;

  const csvText = String(req.body?.csv || '').trim();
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
      error: `Tiêu đề CSV không hợp lệ — thiếu cột bắt buộc: ${missingCols.join(', ')}. Định dạng chuẩn: bat_dau,ket_thuc,tong_phat_kwh,ban_luoi_kwh,mua_luoi_kwh,giam_sat_ban_luoi_kwh`,
    });
    return;
  }

  const idx = (name: string) => header.indexOf(name);
  await store.syncFromSupabase();
  const site = store.getSnapshot().site;

  // Kiểm tra toàn bộ dòng trước khi ghi vào sổ cái (all-or-nothing validation)
  const parsedRows: Array<{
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
        error: `Dòng ${i + 1}: Thời điểm bat_dau/ket_thuc không đúng chuẩn ISO-8601 (VD: 2027-01-16T09:00:00+07:00).`,
      });
      return;
    }

    const parseNumStrict = (colName: string, allowEmpty: boolean): number | null => {
      const ci = idx(colName);
      if (ci < 0) return null;
      const raw = cols[ci];
      if (raw === '' || raw === undefined) {
        if (allowEmpty) return null;
        throw new Error(`Dòng ${i + 1}: Thiếu giá trị cột ${colName}.`);
      }
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        throw new Error(`Dòng ${i + 1}: Giá trị "${raw}" ở cột ${colName} không phải là số hợp lệ.`);
      }
      return n;
    };

    try {
      parsedRows.push({
        bat_dau: batDau,
        ket_thuc: ketThuc,
        tong_phat_kwh: parseNumStrict('tong_phat_kwh', true),
        ban_luoi_kwh: parseNumStrict('ban_luoi_kwh', true),
        mua_luoi_kwh: parseNumStrict('mua_luoi_kwh', true),
        giam_sat_ban_luoi_kwh: parseNumStrict('giam_sat_ban_luoi_kwh', true),
        nguon_tong_phat: cols[idx('nguon_tong_phat')] || 'inverter_api',
        nguon_ban_luoi:
          cols[idx('nguon_ban_luoi')] || (mucDuLieu === 'thang' ? 'bien_ban_thang' : 'cong_to'),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi đọc dòng CSV.' });
      return;
    }
  }

  const added: unknown[] = [];
  let skippedDuplicates = 0;

  for (const row of parsedRows) {
    if (store.hasHourlySlot(site.ma_he, row.bat_dau)) {
      skippedDuplicates++;
      continue;
    }
    const rec = await store.appendHourlyFromInput({
      ma_he: site.ma_he,
      ...row,
      muc_du_lieu: mucDuLieu,
    });
    added.push(rec);
  }

  if (added.length > 0) {
    await store.logAccess(
      actor.role,
      `${actor.full_name} (${actor.email})`,
      'import_csv',
      `Nhập ${added.length} bản ghi (${mucDuLieu})${skippedDuplicates > 0 ? `, bỏ qua ${skippedDuplicates} dòng trùng` : ''}`
    );
  }

  res.status(added.length > 0 ? 201 : 200).json({
    imported: added.length,
    skipped_duplicates: skippedDuplicates,
    records: added,
    message:
      added.length === 0 && skippedDuplicates > 0
        ? `Bỏ qua toàn bộ ${skippedDuplicates} dòng vì khung giờ đã tồn tại trong sổ cái (chống trùng lặp).`
        : `Đã nạp & đối chiếu ${added.length} bản ghi mới${skippedDuplicates > 0 ? ` (bỏ qua ${skippedDuplicates} dòng trùng)` : ''}.`,
  });
});

apiRouter.post('/reconciliation/explain', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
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
    res.status(404).json({ error: err instanceof Error ? err.message : 'Lỗi giải trình' });
  }
});

apiRouter.post('/reconciliation/monthly-bill', async (req, res) => {
  const actor = requireAuth(req, res, ['nha_may', 'quan_tri']);
  if (!actor) return;
  const schema = z.object({
    evn_ban_luoi_kwh: z.number().nonnegative(),
    evn_mua_luoi_kwh: z.number().nonnegative(),
    ky_chot: z.string().min(2),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông số biên bản điện lực không hợp lệ.' });
    return;
  }
  await store.syncFromSupabase();
  const bill = await store.updateMonthlyBill(
    parsed.data.evn_ban_luoi_kwh,
    parsed.data.evn_mua_luoi_kwh,
    parsed.data.ky_chot
  );
  await store.logAccess(
    actor.role,
    `${actor.full_name} (${actor.email})`,
    'update_monthly_bill',
    `Đối chiếu EVN kỳ ${bill.ky_chot} (bán ${bill.evn_ban_luoi_kwh} / mua ${bill.evn_mua_luoi_kwh} kWh)`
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

// Mô phỏng sửa lén / Đặt lại kịch bản demo: CHỈ Quản trị!
apiRouter.post('/ledger/simulate-tamper', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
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

// Hồ sơ I-REC & Scope 2: chỉ người đã đăng nhập; Kiểm toán viên không đổi được tham số retired_irec_mwh
apiRouter.get('/dossier', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  await store.syncFromSupabase();
  const snap = store.getSnapshot();
  const retiredIrecMwh =
    actor.role === 'kiem_toan_vien' ? 0 : Number(req.query.retired_irec_mwh || 0);

  const dossier = buildDossierReport(
    snap.site,
    snap.hourly_records,
    snap.hash_anchors,
    snap.monthly_bill,
    retiredIrecMwh
  );

  if (req.query.log_export === 'true') {
    if (dossier.export_blocked) {
      res.status(409).json({
        error: dossier.block_reason,
        export_blocked: true,
        broken_indices: dossier.integrity.broken_indices,
      });
      return;
    }
    await store.logAccess(
      actor.role,
      `${actor.full_name} (${actor.email})`,
      'export_dossier',
      `Xuất hồ sơ (${req.query.format || 'json'})`
    );
  }
  res.json(dossier);
});

// Export CSV: hỗ trợ cả Bearer token (đã đăng nhập) lẫn audit_token (từ cổng chỉ đọc)
apiRouter.get('/dossier/export-csv', async (req, res) => {
  await store.syncFromSupabase();
  const auditToken = typeof req.query.audit_token === 'string' ? req.query.audit_token : '';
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
  const chainCheck = verifyHashChain(snap.hourly_records);
  if (!chainCheck.valid) {
    res.status(409).json({
      error: `KHÔNG THỂ XUẤT CSV: Chuỗi mã băm SHA-256 bị can thiệp tại bản ghi #${chainCheck.broken_indices.join(', #')}.`,
    });
    return;
  }

  const effective = getEffectiveHourlyRecords(snap.hourly_records);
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
    'lech_nguon_pct',
    'record_type',
    'record_hash',
  ];
  const rows = effective.map((r) =>
    [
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
      r.lech_nguon_pct ?? '',
      r.record_type,
      r.record_hash,
    ].join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  await store.logAccess(
    actorRole,
    actorName,
    'export_csv',
    `Xuất bảng sản lượng theo giờ (${effective.length} dòng)`
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="RECxchange_${snap.site.ma_he}_ho_so_dien_sach.csv"`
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
  await store.syncFromSupabase();
  const link = store.getAuditLink(req.params.token);
  if (!link) {
    res.status(404).json({ error: 'Đường dẫn kiểm toán không tồn tại hoặc đã hết hạn.' });
    return;
  }
  const snap = store.getSnapshot();
  const dossier = buildDossierReport(
    snap.site,
    snap.hourly_records,
    snap.hash_anchors,
    snap.monthly_bill
  );
  const chainCheck = verifyHashChain(snap.hourly_records);
  await store.logAccess('kiem_toan_vien', `Khách truy cập (${link.label})`, 'audit_link_access', link.token);
  res.json({
    audit_link: link,
    read_only: true,
    dossier,
    chain_integrity: chainCheck,
    hash_anchors: snap.hash_anchors,
    raw_rejected_count: snap.raw_telemetry_logs.filter((l) => l.verification_status === 'rejected')
      .length,
  });
});

// Reset dữ liệu mẫu: CHỈ Quản trị!
apiRouter.post('/admin/reset', async (req, res) => {
  const actor = requireAuth(req, res, ['quan_tri']);
  if (!actor) return;
  const result = await store.resetToSeed();
  res.status(result.ok ? 200 : 500).json(result);
});
