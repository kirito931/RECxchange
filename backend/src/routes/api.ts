import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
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

function getActor(req: Request): { role: UserRole; name: string } {
  const rawRole = String(req.header('x-recx-role') || 'nha_may');
  const validRoles: UserRole[] = ['nha_may', 'don_vi_dang_ky', 'kiem_toan_vien', 'quan_tri'];
  const role: UserRole = validRoles.includes(rawRole as UserRole)
    ? (rawRole as UserRole)
    : 'nha_may';
  const nameMap: Record<UserRole, string> = {
    nha_may: 'Nhân viên tuân thủ — Nhà máy mẫu A',
    don_vi_dang_ky: 'Chuyên viên — Đơn vị đăng ký I-REC',
    kiem_toan_vien: 'Kiểm toán viên độc lập (Chỉ đọc)',
    quan_tri: 'Nguyễn Quang Tùng (Quản trị hệ thống)',
  };
  return { role, name: nameMap[role] };
}

function requireWriteRole(req: Request, res: Response, allowed: UserRole[]): boolean {
  const actor = getActor(req);
  if (!allowed.includes(actor.role)) {
    res.status(403).json({
      error: `Vai trò "${actor.role}" không có quyền thực hiện thao tác này (chế độ chỉ đọc hoặc giới hạn phân quyền).`,
    });
    return false;
  }
  return true;
}

// 1. Trạng thái hệ thống & kết nối (Supabase / MQTT / Thiết bị)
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

// 2. Dữ liệu tổng hợp cho Dashboard (Tổng quan, Sản lượng theo giờ, Đối chiếu, Chống sửa)
apiRouter.get('/dashboard', (_req, res) => {
  const snap = store.getSnapshot();
  const effective = getEffectiveHourlyRecords(snap.hourly_records);
  const chainCheck = verifyHashChain(snap.hourly_records);

  const totalDayGen = Number(
    effective.reduce((sum, r) => sum + (r.tong_phat_kwh ?? 0), 0).toFixed(1)
  );
  const totalDaySelfUse = Number(
    effective
      .filter((r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh')
      .reduce((sum, r) => sum + (r.tu_dung_kwh ?? 0), 0)
      .toFixed(1)
  );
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

// 3. Kênh Realtime SSE (Đẩy ngay gói tin ESP32 / Demo "Bật đèn" lên React Dashboard)
apiRouter.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);

  const unsubscribe = store.subscribe((evt) => {
    res.write(`data: ${JSON.stringify(evt)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});

// 4. Kênh HTTP POST nhận gói tin từ ESP32-S3 hoặc Simulator (IT-02, IT-03)
apiRouter.post('/telemetry', (req, res) => {
  try {
    const outcome = processIncomingTelemetry(req.body, 'http_post');
    res.status(outcome.accepted ? 201 : 422).json(outcome);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi dữ liệu' });
  }
});

// 5. Lấy thông tin thiết bị demo (chỉ dùng cho script simulator cục bộ để ký bằng đúng Private Key đã đăng ký)
apiRouter.get('/simulator/device-credentials', (_req, res) => {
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

// 6. Điều khiển Chế độ Demo "Bật đèn thì điện tự dùng tăng" (IT-06) ngay trên Web UI
apiRouter.post('/demo/config', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'quan_tri'])) return;
  const schema = z.object({
    enabled: z.boolean().optional(),
    mock_inverter_w: z.number().min(50).max(500000).optional(),
    bulb_load_w: z.number().min(0).max(10000).optional(),
    reverse_export_dpdt: z.boolean().optional(),
    interval_sec: z.number().min(2).max(60).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Tham số Demo Mode không hợp lệ' });
    return;
  }
  const updated = store.updateDemoMode(parsed.data);
  res.json(updated);
});

apiRouter.post('/demo/simulate-tick', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'quan_tri'])) return;
  const { scenario = 'normal' } = (req.body || {}) as {
    scenario?: 'normal' | 'bulb_on_100w' | 'bulb_on_200w' | 'over_export_flag' | 'forged_sig';
  };
  const dev = store.getDevice('GW01');
  if (!dev || !dev.private_key_pem_demo) {
    res.status(404).json({ error: 'Thiếu khóa thiết bị demo GW01' });
    return;
  }

  const demo = store.getSnapshot().demo_mode;
  if (!demo.enabled) {
    store.updateDemoMode({ enabled: true });
  }

  const invW = store.getSnapshot().demo_mode.mock_inverter_w;
  let powerW = demo.bulb_load_w;
  if (scenario === 'bulb_on_100w') {
    powerW = 100;
    store.updateDemoMode({ bulb_load_w: 100, reverse_export_dpdt: false });
  } else if (scenario === 'bulb_on_200w') {
    powerW = 200;
    store.updateDemoMode({ bulb_load_w: 200, reverse_export_dpdt: false });
  } else if (scenario === 'over_export_flag') {
    // Bơm số phát ngược lưới lớn hơn Inverter (VD -650W so với Inverter 500W)
    powerW = -(invW + 150);
    store.updateDemoMode({ reverse_export_dpdt: true });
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
  const outcome = processIncomingTelemetry({ ...fields, sig }, 'simulator');
  res.json(outcome);
});

// 7. Cập nhật ngưỡng lệch IoT vs Công tơ (mặc định 5%)
apiRouter.patch('/site/threshold', (req, res) => {
  if (!requireWriteRole(req, res, ['quan_tri'])) return;
  const val = Number(req.body?.nguong_lech_pct);
  if (!Number.isFinite(val) || val < 0.5 || val > 25) {
    res.status(400).json({ error: 'Ngưỡng lệch phải nằm trong khoảng 0,5% – 25%' });
    return;
  }
  const site = store.updateSiteThreshold(val);
  const actor = getActor(req);
  store.logAccess(actor.role, actor.name, 'update_threshold', `Ngưỡng lệch -> ${val}%`);
  res.json(site);
});

// 8. Nhập dữ liệu đối chiếu theo giờ hoặc import CSV số liệu EVN (Điểm C)
apiRouter.post('/reconciliation/import-csv', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'quan_tri'])) return;
  const csvText = String(req.body?.csv || '').trim();
  const mucDuLieu = req.body?.muc_du_lieu === 'thang' ? 'thang' : 'gio';
  if (!csvText) {
    res.status(400).json({ error: 'Nội dung CSV trống' });
    return;
  }
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    res.status(400).json({ error: 'CSV cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu' });
    return;
  }

  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  const added: unknown[] = [];
  const site = store.getSnapshot().site;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const parseOptNum = (colIdx: number) => {
      if (colIdx < 0 || cols[colIdx] === '' || cols[colIdx] === undefined) return null;
      const n = Number(cols[colIdx]);
      return Number.isFinite(n) ? n : null;
    };
    const batDau = cols[idx('bat_dau')] || cols[0];
    const ketThuc = cols[idx('ket_thuc')] || cols[1] || batDau;
    const rec = store.appendHourlyFromInput({
      ma_he: site.ma_he,
      bat_dau: batDau,
      ket_thuc: ketThuc,
      tong_phat_kwh: parseOptNum(idx('tong_phat_kwh')),
      ban_luoi_kwh: parseOptNum(idx('ban_luoi_kwh')),
      mua_luoi_kwh: parseOptNum(idx('mua_luoi_kwh')),
      giam_sat_ban_luoi_kwh: parseOptNum(idx('giam_sat_ban_luoi_kwh')),
      nguon_tong_phat: cols[idx('nguon_tong_phat')] || 'inverter_api',
      nguon_ban_luoi:
        cols[idx('nguon_ban_luoi')] || (mucDuLieu === 'thang' ? 'bien_ban_thang' : 'cong_to'),
      muc_du_lieu: mucDuLieu,
    });
    added.push(rec);
  }

  const actor = getActor(req);
  store.logAccess(actor.role, actor.name, 'import_csv', `Nhập ${added.length} bản ghi (${mucDuLieu})`);
  res.status(201).json({ imported: added.length, records: added });
});

// 9. Giải trình giờ bị gắn cờ -> Tạo bản ghi điều chỉnh nối tiếp (Append-Only, giữ nguyên bản gốc)
apiRouter.post('/reconciliation/explain', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'quan_tri'])) return;
  const schema = z.object({
    ref_record_id: z.number().int().positive(),
    adjustment_reason: z.string().min(5),
    evidence_note: z.string().min(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Cần nhập đầy đủ lý do giải trình (≥5 ký tự) và ghi chú bằng chứng' });
    return;
  }
  try {
    const rec = store.appendAdjustmentForFlaggedRecord(
      parsed.data.ref_record_id,
      parsed.data.adjustment_reason,
      parsed.data.evidence_note
    );
    const actor = getActor(req);
    store.logAccess(actor.role, actor.name, 'explain_flag', `Bản ghi điều chỉnh #${rec.chain_index} cho id=${parsed.data.ref_record_id}`);
    res.status(201).json(rec);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Lỗi giải trình' });
  }
});

// 10. Bước 4: Đối chiếu với biên bản chốt chỉ số điện lực cuối tháng
apiRouter.post('/reconciliation/monthly-bill', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'quan_tri'])) return;
  const schema = z.object({
    evn_ban_luoi_kwh: z.number().nonnegative(),
    evn_mua_luoi_kwh: z.number().nonnegative(),
    ky_chot: z.string().min(2),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông số biên bản điện lực không hợp lệ' });
    return;
  }
  const bill = store.updateMonthlyBill(
    parsed.data.evn_ban_luoi_kwh,
    parsed.data.evn_mua_luoi_kwh,
    parsed.data.ky_chot
  );
  res.json(bill);
});

// 11. Kiểm tra chuỗi SHA-256 + Mô phỏng sửa lén + Khôi phục + Chạy bài thử 20-10-10
apiRouter.get('/ledger/verify', (req, res) => {
  const snap = store.getSnapshot();
  const result = verifyHashChain(snap.hourly_records);
  const actor = getActor(req);
  store.logAccess(actor.role, actor.name, 'verify_chain', `Kết quả: ${result.valid ? 'ĐẠT' : 'PHÁT HIỆN SỬA LÉN'}`);
  res.json(result);
});

apiRouter.post('/ledger/simulate-tamper', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'quan_tri'])) return;
  const chainIndex = Number(req.body?.chain_index || 6);
  const delta = Number(req.body?.delta_kwh || 25);
  try {
    const mutated = store.simulateTamperRecord(chainIndex, delta);
    const verification = verifyHashChain(store.getSnapshot().hourly_records);
    res.json({ mutated, verification });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi mô phỏng' });
  }
});

apiRouter.post('/ledger/restore-tamper', (_req, res) => {
  const restored = store.restoreTamperedSimulation();
  const verification = verifyHashChain(store.getSnapshot().hourly_records);
  res.json({ restored, verification });
});

apiRouter.post('/ledger/anchor', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'quan_tri'])) return;
  const anchorType = req.body?.anchor_type === 'daily_email' ? 'daily_email' : 'hourly_external';
  const anchor = store.dispatchExternalAnchor(anchorType);
  res.status(201).json(anchor);
});

apiRouter.post('/tests/anti-tamper-20-10-10', (req, res) => {
  const result = runAntiTamper201010Test(store.getSnapshot().site);
  const actor = getActor(req);
  store.logAccess(actor.role, actor.name, 'run_20_10_10', `PASS=${result.overall_pass}`);
  res.json(result);
});

// 12. Hồ sơ I-REC & Báo cáo Scope 2 + Xuất CSV
apiRouter.get('/dossier', (req, res) => {
  const snap = store.getSnapshot();
  const dossier = buildDossierReport(
    snap.site,
    snap.hourly_records,
    snap.hash_anchors,
    snap.monthly_bill
  );
  const actor = getActor(req);
  if (req.query.log_export === 'true') {
    store.logAccess(actor.role, actor.name, 'export_dossier', `Xuất hồ sơ (${req.query.format || 'json'})`);
  }
  res.json(dossier);
});

apiRouter.get('/dossier/export-csv', (req, res) => {
  const snap = store.getSnapshot();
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
  const actor = getActor(req);
  store.logAccess(actor.role, actor.name, 'export_csv', `Xuất bảng sản lượng theo giờ (${effective.length} dòng)`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="RECxchange_${snap.site.ma_he}_ho_so_dien_sach.csv"`);
  res.send(csv);
});

// 13. Đường dẫn chỉ đọc (Read-Only Audit Link) cho Kiểm toán viên & Nhãn hàng
apiRouter.post('/audit-links', (req, res) => {
  if (!requireWriteRole(req, res, ['nha_may', 'don_vi_dang_ky', 'quan_tri'])) return;
  const label = String(req.body?.label || 'Đường dẫn chỉ đọc cho kiểm toán viên').trim();
  const days = Number(req.body?.expires_days || 30);
  const actor = getActor(req);
  const link = store.createAuditLink(label, actor.name, days);
  store.logAccess(actor.role, actor.name, 'create_audit_link', link.token);
  res.status(201).json(link);
});

apiRouter.get('/audit/:token', (req, res) => {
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
  store.logAccess('kiem_toan_vien', `Khách truy cập (${link.label})`, 'audit_link_access', link.token);
  res.json({
    audit_link: link,
    read_only: true,
    dossier,
    chain_integrity: chainCheck,
    hash_anchors: snap.hash_anchors,
    raw_rejected_count: snap.raw_telemetry_logs.filter((l) => l.verification_status === 'rejected').length,
  });
});

// 14. Reset dữ liệu demo về trạng thái mẫu chuẩn ban đầu
apiRouter.post('/admin/reset', (req, res) => {
  if (!requireWriteRole(req, res, ['quan_tri', 'nha_may'])) return;
  store.resetToSeed();
  res.json({ ok: true });
});
