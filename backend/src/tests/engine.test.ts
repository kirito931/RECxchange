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

  // Chuẩn JS Canonical
  const signed = signTelemetry(payload, privateKeyPem);
  assert.equal(verifyTelemetrySignature(payload, signed.sig, publicKeyPem).valid, true);

  // Sửa 0.01 kWh -> phải từ chối
  assert.equal(
    verifyTelemetrySignature({ ...payload, exp_kwh: 12.31 }, signed.sig, publicKeyPem).valid,
    false
  );

  // Giả lập firmware C dùng snprintf("%.2f") -> phải verify PASS qua fallback
  const fixedStr = canonicalizeTelemetryFixed2(payload);
  const cStyleSig = crypto.sign('sha256', Buffer.from(fixedStr, 'utf8'), { key: privateKeyPem }).toString('base64');
  assert.equal(verifyTelemetrySignature(payload, cStyleSig, publicKeyPem).valid, true);
});

test('Bộ máy đối chiếu 4 bước: đủ dữ liệu, vật lý, lệch nguồn > 5%', () => {
  const seed = createSeedSnapshot();
  const site = seed.site;

  // 1. Giờ hợp lệ khớp 3 nguồn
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

  // 2. Slide 25 Bản ghi 2: lệch 14.9% -> co_lech_nguon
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

  // 3. Bán lưới > Tổng phát -> bat_thuong_vat_ly
  const overExport = reconcileHourlyRecord(
    {
      ma_he: 'BD-001',
      bat_dau: '2026-12-15T13:00:00+07:00',
      ket_thuc: '2026-12-15T14:00:00+07:00',
      tong_phat_kwh: 100,
      ban_luoi_kwh: 125,
      mua_luoi_kwh: 50,
      giam_sat_ban_luoi_kwh: 124,
      nguon_tong_phat: 'inverter_api',
      nguon_ban_luoi: 'cong_to',
    },
    site
  );
  assert.equal(overExport.trang_thai, 'bat_thuong_vat_ly');
  assert.equal(overExport.tu_dung_kwh, null);

  // 4. Thiếu số liệu -> thieu_du_lieu, không tự điền ước tính
  const missing = reconcileHourlyRecord(
    {
      ma_he: 'BD-001',
      bat_dau: '2026-12-15T14:00:00+07:00',
      ket_thuc: '2026-12-15T15:00:00+07:00',
      tong_phat_kwh: null,
      ban_luoi_kwh: 20,
      mua_luoi_kwh: 80,
      giam_sat_ban_luoi_kwh: 20.1,
      nguon_tong_phat: 'thieu',
      nguon_ban_luoi: 'cong_to',
    },
    site
  );
  assert.equal(missing.trang_thai, 'thieu_du_lieu');
  assert.equal(missing.tu_dung_kwh, null);
});

test('Bài thử chống sửa 20-10-10 đạt 100% tiêu chí TRL 4', () => {
  const seed = createSeedSnapshot();
  const res = runAntiTamper201010Test(seed.site);
  assert.equal(res.overall_pass, true);
  assert.equal(res.tamper_20.passed, 20);
  assert.equal(res.forged_replay_10.passed, 10);
  assert.equal(res.physical_anomaly_10.passed, 10);
});

test('Dữ liệu mẫu chuẩn ảnh minh họa & Báo cáo Scope 2 đúng hệ số 0,681 tCO2/MWh', () => {
  const seed = createSeedSnapshot();
  const chainCheck = verifyHashChain(seed.hourly_records);
  assert.equal(chainCheck.valid, true);
  assert.equal(chainCheck.total_checked, 13);

  const dossier = buildDossierReport(
    seed.site,
    seed.hourly_records,
    seed.hash_anchors,
    seed.monthly_bill
  );
  assert.equal(dossier.summary.tong_phat_kwh, 2315);
  assert.equal(dossier.summary.so_gio_hop_le, 11);
  assert.equal(dossier.summary.so_gio_bi_gan_co, 2);
  assert.equal(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 0.681);

  // Kiểm tra tuyệt đối không chứa từ khóa lệch định vị
  const serialized = JSON.stringify(dossier).toLowerCase();
  assert.equal(serialized.includes('cbam'), false);
  assert.equal(serialized.includes('blockchain'), false);
  assert.equal(serialized.includes('đúc chứng chỉ'), false);
});
