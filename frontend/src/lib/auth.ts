import type { AuthSession, UserRole } from '../types/recx';

const SESSION_KEY = 'recxchange_session_v22';
const LEGACY_SESSION_KEYS = ['recxchange_session_v2', 'recxchange_session'];
const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export interface DemoAccount {
  role: UserRole;
  shortTitle: string;
  email: string;
  password: string;
  full_name: string;
  organization: string;
  tagline: string;
}

export const DEMO_ACCOUNTS: Record<UserRole, DemoAccount> = {
  nha_may: {
    role: 'nha_may',
    shortTitle: 'Nhà máy',
    email: 'nhamay@greenfarm.vn',
    password: 'recxchange2026',
    full_name: 'Nhân viên tuân thủ ESG',
    organization: 'Nhà máy mẫu A · 500 kWp (VSIP 1)',
    tagline: 'Theo dõi điện tự dùng theo giờ, nhập CSV, giải trình cờ lệch & xuất hồ sơ.',
  },
  don_vi_dang_ky: {
    role: 'don_vi_dang_ky',
    shortTitle: 'Đơn vị ĐK',
    email: 'dangky@irec-partner.vn',
    password: 'recxchange2026',
    full_name: 'Chuyên viên Hồ sơ I-REC',
    organization: 'Đơn vị đăng ký I-REC đối tác',
    tagline: 'Rà soát 6 giấy tờ hồ sơ I-REC, kiểm tra chuỗi SHA-256 & tạo link kiểm toán.',
  },
  kiem_toan_vien: {
    role: 'kiem_toan_vien',
    shortTitle: 'Kiểm toán',
    email: 'audit@demo-verify.vn',
    password: 'recxchange2026',
    full_name: 'Kiểm toán viên độc lập',
    organization: 'Đơn vị kiểm toán / Nhãn hàng (Chỉ đọc)',
    tagline: 'Quyền chỉ đọc tuyệt đối, kiểm tra tính toàn vẹn SHA-256 & tải báo cáo Scope 2.',
  },
  quan_tri: {
    role: 'quan_tri',
    shortTitle: 'Quản trị',
    email: 'admin@recxchange.vn',
    password: 'recxchange2026',
    full_name: 'Quản trị viên hệ thống',
    organization: 'Ban kỹ thuật RECxchange · GreenFarm',
    tagline: 'Toàn quyền cấu hình ngưỡng lệch, thử nghiệm chống sửa 20–10–10 & quản trị.',
  },
};

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed?.token && parsed?.role && parsed?.email) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function getAuthToken(): string | null {
  return loadSession()?.token || null;
}

export function saveSession(session: AuthSession) {
  for (const legacy of LEGACY_SESSION_KEYS) localStorage.removeItem(legacy);
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  for (const legacy of LEGACY_SESSION_KEYS) localStorage.removeItem(legacy);
}

export async function loginWithEmailPassword(
  email: string,
  password: string,
  selectedRole: UserRole
): Promise<AuthSession> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  }
  if (!password || password.length < 6) {
    throw new Error('Vui lòng nhập mật khẩu (tối thiểu 6 ký tự).');
  }

  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cleanEmail, password, role: selectedRole }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.');
  }

  const session: AuthSession = {
    token: data.token,
    ...data.session,
  };
  saveSession(session);
  return session;
}
