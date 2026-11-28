import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { issueSessionToken, verifySessionToken } from '../crypto/authToken.js';
import {
  canonicalizeTelemetryFixed2,
  computeHourlyRecordHash,
  generateDeviceKeyPair,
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
import { createSeedSnapshot } from '../storage/seed.js';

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
  assert.equal(isWholeOneHourSlot('2027-01-16T09:00:00+07:00', '2027-01-16T10:00:00+07:00'), true);
  assert.equal(isWholeOneHourSlot('2027-01-16T09:30:00+07:00', '2027-01-16T10:30:00+07:00'), false);
  assert.equal(isWholeOneHourSlot('2027-01-16T09:00:00+07:00', '2027-01-16T11:00:00+07:00'), false);

  const seed = createSeedSnapshot();
  const anomaly = reconcileHourlyRecord(
    {
      ma_he: seed.site.ma_he,
      bat_dau: '2027-01-16T12:00:00+07:00',
      ket_thuc: '2027-01-16T13:00:00+07:00',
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
      bat_dau: '2027-01-16T10:00:00+07:00',
      ket_thuc: '2027-01-16T11:00:00+07:00',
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
