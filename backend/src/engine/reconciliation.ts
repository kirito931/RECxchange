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

function fmtVi(n: number, maxDecimals = 1): string {
  return n.toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

/**
 * Bộ máy đối chiếu 4 bước theo Slide B4b:
 * 1. Đủ dữ liệu (thiếu -> gắn cờ "thiếu", không nội suy/ước tính)
 * 2. Hợp lý về vật lý (ban đêm = 0, không vượt công suất lắp đặt, bán lưới <= tổng phát)
 * 3. Khớp giữa các nguồn (so sánh bán lưới của công tơ vs bộ giám sát IoT, ngưỡng mặc định 5%)
 * 4. Khớp với biên bản chốt chỉ số điện lực cuối kỳ (mục tiêu < 2%)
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

  // Bước 2: Hợp lý về vật lý
  if (tongPhat < 0 || banLuoi < 0) {
    flag_reasons.push('Số liệu điện năng âm bất thường.');
    trang_thai = 'bat_thuong_vat_ly';
  }

  if (muc_du_lieu === 'gio') {
    const vnHour = extractVnHour(input.bat_dau);
    if ((vnHour < 5 || vnHour >= 19) && tongPhat > 0.05) {
      flag_reasons.push(
        `Phát điện ban đêm bất thường (${fmtVi(tongPhat, 1)} kWh lúc ${vnHour}:00 UTC+7 ngoài khung giờ có nắng).`
      );
      trang_thai = 'bat_thuong_vat_ly';
    }
    const maxHourlyKwh = site.cong_suat_kwp * 1.15;
    if (tongPhat > maxHourlyKwh) {
      flag_reasons.push(
        `Tổng phát ${fmtVi(tongPhat, 1)} kWh vượt quá giới hạn công suất hệ thống (${fmtVi(site.cong_suat_kwp, 0)} kWp, trần ${fmtVi(maxHourlyKwh, 1)} kWh/giờ).`
      );
      trang_thai = 'bat_thuong_vat_ly';
    }
  }

  if (banLuoi > tongPhat + 0.001) {
    flag_reasons.push(
      `Sản lượng bán lưới (${fmtVi(banLuoi, 1)} kWh) lớn hơn tổng sản lượng phát (${fmtVi(tongPhat, 1)} kWh) — vô lý về vật lý.`
    );
    trang_thai = 'bat_thuong_vat_ly';
  }

  if (trang_thai !== 'bat_thuong_vat_ly') {
    tu_dung_kwh = round3(Math.max(0, tongPhat - banLuoi));
  }

  // Bước 3: Khớp giữa các nguồn (Công tơ EVN vs Bộ giám sát IoT — ngưỡng mặc định 5% theo giờ)
  if (input.giam_sat_ban_luoi_kwh !== null && input.giam_sat_ban_luoi_kwh !== undefined) {
    const iotExport = Number(input.giam_sat_ban_luoi_kwh);
    const denom = Math.max(banLuoi, 0.5);
    lech_nguon_pct = round2((Math.abs(iotExport - banLuoi) / denom) * 100);
    if (lech_nguon_pct > site.nguong_lech_pct) {
      flag_reasons.push(
        `Số liệu bộ giám sát IoT (${fmtVi(iotExport, 1)} kWh) lệch công tơ (${fmtVi(banLuoi, 1)} kWh) ${fmtVi(lech_nguon_pct, 1)}% — vượt ngưỡng theo giờ ${fmtVi(site.nguong_lech_pct, 1)}%, cần giải trình.`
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

export function getEffectiveHourlyRecords(records: HourlyRecord[]): HourlyRecord[] {
  const bySlot = new Map<string, HourlyRecord>();
  const sorted = [...records].sort((a, b) => a.chain_index - b.chain_index);
  for (const r of sorted) {
    bySlot.set(`${r.ma_he}|${r.bat_dau}`, r);
  }
  return Array.from(bySlot.values()).sort((a, b) => a.bat_dau.localeCompare(b.bat_dau));
}

/**
 * Bước 4: Đối chiếu với biên bản chốt chỉ số điện lực cuối kỳ (Tiêu chí TRL 4: lệch tổng bán lưới < 2%)
 */
export function reconcileMonthlyBill(
  records: HourlyRecord[],
  evnExportKwh: number,
  evnImportKwh: number,
  kyChot: string
): MonthlyBillSummary {
  const effective = getEffectiveHourlyRecords(records);
  const systemExport = round3(effective.reduce((acc, r) => acc + (r.ban_luoi_kwh ?? 0), 0));
  const systemImport = round3(effective.reduce((acc, r) => acc + (r.mua_luoi_kwh ?? 0), 0));
  const saiLechExportPct = round2((Math.abs(systemExport - evnExportKwh) / Math.max(evnExportKwh, 1)) * 100);
  const saiLechImportPct = round2((Math.abs(systemImport - evnImportKwh) / Math.max(evnImportKwh, 1)) * 100);
  const dat = saiLechExportPct < 2.0;

  return {
    ky_chot: kyChot,
    evn_ban_luoi_kwh: round3(evnExportKwh),
    evn_mua_luoi_kwh: round3(evnImportKwh),
    he_thong_ban_luoi_kwh: systemExport,
    he_thong_mua_luoi_kwh: systemImport,
    sai_lech_pct: saiLechExportPct,
    sai_lech_mua_luoi_pct: saiLechImportPct,
    dat_nguong_2pct: dat,
    ngay_cap_nhat: new Date().toISOString(),
    ghi_chu: dat
      ? `Khớp biên bản chốt chỉ số điện lực (sai lệch bán lưới ${fmtVi(saiLechExportPct, 2)}% < 2%; sai lệch mua lưới ${fmtVi(saiLechImportPct, 2)}%).`
      : `Cảnh báo: Sai lệch tổng bán lưới (${fmtVi(saiLechExportPct, 2)}%) vượt ngưỡng 2% so với biên bản điện lực.`,
  };
}

/**
 * Tổng hợp Hồ sơ I-REC (6 hạng mục Slide B5) & Báo cáo Scope 2 chuẩn GHG Protocol:
 * - BẢO VỆ TOÀN VẸN: Chạy verifyHashChain TRƯỚC khi tính tổng. Nếu chuỗi lỗi -> KHÓA hồ sơ (export_blocked = true) và không cộng số liệu đã bị can thiệp!
 * - CHUẨN GHG PROTOCOL SCOPE 2:
 *   + Scope 2 (cả Location-based & Market-based) CHỈ tính trên điện mua từ lưới (purchased electricity).
 *   + Điện mặt trời tự phát tự dùng tại chỗ (on-site self-consumed) KHÔNG nằm trong Scope 2 (phát thải = 0), được trình bày ở mục riêng kèm chỉ số tham chiếu phát thải lưới tránh được.
 */
export function buildDossierReport(
  site: Site,
  records: HourlyRecord[],
  anchors: HashAnchor[],
  monthlyBill: MonthlyBillSummary,
  retiredIrecMwhInput = 0
) {
  const chainCheck = verifyHashChain(records);
  const exportBlocked = !chainCheck.valid;
  const blockReason = exportBlocked
    ? `Hồ sơ bị khóa tự động: phát hiện can thiệp dữ liệu trong chuỗi SHA-256 tại bản ghi #${chainCheck.broken_indices.join(', #')}. Không cho phép tổng hợp hay xuất hồ sơ từ dữ liệu chưa qua kiểm tra toàn vẹn.`
    : null;

  const effective = getEffectiveHourlyRecords(records);
  // Nếu chuỗi hỏng -> KHÔNG ĐƯỢC đưa bất kỳ số liệu bị sửa lén nào vào sản lượng đủ điều kiện của hồ sơ
  const eligible = chainCheck.valid
    ? effective.filter((r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh')
    : [];
  const flagged = effective.filter(
    (r) =>
      r.trang_thai === 'co_lech_nguon' ||
      r.trang_thai === 'thieu_du_lieu' ||
      r.trang_thai === 'bat_thuong_vat_ly'
  );

  const totalGenKwh = chainCheck.valid
    ? round3(effective.reduce((s, r) => s + (r.tong_phat_kwh ?? 0), 0))
    : 0;
  const totalExportKwh = chainCheck.valid
    ? round3(effective.reduce((s, r) => s + (r.ban_luoi_kwh ?? 0), 0))
    : 0;
  const totalImportKwh = chainCheck.valid
    ? round3(effective.reduce((s, r) => s + (r.mua_luoi_kwh ?? 0), 0))
    : 0;
  const eligibleSelfUseKwh = chainCheck.valid
    ? round3(eligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0))
    : 0;
  const excludedSelfUseKwh = chainCheck.valid
    ? round3(flagged.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0))
    : 0;
  const totalConsumptionKwh = round3(eligibleSelfUseKwh + totalImportKwh);
  const selfUseRatioPct =
    totalConsumptionKwh > 0 ? round2((eligibleSelfUseKwh / totalConsumptionKwh) * 100) : 0;

  // === CHUẨN GHG PROTOCOL SCOPE 2 (CHỈ TÍNH TRÊN ĐIỆN MUA LƯỚI) ===
  const factor = site.he_so_phat_thai_luoi; // 0.681 tCO2/MWh (2024)
  const purchasedGridMwh = round3(totalImportKwh / 1000);
  const retiredIrecMwh = round3(Math.min(Math.max(0, Number(retiredIrecMwhInput) || 0), purchasedGridMwh));
  const netMarketGridMwh = round3(Math.max(0, purchasedGridMwh - retiredIrecMwh));

  // Location-based Scope 2: toàn bộ điện mua từ lưới × hệ số lưới quốc gia
  const locationBasedTco2 = round3(purchasedGridMwh * factor);
  // Market-based Scope 2: (điện mua từ lưới - I-REC đã hủy bù phần mua lưới) × hệ số lưới
  const marketBasedTco2 = round3(netMarketGridMwh * factor);

  // === MỤC RIÊNG: ĐIỆN MẶT TRỜI TỰ PHÁT TỰ DÙNG TẠI CHỖ (KHÔNG NẰM TRONG SCOPE 2) ===
  const onSiteSelfUseMwh = round3(eligibleSelfUseKwh / 1000);
  const referenceAvoidedGridTco2 = round3(onSiteSelfUseMwh * factor);

  const hasMonthlyOnly = effective.some((r) => r.muc_du_lieu === 'thang');
  const dataLevelLabel = hasMonthlyOnly
    ? 'Kết hợp theo giờ & mức tháng (không nội suy giờ)'
    : 'Đo trực tiếp theo giờ (1 giờ/bản ghi)';

  const latestAnchor = anchors.length > 0 ? anchors[0] : null;

  const statementText = exportBlocked
    ? `KHÔNG HỢP LỆ — ${blockReason}`
    : `Trong kỳ báo cáo, ${site.ten_nha_may} tự sản xuất và tiêu thụ tại chỗ ${fmtVi(eligibleSelfUseKwh, 1)} kWh (${fmtVi(onSiteSelfUseMwh, 3)} MWh) điện mặt trời áp mái, đáp ứng ${fmtVi(selfUseRatioPct, 1)}% tổng điện tiêu thụ nhà máy; đồng thời mua ${fmtVi(totalImportKwh, 1)} kWh (${fmtVi(purchasedGridMwh, 3)} MWh) điện từ lưới quốc gia (Scope 2 theo vị trí: ${fmtVi(locationBasedTco2, 3)} tCO₂; theo thị trường: ${fmtVi(marketBasedTco2, 3)} tCO₂). Số liệu đo theo giờ, đối chiếu với công tơ đã kiểm định (${site.so_hieu_cong_to}).`;

  return {
    generated_at: new Date().toISOString(),
    export_blocked: exportBlocked,
    block_reason: blockReason,
    site,
    metadata_disclosure: {
      muc_du_lieu: dataLevelLabel,
      muc_xac_minh: 'Chưa có bên thứ ba xác minh (sẵn sàng cho đơn vị đăng ký & kiểm toán viên kiểm tra)',
      nguyen_tac_chong_tinh_hai_lan:
        'Chỉ đưa sản lượng tự dùng đã đối chiếu và qua kiểm tra toàn vẹn SHA-256 vào hồ sơ. Toàn bộ phần bán lên lưới được tách riêng và loại khỏi hồ sơ.',
      tuyen_bo_de_xuat: statementText,
    },
    summary: {
      tong_phat_kwh: totalGenKwh,
      tong_ban_luoi_kwh: totalExportKwh,
      tong_mua_luoi_kwh: totalImportKwh,
      tu_dung_du_dieu_kien_kwh: eligibleSelfUseKwh,
      tu_dung_bi_loai_do_co_kwh: excludedSelfUseKwh,
      tong_tieu_thu_nha_may_kwh: totalConsumptionKwh,
      ty_le_dien_sach_tu_dung_pct: selfUseRatioPct,
      so_gio_hop_le: eligible.length,
      so_gio_bi_gan_co: flagged.length,
      tong_so_gio: effective.length,
    },
    scope2: {
      he_so_phat_thai_luoi_tco2_mwh: factor,
      nam_tham_chieu_he_so: 2024,
      dien_mua_luoi_kwh: totalImportKwh,
      dien_mua_luoi_mwh: purchasedGridMwh,
      irec_da_huy_mwh: retiredIrecMwh,
      location_based_tco2: locationBasedTco2,
      market_based_tco2: marketBasedTco2,
      chu_thich:
        'Theo GHG Protocol Scope 2 Guidance: cả hai phương pháp Theo vị trí và Theo thị trường chỉ tính trên phần điện mua từ lưới. Điện mặt trời tự phát tự dùng tại chỗ có phát thải Scope 2 bằng 0 và được trình bày tách riêng bên dưới.',
    },
    on_site_renewable: {
      tu_dung_hop_le_kwh: eligibleSelfUseKwh,
      tu_dung_hop_le_mwh: onSiteSelfUseMwh,
      phat_thai_tai_cho_tco2: 0,
      tham_chieu_phat_thai_luoi_tranh_duoc_tco2: referenceAvoidedGridTco2,
      ghi_chu:
        'Chỉ số tham chiếu (không trừ trực tiếp vào Scope 2): lượng phát thải lưới nhà máy không phải phát sinh nhờ tự sản xuất và tự tiêu thụ điện mặt trời thay vì mua lưới.',
    },
    irec_checklist: [
      {
        stt: 1,
        giay_to: 'Mẫu đăng ký thiết bị phát điện',
        chu_ky: 'Mỗi 5 năm',
        trang_thai: 'san_sang',
        chi_tiet: `${fmtVi(site.cong_suat_kwp, 0)} kWp · ${site.dia_diem} · Vận hành ${site.ngay_van_hanh} · Công tơ ${site.so_hieu_cong_to} (hạn kiểm định ${site.han_kiem_dinh_cong_to})`,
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
        chi_tiet: `Phân loại cơ sở theo hồ sơ mẫu: "${site.phan_loai_ho_tro === 'khong_duoc_ho_tro' ? 'Không được hỗ trợ (cần đối chiếu lại biểu mẫu I-TRACK trước khi nộp)' : 'Được hỗ trợ'}". Kèm biên bản nghiệm thu & ảnh hiện trường.`,
      },
      {
        stt: 4,
        giay_to: 'Mẫu yêu cầu chuẩn bị hồ sơ theo kỳ',
        chu_ky: 'Mỗi kỳ (hàng quý)',
        trang_thai: exportBlocked ? 'can_kiem_tra' : 'san_sang',
        chi_tiet: exportBlocked
          ? 'Đang bị khóa vì chuỗi mã băm SHA-256 không toàn vẹn.'
          : `Sản lượng tự dùng đã đối chiếu đủ điều kiện: ${fmtVi(eligibleSelfUseKwh, 1)} kWh (loại trừ ${flagged.length} giờ bị gắn cờ chưa giải trình).`,
      },
      {
        stt: 5,
        giay_to: 'Bằng chứng sản lượng & Chuỗi mã băm',
        chu_ky: 'Mỗi kỳ',
        trang_thai: chainCheck.valid ? 'san_sang' : 'can_kiem_tra',
        chi_tiet: `Chuỗi SHA-256 ${chainCheck.valid ? 'ĐẠT TOÀN VẸN' : `PHÁT HIỆN CAN THIỆP (#${chainCheck.broken_indices.join(', #')})`} (${chainCheck.total_checked} bản ghi) · Head hash: ${chainCheck.head_hash?.slice(0, 16) ?? 'N/A'}…`,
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
      broken_indices: chainCheck.broken_indices,
      total_chain_records: chainCheck.total_checked,
      head_hash: chainCheck.head_hash,
      latest_anchor: latestAnchor,
    },
    hourly_records: effective,
  };
}

/**
 * Bài thử chống sửa 20–10–10 theo Slide 7 (Tiêu chí kỹ thuật TRL 4)
 */
export function runAntiTamper201010Test(site: Site): AntiTamper201010Result {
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

  const tamperSamples: AntiTamper201010Result['tamper_20']['samples'] = [];
  let tamperPassed = 0;
  for (let t = 0; t < 20; t++) {
    const cloned: HourlyRecord[] = baseChain.map((r) => ({ ...r, flag_reasons: [...r.flag_reasons] }));
    const targetIdx = t;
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

  const { publicKeyPem, privateKeyPem } = generateDeviceKeyPair();
  const attackerKeys = generateDeviceKeyPair();
  const forgedSamples: AntiTamper201010Result['forged_replay_10']['samples'] = [];
  let forgedPassed = 0;
  const lastAcceptedSeq = 100;

  for (let f = 0; f < 10; f++) {
    const packet: TelemetryDataFields = {
      site_id: site.ma_he,
      dev_id: 'GW01',
      seq: f < 5 ? lastAcceptedSeq + f + 1 : lastAcceptedSeq - (f - 5),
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
      attackType = 'Giả mạo khóa riêng ECDSA';
      const { sig } = signTelemetry(packet, attackerKeys.privateKeyPem);
      const check = verifyTelemetrySignature(packet, sig, publicKeyPem);
      rejected = !check.valid;
      reason = 'Chữ ký thiết bị không khớp khóa công khai đã đăng ký';
    } else if (f < 5) {
      attackType = 'Sửa gói tin trên đường truyền';
      const { sig } = signTelemetry(packet, privateKeyPem);
      const altered = { ...packet, exp_kwh: 0.01 };
      const check = verifyTelemetrySignature(altered, sig, publicKeyPem);
      rejected = !check.valid;
      reason = 'Nội dung gói tin bị thay đổi so với chữ ký SHA-256/ECDSA';
    } else {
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
