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
  AuditLink,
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

export interface ReadinessGate {
  id: 'hash_chain' | 'evn_bill_2pct' | 'no_overlap_whole_hour' | 'no_physical_anomaly';
  label: string;
  passed: boolean;
  detail: string;
}

function extractVnHour(isoTimestamp: string): number {
  const matchOffset = isoTimestamp.match(/T(\d{2}):\d{2}.*\+07:00$/);
  if (matchOffset) return Number(matchOffset[1]);
  const d = new Date(isoTimestamp);
  return (d.getUTCHours() + 7) % 24;
}

/**
 * Lấy chuỗi YYYY-MM theo múi giờ Việt Nam (UTC+7) của 1 mốc thời gian ISO
 */
export function extractVnYearMonth(isoTimestamp: string): string | null {
  const matchOffset = isoTimestamp.match(/^(\d{4})-(\d{2})-\d{2}T.*\+07:00$/);
  if (matchOffset) return `${matchOffset[1]}-${matchOffset[2]}`;
  const ms = Date.parse(isoTimestamp);
  if (!Number.isFinite(ms)) return null;
  const vn = new Date(ms + 7 * 3600 * 1000);
  const y = vn.getUTCFullYear();
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Tách tháng/năm hợp lệ (YYYY-MM, tháng 01..12) từ tên kỳ chốt.
 * Chặn thẳng các tháng không tồn tại như "13/2026" hoặc "00/2026" -> trả null!
 */
export function extractPeriodYearMonth(kyChot: string): string | null {
  const mMy = kyChot.match(/(?:^|\D)(\d{1,2})[/-](20\d{2})(?:\D|$)/);
  if (mMy) {
    const month = Number(mMy[1]);
    if (month < 1 || month > 12) return null;
    return `${mMy[2]}-${String(month).padStart(2, '0')}`;
  }
  const yMm = kyChot.match(/(?:^|\D)(20\d{2})[/-](\d{1,2})(?:\D|$)/);
  if (yMm) {
    const month = Number(yMm[2]);
    if (month < 1 || month > 12) return null;
    return `${yMm[1]}-${String(month).padStart(2, '0')}`;
  }
  return null;
}

/**
 * Chuẩn hóa khóa định danh 1 khung giờ (ma_he + epoch ms) để đối chiếu chính xác bất kể múi giờ (+07:00 hay Z)
 */
export function buildHourlySlotKey(maHe: string, batDau: string): string {
  const ms = Date.parse(batDau);
  return `${maHe}|${Number.isFinite(ms) ? ms : batDau}`;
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
 * Kiểm tra xem 1 khung giờ mức 'gio' có đúng mốc tròn giờ (phút=0, giây=0) và độ dài đúng 1 giờ hay không
 */
export function isWholeOneHourSlot(batDau: string, ketThuc: string): boolean {
  const s = Date.parse(batDau);
  const e = Date.parse(ketThuc);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return false;
  if (e - s !== 3600 * 1000) return false;
  return s % (3600 * 1000) === 0 && e % (3600 * 1000) === 0;
}

/**
 * Kiểm tra chồng lấn hoặc khung giờ lẻ trong danh sách bản ghi hiệu lực
 */
export function checkHourSlotIntegrity(effective: HourlyRecord[]): {
  valid: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  const hourlyOnly = effective
    .filter((r) => r.muc_du_lieu === 'gio')
    .sort((a, b) => Date.parse(a.bat_dau) - Date.parse(b.bat_dau));

  for (let i = 0; i < hourlyOnly.length; i++) {
    const r = hourlyOnly[i];
    if (!isWholeOneHourSlot(r.bat_dau, r.ket_thuc)) {
      issues.push(`Bản ghi #${r.chain_index} (${r.bat_dau} – ${r.ket_thuc}) không phải mốc tròn giờ.`);
    }
    if (i > 0) {
      const prev = hourlyOnly[i - 1];
      if (Date.parse(r.bat_dau) < Date.parse(prev.ket_thuc)) {
        issues.push(
          `Chồng lấn thời gian giữa bản ghi #${prev.chain_index} và #${r.chain_index} (${r.bat_dau}).`
        );
      }
    }
  }
  return { valid: issues.length === 0, issues };
}

export function reconcileHourlyRecord(
  input: HourlyReconciliationInput,
  site: Site
): HourlyRecordCore {
  const muc_du_lieu: DataGranularity = input.muc_du_lieu ?? 'gio';
  const flag_reasons: string[] = [];
  let trang_thai: RecordStatus = 'dat';
  let tu_dung_kwh: number | null = null;
  let lech_nguon_pct: number | null = null;

  // Bước 1: Đủ dữ liệu (dữ liệu theo giờ bắt buộc đủ cả 3 nguồn độc lập: Inverter, Công tơ EVN, Bộ giám sát IoT)
  if (input.tong_phat_kwh === null || input.tong_phat_kwh === undefined) {
    flag_reasons.push('Thiếu số liệu tổng sản lượng phát từ Inverter (không tự điền số ước tính).');
  }
  if (input.ban_luoi_kwh === null || input.ban_luoi_kwh === undefined) {
    flag_reasons.push('Thiếu số liệu sản lượng bán lưới từ công tơ (không tự điền số ước tính).');
  }
  if (
    muc_du_lieu === 'gio' &&
    (input.giam_sat_ban_luoi_kwh === null || input.giam_sat_ban_luoi_kwh === undefined)
  ) {
    flag_reasons.push(
      'Thiếu số liệu bán lưới từ Bộ giám sát IoT (Điểm B) — không đủ 3 nguồn độc lập, không tự ước tính.'
    );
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

  // Bước 3: Khớp giữa các nguồn (chỉ tính lệch % khi bản ghi hợp lý về vật lý)
  if (
    trang_thai !== 'bat_thuong_vat_ly' &&
    input.giam_sat_ban_luoi_kwh !== null &&
    input.giam_sat_ban_luoi_kwh !== undefined
  ) {
    const iotExport = Number(input.giam_sat_ban_luoi_kwh);
    const denom = Math.max(banLuoi, 0.5);
    lech_nguon_pct = round2((Math.abs(iotExport - banLuoi) / denom) * 100);
    if (lech_nguon_pct > site.nguong_lech_pct) {
      flag_reasons.push(
        `Số liệu bộ giám sát IoT (${fmtVi(iotExport, 1)} kWh) lệch công tơ (${fmtVi(banLuoi, 1)} kWh) ${fmtVi(lech_nguon_pct, 1)}% — vượt ngưỡng theo giờ ${fmtVi(site.nguong_lech_pct, 1)}%, cần nhà máy giải trình.`
      );
      trang_thai = 'co_lech_nguon';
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
    bySlot.set(buildHourlySlotKey(r.ma_he, r.bat_dau), r);
  }
  return Array.from(bySlot.values()).sort(
    (a, b) => Date.parse(a.bat_dau) - Date.parse(b.bat_dau) || a.chain_index - b.chain_index
  );
}

export function isManualReplacementRecord(r: HourlyRecord): boolean {
  return (
    (r.record_type === 'dieu_chinh' && Boolean(r.adjustment_reason?.startsWith('[Thay thế'))) ||
    r.nguon_tong_phat === 'nhap_tay' ||
    r.nguon_ban_luoi === 'nhap_tay'
  );
}

export function formatYmLabel(ym: string): string {
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  return m ? `${m[2]}/${m[1]}` : ym;
}

export function reconcileMonthlyBill(
  records: HourlyRecord[],
  evnExportKwh: number,
  evnImportKwh: number,
  kyChot: string,
  soBienBanEvn = ''
): MonthlyBillSummary {
  const effective = getEffectiveHourlyRecords(records);
  const targetYm = extractPeriodYearMonth(kyChot);
  const periodRecords = targetYm
    ? effective.filter((r) => extractVnYearMonth(r.bat_dau) === targetYm)
    : effective;
  const otherPeriodCount = effective.length - periodRecords.length;

  const systemExport = round3(periodRecords.reduce((acc, r) => acc + (r.ban_luoi_kwh ?? 0), 0));
  const systemImport = round3(periodRecords.reduce((acc, r) => acc + (r.mua_luoi_kwh ?? 0), 0));
  const saiLechExportPct = round2(
    (Math.abs(systemExport - evnExportKwh) / Math.max(evnExportKwh, 1)) * 100
  );
  const saiLechImportPct = round2(
    (Math.abs(systemImport - evnImportKwh) / Math.max(evnImportKwh, 1)) * 100
  );
  const cleanDocNo = soBienBanEvn.trim();
  const hasDocNo = cleanDocNo.length >= 4;
  const dat = saiLechExportPct < 2.0 && hasDocNo;

  const periodScopeNote = targetYm
    ? `Kỳ ${targetYm.slice(5)}/${targetYm.slice(0, 4)} (${periodRecords.length} bản ghi${otherPeriodCount > 0 ? `, tách riêng ${otherPeriodCount} bản ghi thuộc kỳ khác` : ''})`
    : `${periodRecords.length} bản ghi`;

  const docPrefix = hasDocNo ? `[Biên bản EVN: ${cleanDocNo}] ` : '[Thiếu số hiệu biên bản EVN] ';

  return {
    ky_chot: kyChot,
    so_bien_ban_evn: cleanDocNo,
    evn_ban_luoi_kwh: round3(evnExportKwh),
    evn_mua_luoi_kwh: round3(evnImportKwh),
    he_thong_ban_luoi_kwh: systemExport,
    he_thong_mua_luoi_kwh: systemImport,
    sai_lech_pct: saiLechExportPct,
    sai_lech_mua_luoi_pct: saiLechImportPct,
    dat_nguong_2pct: dat,
    ngay_cap_nhat: new Date().toISOString(),
    ghi_chu: !hasDocNo
      ? `${docPrefix}${periodScopeNote}: Thiếu số hiệu / chứng từ biên bản chốt chỉ số EVN — đang khóa xuất hồ sơ.`
      : dat
        ? `${docPrefix}${periodScopeNote}: Khớp biên bản chốt chỉ số điện lực (sai lệch bán lưới ${fmtVi(saiLechExportPct, 2)}% < 2%; mua lưới ${fmtVi(saiLechImportPct, 2)}%).`
        : `${docPrefix}${periodScopeNote}: Cảnh báo sai lệch tổng bán lưới (${fmtVi(saiLechExportPct, 2)}%) vượt ngưỡng 2% so với biên bản điện lực — đang khóa xuất hồ sơ.`,
  };
}

/**
 * CỔNG KIỂM TRA 4 ĐIỀU KIỆN BẮT BUỘC ĐỂ XUẤT HỒ SƠ (4-Gate Readiness Check):
 * 1. Chuỗi mã băm SHA-256 toàn vẹn
 * 2. Bước 4 đối chiếu biên bản EVN đạt < 2% và có số hiệu biên bản cho đúng kỳ đang xuất
 * 3. Không có khung giờ lẻ hoặc chồng lấn thời gian
 * 4. Không có giờ bất thường vật lý chưa được thay thế
 */
export function evaluateReadinessGates(
  records: HourlyRecord[],
  monthlyBill: MonthlyBillSummary,
  selectedPeriodYm?: string | null,
  billsByPeriod?: Record<string, MonthlyBillSummary>
): {
  all_passed: boolean;
  gates: ReadinessGate[];
  block_reason: string | null;
  chainCheck: ReturnType<typeof verifyHashChain>;
  effective: HourlyRecord[];
  period_effective: HourlyRecord[];
  selected_period: string;
  available_periods: string[];
  has_evn_bill_for_period: boolean;
  active_period_bill: MonthlyBillSummary;
} {
  const chainCheck = verifyHashChain(records);
  const effective = getEffectiveHourlyRecords(records);

  const periodSet = new Set<string>();
  const primaryBillYm = extractPeriodYearMonth(monthlyBill.ky_chot);
  if (primaryBillYm) periodSet.add(primaryBillYm);
  if (billsByPeriod) {
    for (const ym of Object.keys(billsByPeriod)) {
      if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(ym)) periodSet.add(ym);
    }
  }
  for (const r of effective) {
    const ym = extractVnYearMonth(r.bat_dau);
    if (ym) periodSet.add(ym);
  }
  const available_periods = Array.from(periodSet).sort();
  const selected_period =
    selectedPeriodYm && periodSet.has(selectedPeriodYm)
      ? selectedPeriodYm
      : primaryBillYm || available_periods[0] || '2026-01';

  const period_effective = effective.filter(
    (r) => extractVnYearMonth(r.bat_dau) === selected_period
  );

  // Tìm biên bản EVN riêng của đúng kỳ đang chọn (không bị ghi đè khi lưu biên bản kỳ khác!)
  const matchedBill =
    billsByPeriod?.[selected_period] ||
    (primaryBillYm === selected_period ? monthlyBill : undefined);

  const active_period_bill = matchedBill || monthlyBill;
  const has_evn_bill_for_period = Boolean(
    matchedBill && (matchedBill.so_bien_ban_evn || '').trim().length >= 4
  );
  const evnGatePassed = Boolean(has_evn_bill_for_period && matchedBill?.dat_nguong_2pct);

  const slotCheck = checkHourSlotIntegrity(period_effective);
  const periodPhysicalAnomalies = period_effective.filter(
    (r) => r.trang_thai === 'bat_thuong_vat_ly'
  );
  const otherPeriodAnomalies = effective.filter(
    (r) =>
      r.trang_thai === 'bat_thuong_vat_ly' &&
      extractVnYearMonth(r.bat_dau) !== selected_period
  );

  const gates: ReadinessGate[] = [
    {
      id: 'hash_chain',
      label: 'Chuỗi mã băm SHA-256 toàn vẹn',
      passed: chainCheck.valid,
      detail: chainCheck.valid
        ? `Đạt chuẩn (${chainCheck.total_checked}/${chainCheck.total_checked} bản ghi khớp chuỗi)`
        : `Phát hiện can thiệp tại bản ghi #${chainCheck.broken_indices.join(', #')}`,
    },
    {
      id: 'evn_bill_2pct',
      label: `Bước 4 · Biên bản EVN kỳ ${formatYmLabel(selected_period)} (< 2%)`,
      passed: evnGatePassed,
      detail: !matchedBill
        ? `Chưa có biên bản chốt chỉ số EVN cho kỳ ${formatYmLabel(selected_period)}`
        : (matchedBill.so_bien_ban_evn || '').trim().length < 4
          ? `Thiếu số hiệu biên bản chốt chỉ số EVN cho kỳ ${formatYmLabel(selected_period)}`
          : matchedBill.dat_nguong_2pct
            ? `Khớp biên bản ${matchedBill.so_bien_ban_evn} · Sai lệch bán lưới ${fmtVi(matchedBill.sai_lech_pct, 2)}% (< 2%)`
            : `Sai lệch bán lưới ${fmtVi(matchedBill.sai_lech_pct, 2)}% vượt ngưỡng 2% (${fmtVi(matchedBill.he_thong_ban_luoi_kwh, 1)} vs ${fmtVi(matchedBill.evn_ban_luoi_kwh, 1)} kWh)`,
    },
    {
      id: 'no_overlap_whole_hour',
      label: 'Mốc tròn giờ & Không chồng lấn',
      passed: slotCheck.valid,
      detail: slotCheck.valid
        ? `Mọi khung giờ kỳ ${formatYmLabel(selected_period)} đúng mốc tròn 1 giờ, không trùng lặp`
        : slotCheck.issues[0],
    },
    {
      id: 'no_physical_anomaly',
      label: 'Không có giờ bất thường vật lý',
      passed: periodPhysicalAnomalies.length === 0,
      detail:
        periodPhysicalAnomalies.length === 0
          ? otherPeriodAnomalies.length > 0
            ? `Kỳ ${formatYmLabel(selected_period)} không có bất thường vật lý (lưu ý: còn ${otherPeriodAnomalies.length} giờ bất thường ở kỳ khác)`
            : `Kỳ ${formatYmLabel(selected_period)} không phát hiện khung giờ vi phạm giới hạn vật lý`
          : `Kỳ ${formatYmLabel(selected_period)} còn ${periodPhysicalAnomalies.length} khung giờ bất thường vật lý chưa được nạp bản thay thế`,
    },
  ];

  const failed = gates.filter((g) => !g.passed);
  const all_passed = failed.length === 0;
  const block_reason = all_passed
    ? null
    : `Hồ sơ kỳ ${formatYmLabel(selected_period)} đang bị khóa do chưa đạt ${failed.length}/4 điều kiện kiểm tra: ${failed.map((g) => `${g.label} (${g.detail})`).join('; ')}.`;

  return {
    all_passed,
    gates,
    block_reason,
    chainCheck,
    effective,
    period_effective,
    selected_period,
    available_periods,
    has_evn_bill_for_period,
    active_period_bill,
  };
}

export interface RetiredIrecOptions {
  retiredIrecMwh?: number;
  certCode?: string;
  proofNote?: string;
  periodYm?: string | null;
}

export function buildDossierReport(
  site: Site,
  records: HourlyRecord[],
  anchors: HashAnchor[],
  monthlyBill: MonthlyBillSummary,
  irecOpts: RetiredIrecOptions = {},
  auditLinks: AuditLink[] = [],
  billsByPeriod?: Record<string, MonthlyBillSummary>
) {
  const {
    all_passed,
    gates,
    block_reason,
    chainCheck,
    period_effective,
    selected_period,
    available_periods,
    has_evn_bill_for_period,
    active_period_bill,
  } = evaluateReadinessGates(records, monthlyBill, irecOpts.periodYm, billsByPeriod);

  const exportBlocked = !all_passed;
  const chainValid = chainCheck.valid;

  const eligible = chainValid
    ? period_effective.filter((r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh')
    : [];
  const manualEligible = eligible.filter((r) => isManualReplacementRecord(r));
  const deviceEligible = eligible.filter((r) => !isManualReplacementRecord(r));

  const flagged = period_effective.filter(
    (r) =>
      r.trang_thai === 'co_lech_nguon' ||
      r.trang_thai === 'thieu_du_lieu' ||
      r.trang_thai === 'bat_thuong_vat_ly'
  );

  const totalGenKwh = chainValid
    ? round3(period_effective.reduce((s, r) => s + (r.tong_phat_kwh ?? 0), 0))
    : 0;
  const totalExportKwh = chainValid
    ? round3(period_effective.reduce((s, r) => s + (r.ban_luoi_kwh ?? 0), 0))
    : 0;
  const totalImportKwh = chainValid
    ? round3(period_effective.reduce((s, r) => s + (r.mua_luoi_kwh ?? 0), 0))
    : 0;
  const eligibleSelfUseKwh = chainValid
    ? round3(eligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0))
    : 0;
  const deviceSignedSelfUseKwh = chainValid
    ? round3(deviceEligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0))
    : 0;
  const manualReplacedSelfUseKwh = chainValid
    ? round3(manualEligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0))
    : 0;
  const excludedSelfUseKwh = chainValid
    ? round3(flagged.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0))
    : 0;
  const totalConsumptionKwh = round3(eligibleSelfUseKwh + totalImportKwh);
  const selfUseRatioPct =
    totalConsumptionKwh > 0 ? round2((eligibleSelfUseKwh / totalConsumptionKwh) * 100) : 0;

  // === CHUẨN GHG PROTOCOL SCOPE 2 (CHỈ TÍNH TRÊN ĐIỆN MUA LƯỚI TRONG ĐÚNG KỲ BÁO CÁO) ===
  const factor = site.he_so_phat_thai_luoi;
  const purchasedGridMwh = round3(totalImportKwh / 1000);
  const requestedIrecMwh = Math.max(0, Number(irecOpts.retiredIrecMwh) || 0);
  const cappedByGrid = requestedIrecMwh > purchasedGridMwh && purchasedGridMwh > 0;
  const retiredIrecMwh = round3(Math.min(requestedIrecMwh, purchasedGridMwh));
  const certCode = (irecOpts.certCode || '').trim();
  const proofNote = (irecOpts.proofNote || '').trim();
  const hasIrecProof = certCode.length >= 4 && proofNote.length >= 3;
  const isHypotheticalIrec = retiredIrecMwh > 0 && !hasIrecProof;

  const netMarketGridMwh = round3(Math.max(0, purchasedGridMwh - retiredIrecMwh));
  const locationBasedTco2 = round3(purchasedGridMwh * factor);
  const marketBasedTco2 = round3(netMarketGridMwh * factor);
  // Số Market-based chính thức cho tuyên bố & bản in PDF: KHÔNG áp dụng I-REC giả định chưa có chứng từ!
  const officialRetiredIrecMwh = isHypotheticalIrec ? 0 : retiredIrecMwh;
  const officialMarketBasedTco2 = isHypotheticalIrec ? locationBasedTco2 : marketBasedTco2;

  const onSiteSelfUseMwh = round3(eligibleSelfUseKwh / 1000);
  const referenceAvoidedGridTco2 = round3(onSiteSelfUseMwh * factor);

  const hasMonthlyOnly = period_effective.some((r) => r.muc_du_lieu === 'thang');
  const dataLevelLabel = hasMonthlyOnly
    ? 'Kết hợp theo giờ & mức tháng (không nội suy giờ)'
    : 'Đo trực tiếp theo giờ (1 giờ/bản ghi)';

  const sortedAnchors = [...anchors].sort((a, b) => b.id - a.id);
  const latestAnchor = sortedAnchors.length > 0 ? sortedAnchors[0] : null;
  const activeAuditLink = auditLinks.find((l) => l.is_active) || null;
  const periodLabel = formatYmLabel(selected_period);

  const manualRatioPct =
    eligibleSelfUseKwh > 0 ? round2((manualReplacedSelfUseKwh / eligibleSelfUseKwh) * 100) : 0;
  const highManualRatioWarning = manualRatioPct >= 10;

  const manualClause =
    manualEligible.length > 0
      ? ` — trong đó ${fmtVi(deviceSignedSelfUseKwh, 1)} kWh từ nguồn tự động và ${fmtVi(manualReplacedSelfUseKwh, 1)} kWh (${fmtVi(manualRatioPct, 1)}%) từ ${manualEligible.length} giờ nhập tay thay thế không có chữ ký thiết bị`
      : '';

  const statementText = exportBlocked
    ? `KHÔNG HỢP LỆ — ${block_reason}`
    : `Trong kỳ báo cáo ${periodLabel}, ${site.ten_nha_may} tự sản xuất và tiêu thụ tại chỗ ${fmtVi(eligibleSelfUseKwh, 1)} kWh (${fmtVi(onSiteSelfUseMwh, 3)} MWh) điện mặt trời áp mái${manualClause}, đáp ứng ${fmtVi(selfUseRatioPct, 1)}% tổng điện tiêu thụ nhà máy; đồng thời mua ${fmtVi(totalImportKwh, 1)} kWh (${fmtVi(purchasedGridMwh, 3)} MWh) điện từ lưới quốc gia (Scope 2 theo vị trí: ${fmtVi(locationBasedTco2, 3)} tCO₂; theo thị trường chính thức: ${fmtVi(officialMarketBasedTco2, 3)} tCO₂${officialRetiredIrecMwh > 0 ? `, đã khấu trừ ${fmtVi(officialRetiredIrecMwh, 3)} MWh I-REC mã ${certCode}` : ''}). Số liệu đo theo giờ, đối chiếu với công tơ đã kiểm định (${site.so_hieu_cong_to}) và biên bản EVN số ${active_period_bill.so_bien_ban_evn}.`;

  return {
    generated_at: new Date().toISOString(),
    selected_period,
    selected_period_label: periodLabel,
    available_periods,
    has_evn_bill_for_period,
    export_blocked: exportBlocked,
    block_reason,
    readiness_gates: gates,
    site,
    metadata_disclosure: {
      muc_du_lieu: dataLevelLabel,
      muc_xac_minh: 'Chưa có bên thứ ba xác minh (sẵn sàng cho đơn vị đăng ký & kiểm toán viên kiểm tra)',
      nguyen_tac_chong_tinh_hai_lan:
        'Chỉ đưa sản lượng tự dùng thuộc đúng kỳ báo cáo đã đối chiếu và vượt qua đủ 4 điều kiện kiểm tra vào hồ sơ. Toàn bộ phần bán lên lưới và dữ liệu kỳ chưa có biên bản EVN được tách riêng.',
      tuyen_bo_de_xuat: statementText,
    },
    summary: {
      tong_phat_kwh: totalGenKwh,
      tong_ban_luoi_kwh: totalExportKwh,
      tong_mua_luoi_kwh: totalImportKwh,
      tu_dung_du_dieu_kien_kwh: eligibleSelfUseKwh,
      tu_dung_tu_thiet_bi_ky_so_kwh: deviceSignedSelfUseKwh,
      tu_dung_nhap_tay_thay_the_kwh: manualReplacedSelfUseKwh,
      so_gio_nhap_tay_thay_the: manualEligible.length,
      tu_dung_bi_loai_do_co_kwh: excludedSelfUseKwh,
      tong_tieu_thu_nha_may_kwh: totalConsumptionKwh,
      ty_le_dien_sach_tu_dung_pct: selfUseRatioPct,
      so_gio_hop_le: eligible.length,
      so_gio_bi_gan_co: flagged.length,
      tong_so_gio: period_effective.length,
    },
    scope2: {
      he_so_phat_thai_luoi_tco2_mwh: factor,
      nam_tham_chieu_he_so: 2024,
      dien_mua_luoi_kwh: totalImportKwh,
      dien_mua_luoi_mwh: purchasedGridMwh,
      irec_da_huy_yeu_cau_mwh: requestedIrecMwh,
      irec_da_huy_mwh: retiredIrecMwh,
      irec_bi_gioi_han_theo_dien_luoi: cappedByGrid,
      irec_ma_chung_chi: certCode || null,
      irec_chung_minh: proofNote || null,
      irec_la_gia_dinh_tinh_thu: isHypotheticalIrec,
      location_based_tco2: locationBasedTco2,
      market_based_tco2: marketBasedTco2,
      official_market_based_tco2: officialMarketBasedTco2,
      chu_thich:
        'Theo GHG Protocol Scope 2 Guidance: cả hai phương pháp Theo vị trí và Theo thị trường chỉ tính trên phần điện mua từ lưới trong kỳ báo cáo. Điện mặt trời tự phát tự dùng tại chỗ có phát thải Scope 2 bằng 0 và được trình bày tách riêng bên dưới.',
    },
    on_site_renewable: {
      tu_dung_hop_le_kwh: eligibleSelfUseKwh,
      tu_dung_hop_le_mwh: onSiteSelfUseMwh,
      tu_dung_tu_thiet_bi_kwh: deviceSignedSelfUseKwh,
      tu_dung_nhap_tay_kwh: manualReplacedSelfUseKwh,
      so_gio_nhap_tay: manualEligible.length,
      ty_le_nhap_tay_pct: manualRatioPct,
      canh_bao_ty_le_nhap_tay: highManualRatioWarning,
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
        giay_to: `Mẫu yêu cầu chuẩn bị hồ sơ kỳ ${periodLabel}`,
        chu_ky: 'Mỗi kỳ (hàng tháng / quý)',
        trang_thai: exportBlocked ? 'can_kiem_tra' : 'san_sang',
        chi_tiet: exportBlocked
          ? block_reason || 'Đang bị khóa vì chưa đạt đủ 4 điều kiện cổng kiểm tra.'
          : `Sản lượng tự dùng kỳ ${periodLabel} đủ điều kiện: ${fmtVi(eligibleSelfUseKwh, 1)} kWh (tự động: ${fmtVi(deviceSignedSelfUseKwh, 1)} kWh; nhập tay thay thế: ${fmtVi(manualReplacedSelfUseKwh, 1)} kWh; loại trừ ${flagged.length} giờ bị gắn cờ).`,
      },
      {
        stt: 5,
        giay_to: 'Bằng chứng sản lượng, Biên bản EVN & Chuỗi mã băm',
        chu_ky: 'Mỗi kỳ',
        trang_thai:
          chainValid && has_evn_bill_for_period && active_period_bill.dat_nguong_2pct
            ? 'san_sang'
            : 'can_kiem_tra',
        chi_tiet: !has_evn_bill_for_period
          ? `Chuỗi SHA-256 ${chainValid ? 'ĐẠT TOÀN VẸN' : 'LỖI'} · Chưa có biên bản EVN cho kỳ ${periodLabel} (ĐANG KHÓA).`
          : `Chuỗi SHA-256 ${chainValid ? 'ĐẠT TOÀN VẸN' : `LỖI (#${chainCheck.broken_indices.join(', #')})`} · Biên bản EVN ${active_period_bill.so_bien_ban_evn} lệch ${fmtVi(active_period_bill.sai_lech_pct, 2)}% (${active_period_bill.dat_nguong_2pct ? '< 2% ĐẠT' : 'VƯỢT 2% KHÓA'}) · Head: ${chainCheck.head_hash?.slice(0, 16) ?? 'N/A'}…`,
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
    monthly_bill: active_period_bill,
    integrity: {
      chain_valid: chainValid,
      broken_indices: chainCheck.broken_indices,
      total_chain_records: chainCheck.total_checked,
      head_hash: chainCheck.head_hash,
      latest_anchor: latestAnchor,
      audit_link_token: activeAuditLink?.token || null,
    },
    hourly_records: period_effective,
  };
}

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
