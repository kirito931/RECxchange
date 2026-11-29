import type { HourlyRecord, UserRole } from '../types/recx';
import type { Lang } from './i18n';

export function formatNum(
  n: number | null | undefined,
  maxDecimals = 1,
  lang: Lang = 'vi'
): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return n.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

function toUtc7Date(iso: string): Date | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + 7 * 60 * 60 * 1000);
}

export function formatDateVn(iso: string): string {
  const vn = toUtc7Date(iso);
  if (vn) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()}`;
  }
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function formatHourLabel(iso: string): string {
  const vn = toUtc7Date(iso);
  if (vn) return `${vn.getUTCHours()}h`;
  const m = iso.match(/T(\d{2}):/);
  return m ? `${Number(m[1])}h` : iso;
}

export function formatHourRange(startIso: string, endIso: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtHm = (iso: string) => {
    const vn = toUtc7Date(iso);
    if (vn) return `${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())}`;
    return iso.match(/T(\d{2}:\d{2})/)?.[1] || iso;
  };
  return `${fmtHm(startIso)} – ${fmtHm(endIso)}`;
}

export function formatTimeShort(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function formatDateTimeVn(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
  } catch {
    return iso;
  }
}

export function isManualReplacement(r: HourlyRecord): boolean {
  return (
    (r.record_type === 'dieu_chinh' && Boolean(r.adjustment_reason?.startsWith('[Thay thế'))) ||
    r.nguon_tong_phat === 'nhap_tay' ||
    r.nguon_ban_luoi === 'nhap_tay'
  );
}

export function recordStatusDisplay(
  r: HourlyRecord,
  lang: Lang = 'vi'
): { label: string; badgeClass: string } {
  if (isManualReplacement(r)) {
    return {
      label: lang === 'en' ? 'Manual replacement' : 'Nhập tay thay thế',
      badgeClass: 'bg-[#FFF3DA] text-[#8A5004] border-[#E5B85B]',
    };
  }
  return statusMeta(r.trang_thai, lang);
}

export function statusMeta(
  status: HourlyRecord['trang_thai'],
  lang: Lang = 'vi'
): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'dat':
      return {
        label: lang === 'en' ? '3-source match' : 'Khớp 3 nguồn',
        badgeClass: 'bg-[#E9F3DC] text-[#2A581B] border-[#B8D496]',
      };
    case 'da_giai_trinh':
      return {
        label: lang === 'en' ? 'Explained' : 'Đã giải trình',
        badgeClass: 'bg-[#E3F1E8] text-[#1E5631] border-[#9EC8AE]',
      };
    case 'co_lech_nguon':
      return {
        label: lang === 'en' ? 'Source mismatch' : 'Lệch nguồn',
        badgeClass: 'bg-[#FEF6E4] text-[#9E6005] border-[#E8B85B]',
      };
    case 'thieu_du_lieu':
      return {
        label: lang === 'en' ? 'Missing data' : 'Thiếu dữ liệu',
        badgeClass: 'bg-[#F4F5F0] text-[#556250] border-[#C5CEBC]',
      };
    case 'bat_thuong_vat_ly':
      return {
        label: lang === 'en' ? 'Physical error' : 'Lỗi vật lý',
        badgeClass: 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]',
      };
  }
}

export const ROLE_META: Record<
  UserRole,
  { label: string; short: string; desc: string; canEdit: boolean }
> = {
  nha_may: {
    label: 'Nhà máy mẫu A',
    short: 'Nhà máy',
    desc: 'Xem sản lượng, nhập CSV, giải trình lệch nguồn, xuất hồ sơ',
    canEdit: true,
  },
  don_vi_dang_ky: {
    label: 'Đơn vị đăng ký I-REC',
    short: 'Đơn vị ĐK',
    desc: 'Kiểm tra hồ sơ I-REC, chuỗi băm SHA-256, tạo link kiểm toán',
    canEdit: false,
  },
  kiem_toan_vien: {
    label: 'Kiểm toán viên / Nhãn hàng',
    short: 'Chỉ đọc',
    desc: 'Chỉ xem dữ liệu, kiểm tra chuỗi SHA-256, tải báo cáo',
    canEdit: false,
  },
  quan_tri: {
    label: 'Quản trị hệ thống',
    short: 'Quản trị',
    desc: 'Cấu hình ngưỡng lệch, chạy bài thử 20–10–10, quản trị hệ thống',
    canEdit: true,
  },
};
