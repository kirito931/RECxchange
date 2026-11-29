import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import { DEMO_USERS, issueSessionToken, verifySessionToken } from '../crypto/authToken.js';
import {
  canonicalizeTelemetryFixed2,
  computeHourlyRecordHash,
  generateDeviceKeyPair,
  normalizeIsoUtc7,
  signTelemetry,
  verifyHashChain,
  verifyTelemetrySignature,
} from '../crypto/signing.js';
import {
  buildDossierReport,
  isWholeOneHourSlot,
  reconcileHourlyRecord,
  reconcileMonthlyBill,
  runAntiTamper201010Test,
} from '../engine/reconciliation.js';
import { apiRouter } from '../routes/api.js';
import { createSeedSnapshot } from '../storage/seed.js';
import { store } from '../storage/store.js';

test('Chuẩn hóa timestamptz UTC (+00:00 / Z) & numeric của Postgres không làm lệch chuỗi SHA-256', () => {
  assert.equal(normalizeIsoUtc7('2026-01-14T23:00:00+00:00'), '2026-01-15T06:00:00+07:00');
  assert.equal(normalizeIsoUtc7('2026-01-14T23:00:00.000Z'), '2026-01-15T06:00:00+07:00');
  assert.equal(normalizeIsoUtc7('2026-01-15T06:00:00+07:00'), '2026-01-15T06:00:00+07:00');

  const seed = createSeedSnapshot();
  // Giả lập toàn bộ 13 bản ghi được Postgres trả về ở dạng timestamptz UTC (+00:00) và numeric chuỗi ("22.000")
  const pgRoundTrip = seed.hourly_records.map((r) => ({
    ...r,
    bat_dau: new Date(r.bat_dau).toISOString().replace('.000Z', '+00:00'),
    ket_thuc: new Date(r.ket_thuc).toISOString().replace('.000Z', '+00:00'),
    tong_phat_kwh: (r.tong_phat_kwh !== null ? r.tong_phat_kwh.toFixed(3) : null) as unknown as number | null,
    ban_luoi_kwh: (r.ban_luoi_kwh !== null ? r.ban_luoi_kwh.toFixed(3) : null) as unknown as number | null,
    mua_luoi_kwh: (r.mua_luoi_kwh !== null ? r.mua_luoi_kwh.toFixed(3) : null) as unknown as number | null,
    tu_dung_kwh: (r.tu_dung_kwh !== null ? r.tu_dung_kwh.toFixed(3) : null) as unknown as number | null,
    giam_sat_ban_luoi_kwh: (r.giam_sat_ban_luoi_kwh !== null ? r.giam_sat_ban_luoi_kwh.toFixed(3) : null) as unknown as number | null,
    lech_nguon_pct: (r.lech_nguon_pct !== null ? r.lech_nguon_pct.toFixed(2) : null) as unknown as number | null,
  }));

  const check = verifyHashChain(pgRoundTrip);
  assert.equal(check.valid, true);
  assert.equal(check.total_checked, 13);
  assert.equal(check.broken_indices.length, 0);
});

test('ECDSA P-256: Ký & xác minh đúng chuẩn Canonical JSON và dự phòng ESP32 %.2f', () => {
  const { publicKeyPem, privateKeyPem } = generateDeviceKeyPair();
  const payload = {
    site_id: 'BD-001',
    dev_id: 'GW01',
    seq: 1024,
    ts: '2026-11-27T08:05:00Z',
    imp_kwh: 123.4,
    exp_kwh: 12.3,
    power_w: 205.4,
    backfill: false,
  };

  const signed = signTelemetry(payload, privateKeyPem);
  assert.equal(verifyTelemetrySignature(payload, signed.sig, publicKeyPem).valid, true);
  assert.equal(
    verifyTelemetrySignature({ ...payload, exp_kwh: 12.31 }, signed.sig, publicKeyPem).valid,
    false
  );

  const fixedStr = canonicalizeTelemetryFixed2(payload);
  const cStyleSig = crypto
    .sign('sha256', Buffer.from(fixedStr, 'utf8'), { key: privateKeyPem })
    .toString('base64');
  assert.equal(verifyTelemetrySignature(payload, cStyleSig, publicKeyPem).valid, true);
});

test('Chống giả mạo Token nâng quyền (sửa role trong Bearer Token phải bị từ chối)', () => {
  const token = issueSessionToken({
    email: 'audit@demo-verify.vn',
    full_name: 'Kiểm toán viên',
    organization: 'Demo Verify',
    role: 'kiem_toan_vien',
    auth_mode: 'demo',
  });
  const verified = verifySessionToken(token);
  assert.equal(verified?.role, 'kiem_toan_vien');

  // Kẻ tấn công giải mã phần payload, đổi role thành 'quan_tri' rồi ghép lại chữ ký cũ
  const [bodyB64, sigB64] = token.split('.');
  const decoded = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8'));
  decoded.role = 'quan_tri';
  const forgedBody = Buffer.from(JSON.stringify(decoded), 'utf8').toString('base64url');
  const forgedToken = `${forgedBody}.${sigB64}`;

  assert.equal(verifySessionToken(forgedToken), null);
});

test('Chặn giờ lẻ 09:30-10:30, kiểm tra mốc tròn 1 giờ & bất thường vật lý không tính tự dùng', () => {
  assert.equal(isWholeOneHourSlot('2026-01-16T09:00:00+07:00', '2026-01-16T10:00:00+07:00'), true);
  assert.equal(isWholeOneHourSlot('2026-01-16T09:30:00+07:00', '2026-01-16T10:30:00+07:00'), false);
  assert.equal(isWholeOneHourSlot('2026-01-16T09:00:00+07:00', '2026-01-16T11:00:00+07:00'), false);

  const seed = createSeedSnapshot();
  const anomaly = reconcileHourlyRecord(
    {
      ma_he: seed.site.ma_he,
      bat_dau: '2026-01-16T12:00:00+07:00',
      ket_thuc: '2026-01-16T13:00:00+07:00',
      tong_phat_kwh: 900,
      ban_luoi_kwh: 50,
      mua_luoi_kwh: 20,
      giam_sat_ban_luoi_kwh: 50,
      nguon_tong_phat: 'inverter_api',
      nguon_ban_luoi: 'cong_to',
    },
    seed.site
  );
  assert.equal(anomaly.trang_thai, 'bat_thuong_vat_ly');
  assert.equal(anomaly.tu_dung_kwh, null);
  assert.equal(anomaly.lech_nguon_pct, null);

  // Thiếu nguồn IoT ở dữ liệu theo giờ -> PHẢI đánh dấu thieu_du_lieu & tu_dung_kwh = null
  const missingIot = reconcileHourlyRecord(
    {
      ma_he: seed.site.ma_he,
      bat_dau: '2026-01-16T10:00:00+07:00',
      ket_thuc: '2026-01-16T11:00:00+07:00',
      tong_phat_kwh: 100,
      ban_luoi_kwh: 25,
      mua_luoi_kwh: 50,
      giam_sat_ban_luoi_kwh: null,
      nguon_tong_phat: 'inverter_api',
      nguon_ban_luoi: 'cong_to',
      muc_du_lieu: 'gio',
    },
    seed.site
  );
  assert.equal(missingIot.trang_thai, 'thieu_du_lieu');
  assert.equal(missingIot.tu_dung_kwh, null);
});

test('Cổng kiểm tra 4 điều kiện: trượt Bước 4 EVN (>2%) hoặc sửa lén chuỗi đều khóa xuất hồ sơ', () => {
  const seed = createSeedSnapshot();

  // Trường hợp 1: Biên bản EVN sai lệch > 2% -> phải khóa xuất hồ sơ!
  const badBill = reconcileMonthlyBill(
    seed.hourly_records,
    100.0,
    1495.0,
    '01/2026',
    'BB-EVN-BD-2026-0115'
  );
  assert.equal(badBill.dat_nguong_2pct, false);
  const dossierBadBill = buildDossierReport(
    seed.site,
    seed.hourly_records,
    seed.hash_anchors,
    badBill
  );
  assert.equal(dossierBadBill.export_blocked, true);
  assert.equal(dossierBadBill.readiness_gates.find((g) => g.id === 'evn_bill_2pct')?.passed, false);

  // Trường hợp 1b: Thiếu số hiệu biên bản EVN -> cũng khóa xuất hồ sơ!
  const noDocBill = reconcileMonthlyBill(seed.hourly_records, 222.5, 1495.0, '01/2026', '');
  assert.equal(noDocBill.dat_nguong_2pct, false);

  // Trường hợp 2: Sửa lén +25 kWh ở bản ghi #6 -> khóa hồ sơ & eligible = 0
  seed.hourly_records[5].tu_dung_kwh = (seed.hourly_records[5].tu_dung_kwh ?? 0) + 25;
  const dossierTampered = buildDossierReport(
    seed.site,
    seed.hourly_records,
    seed.hash_anchors,
    seed.monthly_bill
  );
  assert.equal(dossierTampered.export_blocked, true);
  assert.equal(dossierTampered.summary.tu_dung_du_dieu_kien_kwh, 0);
});

test('Bài thử chống sửa 20-10-10 đạt 100% tiêu chí TRL 4', () => {
  const seed = createSeedSnapshot();
  const res = runAntiTamper201010Test(seed.site);
  assert.equal(res.overall_pass, true);
  assert.equal(res.tamper_20.passed, 20);
  assert.equal(res.forged_replay_10.passed, 10);
  assert.equal(res.physical_anomaly_10.passed, 10);
});

test('Scope 2 chuẩn GHG Protocol, phân biệt giả định I-REC & giới hạn theo điện mua lưới', () => {
  const seed = createSeedSnapshot();
  assert.equal(verifyHashChain(seed.hourly_records).valid, true);

  // Nhập 5 MWh I-REC không kèm chứng từ -> tự giới hạn theo điện mua lưới & đánh dấu giả định tính thử
  const dossier = buildDossierReport(
    seed.site,
    seed.hourly_records,
    seed.hash_anchors,
    seed.monthly_bill,
    { retiredIrecMwh: 5 }
  );
  assert.equal(dossier.export_blocked, false);
  assert.equal(dossier.scope2.irec_bi_gioi_han_theo_dien_luoi, true);
  assert.equal(dossier.scope2.irec_la_gia_dinh_tinh_thu, true);
  assert.equal(dossier.scope2.irec_da_huy_mwh, dossier.scope2.dien_mua_luoi_mwh);
  assert.equal(dossier.scope2.market_based_tco2, 0);
  // Số chính thức cho tuyên bố & PDF KHÔNG được dùng giả định 0 tCO2 chưa có chứng từ
  assert.equal(dossier.scope2.official_market_based_tco2, dossier.scope2.location_based_tco2);
  assert.equal(
    dossier.metadata_disclosure.tuyen_bo_de_xuat.includes('chính thức: 0 tCO₂'),
    false
  );

  // Bước 4 & Hồ sơ tách theo kỳ: thêm bản ghi tháng 02/2026 nối đúng chuỗi SHA-256 — không làm lệch biên bản 01/2026 và KHÔNG lọt vào hồ sơ 01/2026!
  const lastJan = seed.hourly_records[seed.hourly_records.length - 1];
  const febCore = reconcileHourlyRecord(
    {
      ma_he: seed.site.ma_he,
      bat_dau: '2026-02-01T09:00:00+07:00',
      ket_thuc: '2026-02-01T10:00:00+07:00',
      tong_phat_kwh: 240,
      ban_luoi_kwh: 20,
      mua_luoi_kwh: 80,
      giam_sat_ban_luoi_kwh: 20.1,
      nguon_tong_phat: 'inverter_api',
      nguon_ban_luoi: 'cong_to',
    },
    seed.site
  );
  const febRecord = {
    ...febCore,
    id: 14,
    chain_index: lastJan.chain_index + 1,
    prev_hash: lastJan.record_hash,
    record_hash: computeHourlyRecordHash(febCore, lastJan.record_hash),
    created_at: new Date().toISOString(),
  };
  const janBill = reconcileMonthlyBill(
    [...seed.hourly_records, febRecord],
    222.5,
    1495.0,
    '01/2026 (Dữ liệu ngày mẫu)',
    'BB-EVN-BD-2026-0115'
  );
  assert.equal(janBill.dat_nguong_2pct, true);
  assert.equal(janBill.he_thong_ban_luoi_kwh, 220.8);

  const janDossier = buildDossierReport(
    seed.site,
    [...seed.hourly_records, febRecord],
    seed.hash_anchors,
    janBill,
    { periodYm: '2026-01' }
  );
  assert.equal(janDossier.hourly_records.length, 13);
  assert.equal(janDossier.export_blocked, false);

  // Kỳ 02/2026 chưa có biên bản EVN -> phải báo khóa xuất!
  const febDossier = buildDossierReport(
    seed.site,
    [...seed.hourly_records, febRecord],
    seed.hash_anchors,
    janBill,
    { periodYm: '2026-02' }
  );
  assert.equal(febDossier.export_blocked, true);
  assert.equal(febDossier.has_evn_bill_for_period, false);

  const serialized = JSON.stringify(dossier).toLowerCase();
  assert.equal(serialized.includes('cbam'), false);
  assert.equal(serialized.includes('blockchain'), false);
  assert.equal(serialized.includes('energytag'), false);
  assert.equal(serialized.includes('đúc chứng chỉ'), false);
});

test('Cổng #4 lọc theo kỳ: bất thường vật lý ở 02/2026 khóa 02/2026 nhưng không khóa ngược 01/2026 đã sạch', () => {
  const seed = createSeedSnapshot();
  const lastJan = seed.hourly_records[seed.hourly_records.length - 1];
  const febAnomalyCore = reconcileHourlyRecord(
    {
      ma_he: seed.site.ma_he,
      bat_dau: '2026-02-02T12:00:00+07:00',
      ket_thuc: '2026-02-02T13:00:00+07:00',
      tong_phat_kwh: 900,
      ban_luoi_kwh: 50,
      mua_luoi_kwh: 20,
      giam_sat_ban_luoi_kwh: 50,
      nguon_tong_phat: 'inverter_api',
      nguon_ban_luoi: 'cong_to',
    },
    seed.site
  );
  const febAnomalyRec = {
    ...febAnomalyCore,
    id: 14,
    chain_index: lastJan.chain_index + 1,
    prev_hash: lastJan.record_hash,
    record_hash: computeHourlyRecordHash(febAnomalyCore, lastJan.record_hash),
    created_at: new Date().toISOString(),
  };
  const combined = [...seed.hourly_records, febAnomalyRec];

  const janDossier = buildDossierReport(
    seed.site,
    combined,
    seed.hash_anchors,
    seed.monthly_bill,
    { periodYm: '2026-01' }
  );
  assert.equal(janDossier.export_blocked, false);
  const janGate4 = janDossier.readiness_gates.find((g) => g.id === 'no_physical_anomaly');
  assert.equal(janGate4?.passed, true);
  assert.equal(janGate4?.detail.includes('ở kỳ khác'), true);

  const febDossier = buildDossierReport(
    seed.site,
    combined,
    seed.hash_anchors,
    seed.monthly_bill,
    { periodYm: '2026-02' }
  );
  assert.equal(febDossier.export_blocked, true);
  assert.equal(febDossier.readiness_gates.find((g) => g.id === 'no_physical_anomaly')?.passed, false);
});

test('Bảo mật API v3.1: chặn email lạ leo quyền quan_tri, khóa device-credentials, xử lý UTF-8 BOM CSV & hạn link kiểm toán', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', apiRouter);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    // 1. Email lạ gửi role: "quan_tri" phải bị từ chối 401
    const badLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'attacker@evil.vn', password: 'anypassword', role: 'quan_tri' }),
    });
    assert.equal(badLogin.status, 401);

    // 2. GET /simulator/device-credentials không token -> 401; token nha_may -> 403
    const unauthCreds = await fetch(`${baseUrl}/simulator/device-credentials`);
    assert.equal(unauthCreds.status, 401);

    const factoryToken = issueSessionToken({
      email: DEMO_USERS.nha_may.email,
      full_name: DEMO_USERS.nha_may.full_name,
      organization: DEMO_USERS.nha_may.organization,
      role: 'nha_may',
      auth_mode: 'demo',
    });
    const factoryCreds = await fetch(`${baseUrl}/simulator/device-credentials`, {
      headers: { Authorization: `Bearer ${factoryToken}` },
    });
    assert.equal(factoryCreds.status, 403);

    // 3. CSV có UTF-8 BOM (\uFEFF) ở đầu vẫn nhận diện đúng tiêu đề (báo lỗi giờ lẻ thay vì thiếu cột)
    const bomCsv =
      '\uFEFFbat_dau,ket_thuc,tong_phat_kwh,ban_luoi_kwh,mua_luoi_kwh,giam_sat_ban_luoi_kwh\n' +
      '2026-02-01T09:30:00+07:00,2026-02-01T10:30:00+07:00,120,10,40,10';
    const bomRes = await fetch(`${baseUrl}/reconciliation/import-csv`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${factoryToken}`,
      },
      body: JSON.stringify({ csv: bomCsv, muc_du_lieu: 'gio' }),
    });
    assert.equal(bomRes.status, 400);
    const bomJson = (await bomRes.json()) as { error: string };
    assert.equal(bomJson.error.includes('Không chấp nhận giờ lẻ'), true);

    // 4. Link kiểm toán hết hạn phải bị store.getAuditLink() từ chối
    const snap = store.getSnapshot();
    const expiredToken = 'audit-expired-unit-test';
    snap.audit_links.push({
      token: expiredToken,
      ma_he: snap.site.ma_he,
      label: 'Link đã hết hạn',
      created_by: 'test',
      expires_at: '2020-01-01T00:00:00.000Z',
      is_active: true,
      created_at: '2020-01-01T00:00:00.000Z',
    });
    assert.equal(store.getAuditLink(expiredToken), undefined);
    snap.audit_links.pop();

    // 5. Issue reporting RBAC: POST /issues không token -> 401; PATCH /issues/1 với nha_may -> 403; audit link sai -> 404
    const unauthIssue = await fetch(`${baseUrl}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'so_lieu', severity: 'cao', description: 'Test unauth issue' }),
    });
    assert.equal(unauthIssue.status, 401);

    const factoryPatchIssue = await fetch(`${baseUrl}/issues/1`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${factoryToken}`,
      },
      body: JSON.stringify({ status: 'da_xong' }),
    });
    assert.equal(factoryPatchIssue.status, 403);

    const badAuditIssue = await fetch(`${baseUrl}/audit/nonexistent-token-xyz/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'ho_so', severity: 'trung_binh', description: 'Bad link test' }),
    });
    assert.equal(badAuditIssue.status, 404);

    // 6. POST /issues/1/reply không token -> 401; POST /audit/:badToken/issues/1/reply -> 404
    const unauthReply = await fetch(`${baseUrl}/issues/1/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: 'Unauthenticated reply test' }),
    });
    assert.equal(unauthReply.status, 401);

    const badAuditReply = await fetch(`${baseUrl}/audit/nonexistent-token-xyz/issues/1/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: 'Bad audit link reply test' }),
    });
    assert.equal(badAuditReply.status, 404);

    // 7. Chống IDOR trên /issues/:id/reply + thông báo Zod tiếng Việt + kiểm tra email & rate limit cổng kiểm toán
    const prevIssues = [...(snap.issue_reports || [])];
    const prevLogs = [...(snap.access_audit_logs || [])];
    const prevLinks = [...(snap.audit_links || [])];
    const registrantToken = issueSessionToken({
      email: DEMO_USERS.don_vi_dang_ky.email,
      full_name: DEMO_USERS.don_vi_dang_ky.full_name,
      organization: DEMO_USERS.don_vi_dang_ky.organization,
      role: 'don_vi_dang_ky',
      auth_mode: 'demo',
    });
    const adminToken = issueSessionToken({
      email: DEMO_USERS.quan_tri.email,
      full_name: DEMO_USERS.quan_tri.full_name,
      organization: DEMO_USERS.quan_tri.organization,
      role: 'quan_tri',
      auth_mode: 'demo',
    });
    const nowIso = new Date().toISOString();
    const baseIssue = {
      created_at: nowIso,
      updated_at: nowIso,
      reporter_email: DEMO_USERS.nha_may.email,
      reporter_name: 'Nhà máy mẫu A',
      reporter_role: 'nha_may' as const,
      site_id: 'BD-001',
      ref_type: 'general' as const,
      ref_label: null,
      ref_hash: null,
      admin_reply: null,
      resolved_by: null,
      audit_link_token: null,
      comments: [],
    };
    snap.issue_reports = [
      ...prevIssues,
      { ...baseIssue, id: 9901, category: 'so_lieu', severity: 'trung_binh', description: 'Private factory issue', status: 'moi' },
      { ...baseIssue, id: 9902, category: 'thiet_bi', severity: 'cao', description: 'High severity issue test', status: 'moi' },
      { ...baseIssue, id: 9903, category: 'ho_so', severity: 'cao', description: 'Resolved high issue test', status: 'da_xong' },
      {
        ...baseIssue,
        id: 9904,
        reporter_email: DEMO_USERS.don_vi_dang_ky.email,
        reporter_name: 'Đơn vị ĐK',
        reporter_role: 'don_vi_dang_ky',
        category: 'ho_so',
        severity: 'trung_binh',
        description: 'Private registrant issue',
        status: 'moi',
      },
    ];
    const tempAuditToken = 'audit-unit-test-v37';
    snap.audit_links.push({
      token: tempAuditToken,
      ma_he: snap.site.ma_he,
      label: 'Unit Test Link',
      created_by: 'test',
      expires_at: '2099-01-01T00:00:00.000Z',
      is_active: true,
      created_at: nowIso,
    });
    try {
      // 7a. Xếp ưu tiên mức Cao lên trên Trung bình, chưa xong lên trên Đã xong
      const sortedIssues = store.getIssueReports();
      const highIdx = sortedIssues.findIndex((i) => i.id === 9902);
      const medIdx = sortedIssues.findIndex((i) => i.id === 9901);
      const doneIdx = sortedIssues.findIndex((i) => i.id === 9903);
      assert.equal(highIdx >= 0 && medIdx >= 0 && highIdx < medIdx, true);
      assert.equal(medIdx < doneIdx, true);

      // 7b. IDOR: Đơn vị ĐK KHÔNG được trả lời hoặc đọc báo cáo riêng của Nhà máy (#9901)
      const regReplyFactory = await fetch(`${baseUrl}/issues/9901/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${registrantToken}`,
        },
        body: JSON.stringify({ body: 'Attempt IDOR reply' }),
      });
      assert.equal(regReplyFactory.status, 404);
      const regReplyText = await regReplyFactory.text();
      assert.equal(regReplyText.includes('Private factory issue'), false);

      // 7c. IDOR: Nhà máy KHÔNG được trả lời hoặc đọc báo cáo riêng của Đơn vị ĐK (#9904)
      const facReplyReg = await fetch(`${baseUrl}/issues/9904/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${factoryToken}`,
        },
        body: JSON.stringify({ body: 'Attempt IDOR reply' }),
      });
      assert.equal(facReplyReg.status, 404);
      const facReplyText = await facReplyReg.text();
      assert.equal(facReplyText.includes('Private registrant issue'), false);

      // 7d. Quản trị vẫn trả lời hợp lệ vào #9901
      const adminReplyOk = await fetch(`${baseUrl}/issues/9901/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ body: 'Admin verified reading.' }),
      });
      assert.equal(adminReplyOk.status, 200);

      // 7e. Thông báo lỗi Zod hoàn toàn bằng tiếng Việt (không lộ "Invalid enum value" hay "String must contain")
      const badEnumRes = await fetch(`${baseUrl}/issues`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${factoryToken}`,
        },
        body: JSON.stringify({ category: 'wrong_cat', severity: 'cao', description: 'Valid desc 123' }),
      });
      assert.equal(badEnumRes.status, 400);
      const badEnumJson = (await badEnumRes.json()) as { error: string };
      assert.equal(badEnumJson.error.includes('Invalid enum'), false);

      const longDescRes = await fetch(`${baseUrl}/issues`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${factoryToken}`,
        },
        body: JSON.stringify({ category: 'so_lieu', severity: 'cao', description: 'a'.repeat(1600) }),
      });
      assert.equal(longDescRes.status, 400);
      const longDescJson = (await longDescRes.json()) as { error: string };
      assert.equal(longDescJson.error.includes('String must contain'), false);

      // 7f. Cổng kiểm toán: chặn email sai định dạng (400), nhận bí danh name/email (201), và rate-limit ở lượt thứ 6 (429)
      const badEmailRes = await fetch(`${baseUrl}/audit/${tempAuditToken}/issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'ho_so',
          severity: 'trung_binh',
          description: 'Checking email format',
          email: 'not-an-email',
        }),
      });
      assert.equal(badEmailRes.status, 400);

      const aliasOk = await fetch(`${baseUrl}/audit/${tempAuditToken}/issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'ho_so',
          severity: 'trung_binh',
          description: 'Audit check with aliases',
          name: 'Minh Audit',
          email: 'minh@audit.vn',
        }),
      });
      assert.equal(aliasOk.status, 201);
      const aliasJson = (await aliasOk.json()) as { reporter_name: string };
      assert.equal(aliasJson.reporter_name.includes('Minh Audit'), true);
      assert.equal(aliasJson.reporter_name.includes('minh@audit.vn'), true);

      // Gửi thêm 4 lần hợp lệ (tổng 5 trong 30s) -> lần thứ 6 phải bị chặn 429
      const burstStatuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        const r = await fetch(`${baseUrl}/audit/${tempAuditToken}/issues`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: 'ho_so',
            severity: 'thap',
            description: `Burst spam test #${i + 2}`,
          }),
        });
        burstStatuses.push(r.status);
      }
      assert.equal(burstStatuses[burstStatuses.length - 1], 429);
    } finally {
      snap.issue_reports = prevIssues;
      snap.access_audit_logs = prevLogs;
      snap.audit_links = prevLinks;
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
