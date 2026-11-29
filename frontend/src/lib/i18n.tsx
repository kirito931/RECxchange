import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { DossierReport, ReadinessGate, UserRole } from '../types/recx';

export type Lang = 'vi' | 'en';

const STORAGE_KEY = 'recxchange_lang';

function readStoredLang(): Lang {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === 'en' || v === 'vi') return v;
  } catch {
    // ignore storage errors
  }
  return 'vi';
}

interface I18nContextValue {
  lang: Lang;
  isEn: boolean;
  setLang: (next: Lang) => void;
  t: (vi: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'vi',
  isEn: false,
  setLang: () => {},
  t: (vi) => vi,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readStoredLang());

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'vi' || e.newValue === 'en')) {
        setLangState(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const t = useCallback((vi: string, en: string) => (lang === 'en' ? en : vi), [lang]);

  return (
    <I18nContext.Provider value={{ lang, isEn: lang === 'en', setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

// === CÁC HÀM CHUYỂN NGỮ CHUỖI TỪ BACKEND SANG TIẾNG ANH KỸ THUẬT ===

export function translateSiteName(name: string, lang: Lang): string {
  if (lang === 'vi') return name;
  return name.replace('Nhà máy mẫu A', 'Sample Factory A');
}

export function translatePeriodText(text: string, lang: Lang): string {
  if (lang === 'vi') return text;
  return text.replace('Dữ liệu ngày mẫu', 'Sample Day Data');
}

export function translateRoleShort(role: UserRole, lang: Lang): string {
  if (lang === 'vi') {
    const m: Record<UserRole, string> = {
      nha_may: 'Nhà máy',
      don_vi_dang_ky: 'Đơn vị ĐK',
      kiem_toan_vien: 'Chỉ đọc',
      quan_tri: 'Quản trị',
    };
    return m[role];
  }
  const m: Record<UserRole, string> = {
    nha_may: 'Factory',
    don_vi_dang_ky: 'Registrant',
    kiem_toan_vien: 'Read-only',
    quan_tri: 'Admin',
  };
  return m[role];
}

export function translateRoleButton(role: UserRole, lang: Lang): string {
  if (lang === 'vi') {
    const m: Record<UserRole, string> = {
      nha_may: 'Nhà máy',
      don_vi_dang_ky: 'Đơn vị ĐK',
      kiem_toan_vien: 'Kiểm toán',
      quan_tri: 'Quản trị',
    };
    return m[role];
  }
  const m: Record<UserRole, string> = {
    nha_may: 'Factory',
    don_vi_dang_ky: 'Registrant',
    kiem_toan_vien: 'Auditor',
    quan_tri: 'Admin',
  };
  return m[role];
}

export function translateRoleDesc(role: UserRole, lang: Lang): string {
  if (lang === 'vi') {
    const m: Record<UserRole, string> = {
      nha_may: 'Xem sản lượng, nạp CSV, giải trình lệch nguồn và xuất hồ sơ.',
      don_vi_dang_ky: 'Rà soát hồ sơ I-REC, kiểm tra chuỗi SHA-256 và tạo link kiểm toán.',
      kiem_toan_vien: 'Chỉ xem dữ liệu, kiểm tra chuỗi SHA-256 và tải báo cáo.',
      quan_tri: 'Cấu hình ngưỡng lệch, chạy bài thử 20–10–10 và quản trị dữ liệu.',
    };
    return m[role];
  }
  const m: Record<UserRole, string> = {
    nha_may: 'Monitor hourly output, import CSV, explain discrepancies, and export dossiers.',
    don_vi_dang_ky: 'Review I-REC dossier files, verify SHA-256 chain, and create audit links.',
    kiem_toan_vien: 'Read-only access to verify SHA-256 chain and download Scope 2 reports.',
    quan_tri: 'Configure thresholds, run 20–10–10 verification tests, and manage system data.',
  };
  return m[role];
}

export function translateGate(gate: ReadinessGate, lang: Lang): { label: string; detail: string } {
  if (lang === 'vi') return { label: gate.label, detail: gate.detail };

  if (gate.id === 'hash_chain') {
    const okMatch = gate.detail.match(/(\d+\/\d+)/);
    const errMatch = gate.detail.match(/#([\d, #]+)/);
    return {
      label: 'SHA-256 hash chain',
      detail: gate.passed
        ? `${okMatch ? okMatch[1] : 'All'} records verified`
        : `Hash mismatch at #${errMatch ? errMatch[1] : '?'}`,
    };
  }

  if (gate.id === 'evn_bill_2pct') {
    const periodMatch = gate.label.match(/(\d{2}\/\d{4})/);
    const period = periodMatch ? periodMatch[1] : '';
    let detail = gate.detail;
    if (detail.includes('Chưa có biên bản')) {
      detail = `Missing EVN settlement statement for ${period}`;
    } else if (detail.includes('Thiếu số biên bản')) {
      detail = `Missing EVN statement reference for ${period}`;
    } else if (gate.passed) {
      detail = detail.replace('lệch', 'variance');
    } else {
      detail = detail
        .replace('Lệch bán lưới', 'Export variance')
        .replace('vượt ngưỡng', '>');
    }
    return {
      label: `EVN bill ${period} (< 2%)`.trim(),
      detail,
    };
  }

  if (gate.id === 'no_overlap_whole_hour') {
    const periodMatch = gate.detail.match(/(\d{2}\/\d{4})/);
    return {
      label: 'Whole-hour & non-overlapping',
      detail: gate.passed
        ? `Period ${periodMatch ? periodMatch[1] : ''} aligned to 1-hour slots, no overlaps`
        : gate.detail
            .replace('Bản ghi', 'Record')
            .replace('không phải mốc tròn giờ.', 'is not on a whole-hour boundary.')
            .replace('Chồng lấn thời gian giữa bản ghi', 'Time overlap between records')
            .replace('và', 'and'),
    };
  }

  // no_physical_anomaly
  const periodMatch = gate.detail.match(/(\d{2}\/\d{4})/);
  const period = periodMatch ? periodMatch[1] : '';
  const otherMatch = gate.detail.match(/còn (\d+) giờ lỗi ở kỳ khác/);
  const curMatch = gate.detail.match(/còn (\d+) giờ lỗi vật lý/);
  return {
    label: 'Physical bounds',
    detail: gate.passed
      ? otherMatch
        ? `No physical violations in ${period} (${otherMatch[1]} unresolved in another period)`
        : `No physical violations in ${period}`
      : `${curMatch ? curMatch[1] : 'Some'} unreplaced physical violation(s) in ${period}`,
  };
}

export function translateFlagReason(reason: string, lang: Lang): string {
  if (lang === 'vi') return reason;
  return reason
    .replace('Thiếu tổng phát từ Inverter.', 'Missing total generation from Inverter.')
    .replace('Thiếu bán lưới từ công tơ EVN.', 'Missing grid export from EVN meter.')
    .replace('Thiếu bán lưới từ cảm biến IoT (Điểm B).', 'Missing grid export from IoT sensor (Point B).')
    .replace('Chỉ số điện năng âm.', 'Negative energy reading.')
    .replace('Phát điện ngoài giờ nắng', 'Generation outside daylight hours')
    .replace('lúc', 'at')
    .replace('Tổng phát', 'Total generation')
    .replace('vượt công suất lắp đặt', 'exceeds installed capacity')
    .replace('giới hạn', 'limit')
    .replace('kWh/giờ', 'kWh/h')
    .replace('Bán lưới', 'Grid export')
    .replace('lớn hơn tổng phát', 'exceeds total generation')
    .replace('lệch công tơ EVN', 'deviates from EVN meter');
}

export function translateBillNote(note: string, lang: Lang): string {
  if (lang === 'vi') return note;
  return note
    .replace('Biên bản', 'Statement')
    .replace('Thiếu số biên bản EVN', 'Missing EVN statement ref')
    .replace('Kỳ', 'Period')
    .replace('giờ, tách', 'h, excluding')
    .replace('giờ kỳ khác', 'h from other periods')
    .replace('giờ):', 'h):')
    .replace('chưa nhập số biên bản EVN (khóa xuất).', 'missing EVN statement reference (export locked).')
    .replace('lệch bán lưới', 'export variance')
    .replace('mua lưới', 'import')
    .replace('khóa xuất.', 'export locked.');
}

export function translateRejectReason(reason: string | null | undefined, lang: Lang): string {
  if (!reason) return lang === 'en' ? 'Device signature mismatch.' : 'Sai chữ ký thiết bị.';
  if (lang === 'vi') return reason;
  return reason
    .replace('Chữ ký thiết bị không khớp, bản ghi không được ghi vào kho.', 'ECDSA device signature mismatch; packet rejected.')
    .replace('Thiết bị chưa được đăng ký khóa công khai', 'Device public key not registered')
    .replace('Từ chối gói tin trùng lặp / phát lại', 'Rejected duplicate / replay packet')
    .replace('đã tồn tại', 'already exists')
    .replace('Từ chối gói tin phát lại:', 'Rejected replay packet:')
    .replace('nhỏ hơn hoặc bằng', '<=');
}

export function translatePhysicalNote(note: string | null | undefined, lang: Lang): string {
  if (!note) return lang === 'en' ? 'Within physical bounds' : 'Đạt ngưỡng vật lý';
  if (lang === 'vi') return note;
  return note
    .replace('Thông số nằm trong ngưỡng vật lý', 'Within physical bounds')
    .replace('Bỏ qua — thiết bị chưa đăng ký', 'Skipped — unregistered device')
    .replace('Bỏ qua — chữ ký ECDSA không hợp lệ', 'Skipped — invalid ECDSA signature')
    .replace('Bỏ qua — gói bị từ chối chữ ký ECDSA', 'Skipped — rejected signature')
    .replace('Bỏ qua — gói phát lại bị chặn', 'Skipped — replay blocked')
    .replace('Bỏ qua — seq không hợp lệ', 'Skipped — invalid seq')
    .replace('Phát lưới', 'Export')
    .replace('Hợp lệ · Tự dùng', 'Valid · Self-use')
    .replace('Vượt ngưỡng công suất tối đa', 'Exceeds max capacity');
}

export function translateBlockReason(reason: string | null | undefined, lang: Lang): string {
  if (!reason) {
    return lang === 'en'
      ? 'Export locked: readiness checks not yet satisfied.'
      : 'Chưa đạt đủ 4 điều kiện kiểm tra.';
  }
  if (lang === 'vi') return reason;
  return reason
    .replace('Khóa xuất kỳ', 'Export locked for')
    .replace('điều kiện chưa đạt', 'check(s) failed')
    .replace('Chuỗi băm SHA-256:', 'SHA-256 chain:')
    .replace('Sai mã băm tại', 'Hash mismatch at')
    .replace('Biên bản EVN', 'EVN bill')
    .replace('Chưa có biên bản EVN kỳ', 'Missing EVN bill for')
    .replace('Thiếu số biên bản EVN kỳ', 'Missing EVN bill ref for')
    .replace('Lệch bán lưới', 'Export variance')
    .replace('Mốc tròn giờ & không trùng:', 'Whole-hour slots:')
    .replace('Giới hạn vật lý:', 'Physical bounds:')
    .replace('còn', 'has')
    .replace('giờ lỗi vật lý chưa thay thế', 'unreplaced physical violation(s)');
}

export function translateChecklistItem(
  item: DossierReport['irec_checklist'][number],
  lang: Lang
): { giay_to: string; chu_ky: string; chi_tiet: string } {
  if (lang === 'vi') {
    return { giay_to: item.giay_to, chu_ky: item.chu_ky, chi_tiet: item.chi_tiet };
  }
  switch (item.stt) {
    case 1:
      return {
        giay_to: 'Device Registration Form',
        chu_ky: 'Every 5 years',
        chi_tiet: item.chi_tiet
          .replace('Vận hành', 'Commissioned')
          .replace('Công tơ', 'Meter')
          .replace('hạn kiểm định', 'calibration due'),
      };
    case 2:
      return {
        giay_to: 'Owner Authorization Letter',
        chu_ky: 'When registrant ≠ owner',
        chi_tiet: item.chi_tiet
          .replace('Điền sẵn theo', 'Pre-filled for')
          .replace('nhà máy ký đóng dấu.', 'ready for signature & stamp.'),
      };
    case 3:
      return {
        giay_to: 'Device Specification & Funding Classification',
        chu_ky: 'At registration',
        chi_tiet: item.chi_tiet
          .replace('Phân loại:', 'Classification:')
          .replace('Không được hỗ trợ (đối chiếu lại biểu mẫu I-TRACK)', 'Non-supported (verify on I-TRACK form)')
          .replace('Được hỗ trợ', 'Supported')
          .replace('Kèm biên bản nghiệm thu và ảnh hiện trường.', 'Includes commissioning report and site photos.'),
      };
    case 4: {
      const pMatch = item.giay_to.match(/(\d{2}\/\d{4})/);
      return {
        giay_to: `Production Dossier · ${pMatch ? pMatch[1] : ''}`.trim(),
        chu_ky: 'Monthly / Quarterly',
        chi_tiet: item.trang_thai === 'can_kiem_tra'
          ? translateBlockReason(item.chi_tiet, 'en')
          : item.chi_tiet
              .replace('Tự dùng kỳ', 'Eligible self-use')
              .replace('tự động', 'automated')
              .replace('nhập tay', 'manual replacement')
              .replace('loại', 'excluded')
              .replace('giờ gắn cờ', 'flagged h'),
      };
    }
    case 5:
      return {
        giay_to: 'Hourly Output, EVN Bill & SHA-256 Hash Chain',
        chu_ky: 'Per period',
        chi_tiet: item.chi_tiet
          .replace('Hợp lệ', 'Valid')
          .replace('Lỗi', 'Invalid')
          .replace('Chưa có biên bản EVN kỳ', 'Missing EVN bill for')
          .replace('Biên bản', 'EVN bill')
          .replace('lệch', 'variance'),
      };
    default:
      return {
        giay_to: 'Third-Party Verification',
        chu_ky: 'Prior to submission',
        chi_tiet: 'Provides read-only audit link and hash-chain verification tools for registrants/auditors.',
      };
  }
}

export function translateDataLevel(label: string, lang: Lang): string {
  if (lang === 'vi') return label;
  if (label.includes('tháng')) return 'Hourly & monthly records (no hourly interpolation)';
  return 'Direct hourly metering (1 h / record)';
}

export function translateVerificationLevel(label: string, lang: Lang): string {
  if (lang === 'vi') return label;
  return 'Not yet third-party verified (ready for registrant & auditor review)';
}

export function translateDoubleCountNote(note: string, lang: Lang): string {
  if (lang === 'vi') return note;
  return 'Only verified on-site self-consumption passing all 4 checks is included; grid exports and periods without EVN bills are excluded.';
}

export function translateScope2Note(note: string, lang: Lang): string {
  if (lang === 'vi') return note;
  return 'GHG Protocol Scope 2: calculated on grid-purchased electricity only. On-site solar self-consumption has 0 Scope 2 emissions and is reported separately in Part B.';
}

export function translateOnSiteNote(note: string, lang: Lang): string {
  if (lang === 'vi') return note;
  return 'Reference figure (not subtracted from Scope 2): grid emissions avoided by consuming on-site solar instead of grid power.';
}

export function buildLocalizedStatement(dossier: DossierReport, lang: Lang): string {
  if (lang === 'vi') return dossier.metadata_disclosure.tuyen_bo_de_xuat;
  if (dossier.export_blocked) {
    return `INVALID — ${translateBlockReason(dossier.block_reason, 'en')}`;
  }
  const fmt = (n: number, d = 1) =>
    n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });
  const manual =
    dossier.on_site_renewable.so_gio_nhap_tay > 0
      ? ` (${fmt(dossier.on_site_renewable.tu_dung_tu_thiet_bi_kwh, 1)} kWh automated; ${fmt(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1)} kWh / ${fmt(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1)}% from ${dossier.on_site_renewable.so_gio_nhap_tay} manual replacement hour(s) without device signature)`
      : '';
  const officialRetired = dossier.scope2.irec_la_gia_dinh_tinh_thu
    ? 0
    : dossier.scope2.irec_da_huy_mwh;
  const officialMarket =
    dossier.scope2.official_market_based_tco2 ??
    (dossier.scope2.irec_la_gia_dinh_tinh_thu
      ? dossier.scope2.location_based_tco2
      : dossier.scope2.market_based_tco2);
  const irecPart =
    officialRetired > 0
      ? `, applying ${fmt(officialRetired, 3)} MWh retired I-REC (${dossier.scope2.irec_ma_chung_chi})`
      : '';
  return `During reporting period ${dossier.selected_period_label}, ${translateSiteName(dossier.site.ten_nha_may, 'en')} generated and self-consumed on-site ${fmt(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1)} kWh (${fmt(dossier.on_site_renewable.tu_dung_hop_le_mwh, 3)} MWh) of rooftop solar electricity${manual}, supplying ${fmt(dossier.summary.ty_le_dien_sach_tu_dung_pct, 1)}% of total facility electricity use; and purchased ${fmt(dossier.scope2.dien_mua_luoi_kwh, 1)} kWh (${fmt(dossier.scope2.dien_mua_luoi_mwh, 3)} MWh) from the national grid (Scope 2 location-based: ${fmt(dossier.scope2.location_based_tco2, 3)} tCO₂; official market-based: ${fmt(officialMarket, 3)} tCO₂${irecPart}). Data metered hourly and reconciled against calibrated utility meter (${dossier.site.so_hieu_cong_to}) and EVN statement ${dossier.monthly_bill.so_bien_ban_evn}.`;
}
