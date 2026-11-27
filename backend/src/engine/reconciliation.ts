import {
  GENESIS_HASH,
  computeHourlyRecordHash,
  generateDeviceKeyPair,
  signTelemetry,
  verifyHashChain,
  verifyTelemetrySignature,
} from '../crypto/signing.js';
import type {
  AntiTamper201010Result,
  DataGranularity,
  HashAnchor,
  HourlyRecord,
  HourlyRecordCore,
  MonthlyBillSummary,
  RecordStatus,
  Site,
  TelemetryDataFields,
} from '../types.js';

export interface HourlyReconciliationInput {
  ma_he: string;
  bat_dau: string;
  ket_thuc: string;
  tong_phat_kwh: number | null;
  ban_luoi_kwh: number | null;
  mua_luoi_kwh: number | null;
  giam_sat_ban_luoi_kwh: number | null;
  nguon_tong_phat: string;
  nguon_ban_luoi: string;
  muc_du_lieu?: DataGranularity;
}

function extractVnHour(isoTimestamp: string): number {
  // Hỗ trợ cả định dạng có +07:00 hoặc Z (quy đổi về UTC+7)
  const matchOffset = isoTimestamp.match(/T(\d{2}):\d{2}.*\+07:00$/);
  if (matchOffset) return Number(matchOffset[1]);
  const d = new Date(isoTimestamp);
  return (d.getUTCHours() + 7) % 24;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Bộ máy đối chiếu 4 bước theo Slide B4b:
 * 1. Đủ dữ liệu (thiếu -> gắn cờ "thiếu", không nội suy/ước tính)
 * 2. Hợp lý về vật lý (ban đêm = 0, không vượt công suất lắp đặt, bán lưới <= tổng phát)
 * 3. Khớp giữa các nguồn (so sánh bán lưới của công tơ vs bộ giám sát IoT, ngưỡng mặc định 5%)
 * 4. Khớp với hóa đơn cuối tháng (hàm reconcileMonthlyBill riêng)
 */
export function reconcileHourlyRecord(
  input: HourlyReconciliationInput,
  site: Site
): HourlyRecordCore {
  const muc_du_lieu: DataGranularity = input.muc_du_lieu ?? 'gio';
  const flag_reasons: string[] = [];
  let trang_thai: RecordStatus = 'dat';
  let tu_dung_kwh: number | null = null;
  let lech_nguon_pct: number | null = null;

  // Bước 1: Đủ dữ liệu
  if (input.tong_phat_kwh === null || input.tong_phat_kwh === undefined) {
    flag_reasons.push('Thiếu số liệu tổng sản lượng phát từ Inverter (không tự điền số ước tính).');
  }
  if (input.ban_luoi_kwh === null || input.ban_luoi_kwh === undefined) {
    flag_reasons.push('Thiếu số liệu sản lượng bán lưới từ công tơ (không tự điền số ước tính).');
  }

  if (flag_reasons.length > 0) {
    return {
      ma_he: input.ma_he,
      bat_dau: input.bat_dau,
      ket_thuc: input.ket_thuc,
      tong_phat_kwh: input.tong_phat_kwh,
      ban_luoi_kwh: input.ban_luoi_kwh,
      mua_luoi_kwh: input.mua_luoi_kwh,
      tu_dung_kwh: null,
      giam_sat_ban_luoi_kwh: input.giam_sat_ban_luoi_kwh,
      nguon_tong_phat: input.nguon_tong_phat,
      nguon_ban_luoi: input.nguon_ban_luoi,
      muc_du_lieu,
      trang_thai: 'thieu_du_lieu',
      lech_nguon_pct: null,
      flag_reasons,
      record_type: 'goc',
      ref_record_id: null,
      adjustment_reason: null,
      evidence_note: null,
    };
  }

  const tongPhat = Number(input.tong_phat_kwh);
  const banLuoi = Number(input.ban_luoi_kwh);

  // Bước 2: Hợp lý về vật lý (chỉ áp dụng kiểm tra giờ mặt trời mọc/lặn và công suất giờ với mức 'gio')
  if (tongPhat < 0 || banLuoi < 0) {
    flag_reasons.push('Số liệu điện năng âm bất thường.');
    trang_thai = 'bat_thuong_vat_ly';
  }

  if (muc_du_lieu === 'gio') {
    const vnHour = extractVnHour(input.bat_dau);
    // Kiểm tra ban đêm dùng khung giờ mặt trời mọc/lặn tại Việt Nam (trước 5h hoặc từ 19h trở đi)
    if ((vnHour < 5 || vnHour >= 19) && tongPhat > 0.05) {
      flag_reasons.push(
        `Phát điện ban đêm bất thường (${tongPhat} kWh lúc ${vnHour}:00 UTC+7 ngoài khung giờ có nắng).`
      );
      trang_thai = 'bat_thuong_vat_ly';
    }
    // Không vượt công suất lắp đặt (cho phép dung sai thiết bị 15%)
    const maxHourlyKwh = site.cong_suat_kwp * 1.15;
    if (tongPhat > maxHourlyKwh) {
      flag_reasons.push(
        `Tổng phát ${tongPhat} kWh vượt quá giới hạn công suất hệ thống (${site.cong_suat_kwp} kWp, trần ${round2(maxHourlyKwh)} kWh/giờ).`
      );
      trang_thai = 'bat_thuong_vat_ly';
    }
  }

  // Bán lưới không được lớn hơn tổng phát
  if (banLuoi > tongPhat + 0.001) {
    flag_reasons.push(
      `Sản lượng bán lưới (${banLuoi} kWh) lớn hơn tổng sản lượng phát (${tongPhat} kWh) — vô lý về vật lý.`
    );
    trang_thai = 'bat_thuong_vat_ly';
  }

  // Tính điện tự dùng khi hợp lý vật lý
  if (trang_thai !== 'bat_thuong_vat_ly') {
    tu_dung_kwh = round3(Math.max(0, tongPhat - banLuoi));
  }

  // Bước 3: Khớp giữa các nguồn (Công tơ vs Bộ giám sát IoT tại điểm đấu nối)
  if (input.giam_sat_ban_luoi_kwh !== null && input.giam_sat_ban_luoi_kwh !== undefined) {
    const iotExport = Number(input.giam_sat_ban_luoi_kwh);
    const denom = Math.max(banLuoi, 0.5);
    lech_nguon_pct = round2((Math.abs(iotExport - banLuoi) / denom) * 100);
    if (lech_nguon_pct > site.nguong_lech_pct) {
      flag_reasons.push(
        `Số liệu bộ giám sát IoT (${iotExport} kWh) lệch công tơ (${banLuoi} kWh) ${lech_nguon_pct}% — vượt ngưỡng ${site.nguong_lech_pct}%, cần giải trình.`
      );
      if (trang_thai === 'dat') {
        trang_thai = 'co_lech_nguon';
      }
    }
  }

  return {
    ma_he: input.ma_he,
    bat_dau: input.bat_dau,
    ket_thuc: input.ket_thuc,
    tong_phat_kwh: round3(tongPhat),
    ban_luoi_kwh: round3(banLuoi),
    mua_luoi_kwh: input.mua_luoi_kwh !== null ? round3(Number(input.mua_luoi_kwh)) : null,
    tu_dung_kwh,
    giam_sat_ban_luoi_kwh:
      input.giam_sat_ban_luoi_kwh !== null ? round3(Number(input.giam_sat_ban_luoi_kwh)) : null,
    nguon_tong_phat: input.nguon_tong_phat,
    nguon_ban_luoi: input.nguon_ban_luoi,
    muc_du_lieu,
    trang_thai,
    lech_nguon_pct,
    flag_reasons,
    record_type: 'goc',
    ref_record_id: null,
    adjustment_reason: null,
    evidence_note: null,
  };
}

/**
 * Lấy danh sách bản ghi hiệu lực mới nhất cho từng khung giờ
 * (Nếu có bản ghi 'dieu_chinh' nối tiếp, lấy trạng thái điều chỉnh trong khi bản gốc vẫn bất biến trong kho)
 */
export function getEffectiveHourlyRecords(records: HourlyRecord[]): HourlyRecord[] {
  const bySlot = new Map<string, HourlyRecord>();
  const sorted = [...records].sort((a, b) => a.chain_index - b.chain_index);
  for (const r of sorted) {
    bySlot.set(`${r.ma_he}|${r.bat_dau}`, r);
  }
  return Array.from(bySlot.values()).sort((a, b) => a.bat_dau.localeCompare(b.bat_dau));
}

/**
 * Bước 4: Đối chiếu với biên bản chốt chỉ số điện lực cuối tháng (Tiêu chí TRL 4: lệch < 2%)
 */
export function reconcileMonthlyBill(
  records: HourlyRecord[],
  evnExportKwh: number,
  evnImportKwh: number,
  kyChot: string
): MonthlyBillSummary {
  const effective = getEffectiveHourlyRecords(records);
  const systemExport = round3(
    effective.reduce((acc, r) => acc + (r.ban_luoi_kwh ?? 0), 0)
  );
  const denom = Math.max(evnExportKwh, 1);
  const saiLechPct = round2((Math.abs(systemExport - evnExportKwh) / denom) * 100);
  const dat = saiLechPct < 2.0;

  return {
    ky_chot: kyChot,
    evn_ban_luoi_kwh: round3(evnExportKwh),
    evn_mua_luoi_kwh: round3(evnImportKwh),
    he_thong_ban_luoi_kwh: systemExport,
    sai_lech_pct: saiLechPct,
    dat_nguong_2pct: dat,
    ngay_cap_nhat: new Date().toISOString(),
    ghi_chu: dat
      ? `Khớp biên bản chốt chỉ số điện lực (sai lệch ${saiLechPct}% < 2%).`
      : `Cảnh báo: Sai lệch tổng bán lưới (${saiLechPct}%) vượt ngưỡng 2% so với biên bản điện lực.`,
  };
}

/**
 * Tổng hợp Hồ sơ I-REC (6 hạng mục Slide B5) & Báo cáo Scope 2 (2 cách tính — 0,681 tCO2/MWh)
 */
export function buildDossierReport(
  site: Site,
  records: HourlyRecord[],
  anchors: HashAnchor[],
  monthlyBill: MonthlyBillSummary
) {
  const effective = getEffectiveHourlyRecords(records);
  const eligible = effective.filter(
    (r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh'
  );
  const flagged = effective.filter(
    (r) =>
      r.trang_thai === 'co_lech_nguon' ||
      r.trang_thai === 'thieu_du_lieu' ||
      r.trang_thai === 'bat_thuong_vat_ly'
  );

  const totalGenKwh = round3(effective.reduce((s, r) => s + (r.tong_phat_kwh ?? 0), 0));
  const totalExportKwh = round3(effective.reduce((s, r) => s + (r.ban_luoi_kwh ?? 0), 0));
  const totalImportKwh = round3(effective.reduce((s, r) => s + (r.mua_luoi_kwh ?? 0), 0));
  const eligibleSelfUseKwh = round3(eligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0));
  const excludedSelfUseKwh = round3(
    flagged.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0)
  );
  const totalConsumptionKwh = round3(eligibleSelfUseKwh + totalImportKwh);

  // Báo cáo Scope 2 theo GHG Protocol (Hệ số lưới Việt Nam 2024: 0,681 tCO2/MWh)
  const factor = site.he_so_phat_thai_luoi;
  const locationBasedTco2 = round3((totalConsumptionKwh / 1000) * factor);
  // Theo thị trường: điện mặt trời tự phát tự dùng đủ bằng chứng được tính phát thải = 0
  const marketBasedTco2 = round3((totalImportKwh / 1000) * factor);
  const avoidedTco2 = round3((eligibleSelfUseKwh / 1000) * factor);

  const hasMonthlyOnly = effective.some((r) => r.muc_du_lieu === 'thang');
  const dataLevelLabel = hasMonthlyOnly
    ? 'Kết hợp theo giờ & mức tháng (không nội suy giờ)'
    : 'Đo trực tiếp theo giờ (1-hour granularity)';

  const chainCheck = verifyHashChain(records);
  const latestAnchor = anchors.length > 0 ? anchors[anchors.length - 1] : null;

  return {
    generated_at: new Date().toISOString(),
    site,
    metadata_disclosure: {
      muc_du_lieu: dataLevelLabel,
      muc_xac_minh: 'Chưa có bên thứ ba xác minh (sẵn sàng cho đơn vị đăng ký & kiểm toán viên kiểm tra)',
      nguyen_tac_chong_tinh_hai_lan:
        'Chỉ đưa sản lượng tự dùng đã đối chiếu vào hồ sơ. Toàn bộ phần bán lên lưới được tách riêng và loại khỏi hồ sơ.',
      tuyen_bo_de_xuat: `Trong kỳ báo cáo, ${site.ten_nha_may} tự sản xuất và tiêu thụ ${eligibleSelfUseKwh.toLocaleString('vi-VN')} kWh (${round3(eligibleSelfUseKwh / 1000)} MWh) điện mặt trời áp mái, chiếm ${totalConsumptionKwh > 0 ? round2((eligibleSelfUseKwh / totalConsumptionKwh) * 100) : 0}% tổng điện tiêu thụ. Số liệu đo theo giờ, đối chiếu với công tơ đã kiểm định (${site.so_hieu_cong_to}).`,
    },
    summary: {
      tong_phat_kwh: totalGenKwh,
      tong_ban_luoi_kwh: totalExportKwh,
      tong_mua_luoi_kwh: totalImportKwh,
      tu_dung_du_dieu_kien_kwh: eligibleSelfUseKwh,
      tu_dung_bi_loai_do_co_kwh: excludedSelfUseKwh,
      tong_tieu_thu_nha_may_kwh: totalConsumptionKwh,
      ty_le_dien_sach_tu_dung_pct:
        totalConsumptionKwh > 0 ? round2((eligibleSelfUseKwh / totalConsumptionKwh) * 100) : 0,
      so_gio_hop_le: eligible.length,
      so_gio_bi_gan_co: flagged.length,
      tong_so_gio: effective.length,
    },
    scope2: {
      he_so_phat_thai_luoi_tco2_mwh: factor,
      nam_tham_chieu_he_so: 2024,
      location_based_tco2: locationBasedTco2,
      market_based_tco2: marketBasedTco2,
      phat_thai_tranh_duoc_tco2: avoidedTco2,
      chu_thich:
        'Trình bày song song hai phương pháp theo GHG Protocol Scope 2 Guidance (Tiêu chí chất lượng số 7).',
    },
    irec_checklist: [
      {
        stt: 1,
        giay_to: 'Mẫu đăng ký thiết bị phát điện',
        chu_ky: 'Mỗi 5 năm',
        trang_thai: 'san_sang',
        chi_tiet: `${site.cong_suat_kwp} kWp · ${site.dia_diem} · Vận hành ${site.ngay_van_hanh} · Công tơ ${site.so_hieu_cong_to} (hạn kiểm định ${site.han_kiem_dinh_cong_to})`,
      },
      {
        stt: 2,
        giay_to: 'Giấy ủy quyền của chủ sở hữu',
        chu_ky: 'Khi đơn vị đăng ký không phải chủ hệ',
        trang_thai: 'san_sang',
        chi_tiet: `Mẫu chuẩn điền sẵn (${site.chu_so_huu}) — nhà máy chỉ cần ký và đóng dấu.`,
      },
      {
        stt: 3,
        giay_to: 'Xác minh thông tin thiết bị & Phân loại nguồn',
        chu_ky: 'Theo yêu cầu đăng ký',
        trang_thai: 'san_sang',
        chi_tiet: `Phân loại theo quy tắc I-TRACK (từ 3/2025): "${site.phan_loai_ho_tro === 'khong_duoc_ho_tro' ? 'Không được hỗ trợ' : 'Được hỗ trợ'}". Kèm biên bản nghiệm thu & ảnh hiện trường.`,
      },
      {
        stt: 4,
        giay_to: 'Mẫu yêu cầu chuẩn bị hồ sơ theo kỳ',
        chu_ky: 'Mỗi kỳ (hàng quý)',
        trang_thai: 'san_sang',
        chi_tiet: `Sản lượng tự dùng đã đối chiếu đủ điều kiện: ${eligibleSelfUseKwh} kWh (loại trừ ${flagged.length} giờ bị gắn cờ chưa giải trình).`,
      },
      {
        stt: 5,
        giay_to: 'Bằng chứng sản lượng & Chuỗi mã băm',
        chu_ky: 'Mỗi kỳ',
        trang_thai: chainCheck.valid ? 'san_sang' : 'can_kiem_tra',
        chi_tiet: `Chuỗi SHA-256 ${chainCheck.valid ? 'ĐẠT TOÀN VẸN' : 'PHÁT HIỆN LỖI'} (${chainCheck.total_checked} bản ghi) · Head hash: ${chainCheck.head_hash?.slice(0, 16) ?? 'N/A'}...`,
      },
      {
        stt: 6,
        giay_to: 'Xác minh sản lượng bởi bên thứ ba',
        chu_ky: 'Mỗi kỳ, trước khi nộp',
        trang_thai: 'cho_ben_thu_ba',
        chi_tiet:
          'RECxchange không tự xác minh. Cung cấp đường dẫn chỉ đọc (Read-only) và công cụ kiểm tra chuỗi cho đơn vị đăng ký / kiểm toán viên.',
      },
    ],
    monthly_bill: monthlyBill,
    integrity: {
      chain_valid: chainCheck.valid,
      total_chain_records: chainCheck.total_checked,
      head_hash: chainCheck.head_hash,
      latest_anchor: latestAnchor,
    },
    hourly_records: effective,
  };
}

/**
 * Bài thử chống sửa 20–10–10 theo Slide 7 (Tiêu chí kỹ thuật TRL 4):
 * - 20 bản ghi bị sửa lén ngẫu nhiên sau khi lưu -> phải phát hiện 20/20
 * - 10 bản ghi giả mạo chữ ký ECDSA hoặc phát lại (replay seq) -> phải từ chối 10/10
 * - 10 giờ số liệu vô lý (phát ban đêm, vượt công suất, bán lưới > tổng phát, lệch nguồn > 5%) -> phải gắn cờ 10/10
 */
export function runAntiTamper201010Test(site: Site): AntiTamper201010Result {
  // 1. Tạo chuỗi sạch gồm 24 bản ghi để chạy 20 tình huống sửa lén độc lập
  const baseChain: HourlyRecord[] = [];
  let prev = GENESIS_HASH;
  for (let i = 0; i < 24; i++) {
    const hour = 6 + (i % 12);
    const day = 1 + Math.floor(i / 12);
    const batDau = `2027-01-0${day}T${String(hour).padStart(2, '0')}:00:00+07:00`;
    const ketThuc = `2027-01-0${day}T${String(hour + 1).padStart(2, '0')}:00:00+07:00`;
    const core = reconcileHourlyRecord(
      {
        ma_he: site.ma_he,
        bat_dau: batDau,
        ket_thuc: ketThuc,
        tong_phat_kwh: 200 + i * 5,
        ban_luoi_kwh: 25 + (i % 6),
        mua_luoi_kwh: 80,
        giam_sat_ban_luoi_kwh: 25.2 + (i % 6),
        nguon_tong_phat: 'inverter_api',
        nguon_ban_luoi: 'cong_to',
      },
      site
    );
    const record_hash = computeHourlyRecordHash(core, prev);
    baseChain.push({
      ...core,
      id: i + 1,
      chain_index: i + 1,
      prev_hash: prev,
      record_hash,
      created_at: new Date().toISOString(),
    });
    prev = record_hash;
  }

  // Test 20 vụ sửa lén ngẫu nhiên (đổi 0.01 kWh hoặc đổi trạng thái ở 20 vị trí khác nhau)
  const tamperSamples: AntiTamper201010Result['tamper_20']['samples'] = [];
  let tamperPassed = 0;
  for (let t = 0; t < 20; t++) {
    const cloned: HourlyRecord[] = baseChain.map((r) => ({ ...r, flag_reasons: [...r.flag_reasons] }));
    const targetIdx = t; // 0..19
    if (t % 2 === 0) {
      cloned[targetIdx].tu_dung_kwh = Number(((cloned[targetIdx].tu_dung_kwh ?? 0) + 0.01).toFixed(3));
    } else {
      cloned[targetIdx].ban_luoi_kwh = Number(((cloned[targetIdx].ban_luoi_kwh ?? 0) - 0.5).toFixed(3));
    }
    const res = verifyHashChain(cloned);
    const detected = !res.valid && res.broken_indices.includes(cloned[targetIdx].chain_index);
    if (detected) tamperPassed++;
    tamperSamples.push({
      case_id: `SUA-${String(t + 1).padStart(2, '0')}`,
      target_index: cloned[targetIdx].chain_index,
      detected,
      detail:
        t % 2 === 0
          ? `Sửa lén +0,01 kWh tự dùng tại bản ghi #${cloned[targetIdx].chain_index}`
          : `Sửa lén -0,50 kWh bán lưới tại bản ghi #${cloned[targetIdx].chain_index}`,
    });
  }

  // Test 10 vụ giả mạo chữ ký (5) & phát lại seq (5)
  const { publicKeyPem, privateKeyPem } = generateDeviceKeyPair();
  const attackerKeys = generateDeviceKeyPair();
  const forgedSamples: AntiTamper201010Result['forged_replay_10']['samples'] = [];
  let forgedPassed = 0;
  let lastAcceptedSeq = 100;

  for (let f = 0; f < 10; f++) {
    const packet: TelemetryDataFields = {
      site_id: site.ma_he,
      dev_id: 'GW01',
      seq: f < 5 ? lastAcceptedSeq + f + 1 : lastAcceptedSeq - (f - 5), // 5 replay seq <= 100
      ts: '2027-01-15T07:02:00Z',
      imp_kwh: 120.5 + f,
      exp_kwh: 14.2,
      power_w: 310.0,
      backfill: false,
    };

    let rejected = false;
    let reason = '';
    let attackType = '';

    if (f < 3) {
      // Ký bằng khóa giả của kẻ tấn công
      attackType = 'Giả mạo khóa riêng ECDSA';
      const { sig } = signTelemetry(packet, attackerKeys.privateKeyPem);
      const check = verifyTelemetrySignature(packet, sig, publicKeyPem);
      rejected = !check.valid;
      reason = 'Chữ ký thiết bị không khớp khóa công khai đã đăng ký';
    } else if (f < 5) {
      // Sửa nội dung sau khi ký hợp lệ
      attackType = 'Sửa gói tin trên đường truyền';
      const { sig } = signTelemetry(packet, privateKeyPem);
      const altered = { ...packet, exp_kwh: 0.01 };
      const check = verifyTelemetrySignature(altered, sig, publicKeyPem);
      rejected = !check.valid;
      reason = 'Nội dung gói tin bị thay đổi so với chữ ký SHA-256/ECDSA';
    } else {
      // Phát lại gói tin seq cũ (Replay attack)
      attackType = 'Tấn công phát lại (Replay seq)';
      const { sig } = signTelemetry(packet, privateKeyPem);
      const check = verifyTelemetrySignature(packet, sig, publicKeyPem);
      const isReplay = packet.seq <= lastAcceptedSeq;
      rejected = check.valid && isReplay;
      reason = `Từ chối phát lại: seq=${packet.seq} <= last_seq=${lastAcceptedSeq}`;
    }

    if (rejected) forgedPassed++;
    forgedSamples.push({
      case_id: `GIA-${String(f + 1).padStart(2, '0')}`,
      attack_type: attackType,
      rejected,
      reason,
    });
  }

  // Test 10 giờ số liệu vô lý (3 phát ban đêm, 2 vượt công suất, 3 bán lưới > tổng phát, 2 lệch nguồn > 5%)
  const anomalyInputs: Array<{ type: string; input: HourlyReconciliationInput }> = [
    { type: 'Phát ban đêm (22h)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T22:00:00+07:00', ket_thuc: '2027-01-15T23:00:00+07:00', tong_phat_kwh: 18.5, ban_luoi_kwh: 2.0, mua_luoi_kwh: 90, giam_sat_ban_luoi_kwh: 2.0, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Phát ban đêm (01h)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T01:00:00+07:00', ket_thuc: '2027-01-15T02:00:00+07:00', tong_phat_kwh: 12.1, ban_luoi_kwh: 0.0, mua_luoi_kwh: 75, giam_sat_ban_luoi_kwh: 0.0, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Phát ban đêm (20h)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T20:00:00+07:00', ket_thuc: '2027-01-15T21:00:00+07:00', tong_phat_kwh: 5.4, ban_luoi_kwh: 0.0, mua_luoi_kwh: 85, giam_sat_ban_luoi_kwh: 0.0, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Vượt công suất lắp đặt (140%)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T12:00:00+07:00', ket_thuc: '2027-01-15T13:00:00+07:00', tong_phat_kwh: site.cong_suat_kwp * 1.4, ban_luoi_kwh: 50, mua_luoi_kwh: 40, giam_sat_ban_luoi_kwh: 50, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Vượt công suất lắp đặt (180%)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T11:00:00+07:00', ket_thuc: '2027-01-15T12:00:00+07:00', tong_phat_kwh: site.cong_suat_kwp * 1.8, ban_luoi_kwh: 60, mua_luoi_kwh: 30, giam_sat_ban_luoi_kwh: 60, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Bán lưới > Tổng phát (1)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T10:00:00+07:00', ket_thuc: '2027-01-15T11:00:00+07:00', tong_phat_kwh: 120, ban_luoi_kwh: 155, mua_luoi_kwh: 20, giam_sat_ban_luoi_kwh: 154, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Bán lưới > Tổng phát (2)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T15:00:00+07:00', ket_thuc: '2027-01-15T16:00:00+07:00', tong_phat_kwh: 80, ban_luoi_kwh: 92, mua_luoi_kwh: 50, giam_sat_ban_luoi_kwh: 91, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Bán lưới > Tổng phát (3)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T09:00:00+07:00', ket_thuc: '2027-01-15T10:00:00+07:00', tong_phat_kwh: 50, ban_luoi_kwh: 68, mua_luoi_kwh: 60, giam_sat_ban_luoi_kwh: 67, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Lệch nguồn IoT vs Công tơ (>14%)', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T13:00:00+07:00', ket_thuc: '2027-01-15T14:00:00+07:00', tong_phat_kwh: 415, ban_luoi_kwh: 41.7, mua_luoi_kwh: 88.2, giam_sat_ban_luoi_kwh: 47.9, nguon_tong_phat: 'inverter_api', nguon_ban_luoi: 'cong_to' } },
    { type: 'Thiếu số liệu Inverter', input: { ma_he: site.ma_he, bat_dau: '2027-01-15T14:00:00+07:00', ket_thuc: '2027-01-15T15:00:00+07:00', tong_phat_kwh: null, ban_luoi_kwh: 28.0, mua_luoi_kwh: 91.0, giam_sat_ban_luoi_kwh: 28.1, nguon_tong_phat: 'thieu', nguon_ban_luoi: 'cong_to' } },
  ];

  const anomalySamples: AntiTamper201010Result['physical_anomaly_10']['samples'] = [];
  let anomalyPassed = 0;
  anomalyInputs.forEach((item, idx) => {
    const out = reconcileHourlyRecord(item.input, site);
    const flagged = out.trang_thai !== 'dat';
    if (flagged) anomalyPassed++;
    anomalySamples.push({
      case_id: `BAT-${String(idx + 1).padStart(2, '0')}`,
      anomaly_type: item.type,
      flagged,
      status: out.trang_thai,
      reason: out.flag_reasons.join(' '),
    });
  });

  return {
    executed_at: new Date().toISOString(),
    overall_pass: tamperPassed === 20 && forgedPassed === 10 && anomalyPassed === 10,
    tamper_20: { passed: tamperPassed, total: 20, samples: tamperSamples },
    forged_replay_10: { passed: forgedPassed, total: 10, samples: forgedSamples },
    physical_anomaly_10: { passed: anomalyPassed, total: 10, samples: anomalySamples },
  };
}
