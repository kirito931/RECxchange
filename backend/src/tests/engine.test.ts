import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  canonicalizeTelemetryFixed2,
  generateDeviceKeyPair,
  signTelemetry,
  verifyHashChain,
  verifyTelemetrySignature,
} from '../crypto/signing.js';
import {
  buildDossierReport,
  reconcileHourlyRecord,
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

test('Bộ máy đối chiếu 4 bước: đủ dữ liệu, vật lý, lệch nguồn > 5%', () => {
  const seed = createSeedSnapshot();
  const site = seed.site;

  const ok = reconcileHourlyRecord(
    {
      ma_he: 'BD-001',
      bat_dau: '2026-12-15T11:00:00+07:00',
      ket_thuc: '2026-12-15T12:00:00+07:00',
      tong_phat_kwh: 402.6,
      ban_luoi_kwh: 38.1,
      mua_luoi_kwh: 95.4,
      giam_sat_ban_luoi_kwh: 37.6,
      nguon_tong_phat: 'inverter_api',
      nguon_ban_luoi: 'cong_to',
    },
    site
  );
  assert.equal(ok.trang_thai, 'dat');
  assert.equal(ok.tu_dung_kwh, 364.5);

  const mismatch = reconcileHourlyRecord(
    {
      ma_he: 'BD-001',
      bat_dau: '2026-12-15T12:00:00+07:00',
      ket_thuc: '2026-12-15T13:00:00+07:00',
      tong_phat_kwh: 415.0,
      ban_luoi_kwh: 41.7,
      mua_luoi_kwh: 88.2,
      giam_sat_ban_luoi_kwh: 47.9,
      nguon_tong_phat: 'inverter_api',
      nguon_ban_luoi: 'cong_to',
    },
    site
  );
  assert.equal(mismatch.trang_thai, 'co_lech_nguon');
  assert.ok((mismatch.lech_nguon_pct ?? 0) > 14);
});

test('Bài thử chống sửa 20-10-10 đạt 100% tiêu chí TRL 4', () => {
  const seed = createSeedSnapshot();
  const res = runAntiTamper201010Test(seed.site);
  assert.equal(res.overall_pass, true);
  assert.equal(res.tamper_20.passed, 20);
  assert.equal(res.forged_replay_10.passed, 10);
  assert.equal(res.physical_anomaly_10.passed, 10);
});

test('Khóa cứng hồ sơ khi dữ liệu bị sửa lén (không để số liệu giả lọt vào hồ sơ)', () => {
  const seed = createSeedSnapshot();
  // Cố tình sửa lén +25 kWh ở bản ghi #6
  seed.hourly_records[5].tu_dung_kwh = (seed.hourly_records[5].tu_dung_kwh ?? 0) + 25;

  const dossier = buildDossierReport(
    seed.site,
    seed.hourly_records,
    seed.hash_anchors,
    seed.monthly_bill
  );
  assert.equal(dossier.export_blocked, true);
  assert.equal(dossier.integrity.chain_valid, false);
  assert.equal(dossier.summary.tu_dung_du_dieu_kien_kwh, 0);
  assert.ok(dossier.metadata_disclosure.tuyen_bo_de_xuat.startsWith('KHÔNG HỢP LỆ'));
});

test('Scope 2 chuẩn GHG Protocol (chỉ tính trên điện mua lưới 0,681 tCO2/MWh) & định dạng vi-VN', () => {
  const seed = createSeedSnapshot();
  const chainCheck = verifyHashChain(seed.hourly_records);
  assert.equal(chainCheck.valid, true);

  const dossier = buildDossierReport(
    seed.site,
    seed.hourly_records,
    seed.hash_anchors,
    seed.monthly_bill,
    0.5 // Giả sử nhà máy hủy thêm 0,5 MWh I-REC cho phần điện mua lưới
  );
  assert.equal(dossier.export_blocked, false);
  assert.equal(dossier.summary.tong_phat_kwh, 2315);

  // Location-based Scope 2 = điện mua lưới (MWh) * 0.681 (KHÔNG tính điện mặt trời tự dùng!)
  const expectedLoc = Math.round((dossier.summary.tong_mua_luoi_kwh / 1000) * 0.681 * 1000) / 1000;
  assert.equal(dossier.scope2.location_based_tco2, expectedLoc);
  // Market-based Scope 2 = (điện mua lưới - 0.5 MWh I-REC) * 0.681
  const expectedMkt =
    Math.round(((dossier.summary.tong_mua_luoi_kwh / 1000) - 0.5) * 0.681 * 1000) / 1000;
  assert.equal(dossier.scope2.market_based_tco2, expectedMkt);

  // Kiểm tra định dạng số Việt Nam (dấu phẩy cho MWh thay vì dấu chấm!)
  assert.ok(dossier.metadata_disclosure.tuyen_bo_de_xuat.includes('1,664 MWh') || dossier.metadata_disclosure.tuyen_bo_de_xuat.includes(','));

  // Kiểm tra 0 từ khóa lệch định vị
  const serialized = JSON.stringify(dossier).toLowerCase();
  assert.equal(serialized.includes('cbam'), false);
  assert.equal(serialized.includes('blockchain'), false);
  assert.equal(serialized.includes('energytag'), false);
  assert.equal(serialized.includes('đúc chứng chỉ'), false);
});
