#!/usr/bin/env node
/**
 * RECxchange — Script giả lập Bộ giám sát IoT ESP32-S3 + Chint DDSU666 RS485
 * Ký số thật bằng ECDSA P-256 (secp256r1) + SHA-256 theo Hợp đồng IT-01..IT-06.
 *
 * Cách dùng:
 *   node scripts/esp32-simulator.mjs --mode normal
 *   node scripts/esp32-simulator.mjs --mode demo-bulb
 *   node scripts/esp32-simulator.mjs --mode backfill
 *   node scripts/esp32-simulator.mjs --mode attack
 */
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const modeIdx = args.indexOf('--mode');
const mode = modeIdx >= 0 ? args[modeIdx + 1] : 'normal';
const apiIdx = args.indexOf('--api');
const API_BASE = apiIdx >= 0 ? args[apiIdx + 1] : 'http://localhost:4000/api/v1';

function canonicalize(data) {
  return JSON.stringify({
    backfill: Boolean(data.backfill),
    dev_id: String(data.dev_id),
    exp_kwh: Number(data.exp_kwh),
    imp_kwh: Number(data.imp_kwh),
    power_w: Number(data.power_w),
    seq: Number(data.seq),
    site_id: String(data.site_id),
    ts: String(data.ts),
  });
}

function sign(data, privateKeyPem) {
  const canonical = canonicalize(data);
  const sig = crypto.sign('sha256', Buffer.from(canonical, 'utf8'), { key: privateKeyPem });
  return sig.toString('base64');
}

async function fetchCreds() {
  const res = await fetch(`${API_BASE}/simulator/device-credentials`);
  if (!res.ok) throw new Error(`Không lấy được khóa thiết bị từ ${API_BASE} (${res.status}). Hãy chạy npm run dev trước!`);
  return res.json();
}

async function sendPacket(packet) {
  const res = await fetch(`${API_BASE}/telemetry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(packet),
  });
  const body = await res.json();
  return { status: res.status, body };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log(`\n[ESP32-S3 Simulator] Chế độ: ${mode.toUpperCase()} | Endpoint: ${API_BASE}`);
  const creds = await fetchCreds();
  let seq = creds.next_seq;
  console.log(`[ESP32-S3 Simulator] Thiết bị: ${creds.dev_id} | Hệ: ${creds.site_id} | seq bắt đầu: ${seq}`);

  if (mode === 'normal') {
    const data = {
      site_id: creds.site_id,
      dev_id: creds.dev_id,
      seq,
      ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      imp_kwh: 15260.45,
      exp_kwh: 1192.3,
      power_w: 245.5,
      backfill: false,
    };
    const sig = sign(data, creds.private_key_pem);
    const out = await sendPacket({ ...data, sig });
    console.log('-> Kết quả:', out.status, out.body.accepted ? 'HỢP LỆ (CHỮ KÝ PASS)' : out.body.log?.reject_reason);
    return;
  }

  if (mode === 'backfill') {
    console.log('[ESP32-S3 Simulator] Giả lập xả bù 5 bản ghi từ bộ nhớ Flash LittleFS (backfill=true)...');
    for (let i = 0; i < 5; i++) {
      const pastTs = new Date(Date.now() - (25 - i * 5) * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
      const data = {
        site_id: creds.site_id,
        dev_id: creds.dev_id,
        seq: seq + i,
        ts: pastTs,
        imp_kwh: Number((15260 + i * 0.42).toFixed(2)),
        exp_kwh: Number((1192 + i * 0.18).toFixed(2)),
        power_w: 210 + i * 12,
        backfill: true,
      };
      const sig = sign(data, creds.private_key_pem);
      const out = await sendPacket({ ...data, sig });
      console.log(`  [${i + 1}/5] seq=${data.seq} ts=${pastTs} -> ${out.body.accepted ? 'ĐÃ NHẬN BÙ' : out.body.log?.reject_reason}`);
      await sleep(700); // 1-2 gói/giây đúng IT-04
    }
    return;
  }

  if (mode === 'attack') {
    console.log('[ESP32-S3 Simulator] Giả lập 3 kịch bản tấn công (Chữ ký giả, Sửa payload, Replay seq)...');
    // 1. Chữ ký giả
    const p1 = {
      site_id: creds.site_id,
      dev_id: creds.dev_id,
      seq,
      ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      imp_kwh: 15270.0,
      exp_kwh: 1195.0,
      power_w: 300.0,
      backfill: false,
    };
    const r1 = await sendPacket({ ...p1, sig: 'FORGED_SIGNATURE_ATTACK_BASE64==' });
    console.log('  [1/3 Chữ ký giả] ->', r1.status, r1.body.log?.reject_reason);

    // 2. Ký đúng rồi sửa số exp_kwh trên đường truyền
    const validSig = sign(p1, creds.private_key_pem);
    const r2 = await sendPacket({ ...p1, exp_kwh: 0.01, sig: validSig });
    console.log('  [2/3 Sửa gói tin] ->', r2.status, r2.body.log?.reject_reason);

    // 3. Replay seq cũ
    const replayData = { ...p1, seq: Math.max(1, seq - 2) };
    const replaySig = sign(replayData, creds.private_key_pem);
    const r3 = await sendPacket({ ...replayData, sig: replaySig });
    console.log('  [3/3 Phát lại seq cũ] ->', r3.status, r3.body.log?.reject_reason);
    return;
  }

  if (mode === 'demo-bulb') {
    // Đăng nhập lấy Bearer token Quản trị để bật Demo Mode
    const loginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@recxchange.vn', password: 'recxchange2026' }),
    });
    const loginData = await loginRes.json();
    await fetch(`${API_BASE}/demo/config`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({ enabled: true, mock_inverter_w: 500, interval_sec: 5 }),
    });

    const steps = [
      { label: 'Tắt đèn (tải nền 50W)', power_w: 50 },
      { label: 'Bật đèn 100W (tải 150W -> Tự dùng tăng!)', power_w: 150 },
      { label: 'Bật đèn 200W (tải 250W -> Tự dùng tăng mạnh!)', power_w: 250 },
      { label: 'Bật full tải 380W -> Tự dùng 380W', power_w: 380 },
      { label: 'Gạt công tắc DPDT / Bơm phát lưới 650W > Inverter 500W -> GẮN CỜ ĐỎ!', power_w: -650 },
    ];

    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const data = {
        site_id: creds.site_id,
        dev_id: creds.dev_id,
        seq: seq + i,
        ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        imp_kwh: Number((15280 + i * 0.05).toFixed(2)),
        exp_kwh: Number((1198 + i * 0.03).toFixed(2)),
        power_w: s.power_w,
        backfill: false,
      };
      const sig = sign(data, creds.private_key_pem);
      const out = await sendPacket({ ...data, sig });
      console.log(
        `  [${i + 1}/${steps.length}] ${s.label} -> Tự dùng=${out.body.demo_point?.self_consumed_w ?? 0}W | Cờ=${out.body.demo_point?.flagged ? 'BÁO ĐỎ' : 'Bình thường'}`
      );
      if (i < steps.length - 1) await sleep(5000);
    }
    return;
  }

  console.error(`Không hỗ trợ mode "${mode}". Dùng: normal | demo-bulb | backfill | attack`);
  process.exit(1);
}

main().catch((err) => {
  console.error('[ESP32-S3 Simulator Error]', err.message);
  process.exit(1);
});
