import type { AuthSession, UserRole } from '../types/recx';

const SESSION_KEY = 'recxchange_session_v2';

export interface DemoAccount {
  role: UserRole;
  email: string;
  password: string;
  full_name: string;
  organization: string;
  tagline: string;
  permissions: string[];
}

export const DEMO_ACCOUNTS: Record<UserRole, DemoAccount> = {
  nha_may: {
    role: 'nha_may',
    email: 'nhamay@greenfarm.vn',
    password: 'recxchange2026',
    full_name: 'Nhân viên tuân thủ ESG',
    organization: 'Nhà máy mẫu A · 500 kWp (VSIP 1)',
    tagline: 'Theo dõi sản lượng tự dùng theo giờ, đối chiếu 3 nguồn, giải trình cờ lệch & xuất hồ sơ.',
    permissions: [
      'Xem biểu đồ & bảng sản lượng 12 trường theo giờ',
      'Nạp CSV công tơ EVN & giải trình giờ bị gắn cờ',
      'Xuất bộ hồ sơ I-REC & báo cáo Scope 2 (PDF/CSV)',
    ],
  },
  don_vi_dang_ky: {
    role: 'don_vi_dang_ky',
    email: 'dangky@irec-partner.vn',
    password: 'recxchange2026',
    full_name: 'Chuyên viên Hồ sơ I-REC',
    organization: 'Đơn vị đăng ký I-REC đối tác',
    tagline: 'Rà soát danh mục 6 giấy tờ I-REC, kiểm toán chuỗi mã băm SHA-256 & tạo đường dẫn kiểm tra.',
    permissions: [
      'Xem & tải trọn bộ hồ sơ I-REC chuẩn hóa theo kỳ',
      'Kiểm tra toàn vẹn chuỗi SHA-256 & mã băm xác nhận',
      'Tạo đường dẫn chỉ đọc gửi cho bên xác minh độc lập',
    ],
  },
  kiem_toan_vien: {
    role: 'kiem_toan_vien',
    email: 'audit@sgs-verify.vn',
    password: 'recxchange2026',
    full_name: 'Kiểm toán viên độc lập',
    organization: 'Đơn vị kiểm toán / Nhãn hàng quốc tế',
    tagline: 'Truy cập chỉ đọc (Read-only), xác minh dữ liệu gốc không bị sửa lén & tải báo cáo Scope 2.',
    permissions: [
      'Quyền chỉ đọc tuyệt đối — không thể sửa đổi dữ liệu',
      'Chạy công cụ kiểm tra chuỗi SHA-256 trực tiếp',
      'Tải bảng sản lượng theo giờ & báo cáo Scope 2',
    ],
  },
  quan_tri: {
    role: 'quan_tri',
    email: 'admin@recxchange.vn',
    password: 'recxchange2026',
    full_name: 'Nguyễn Quang Tùng',
    organization: 'Quản trị nền tảng RECxchange · GreenFarm',
    tagline: 'Toàn quyền cấu hình ngưỡng lệch, Chế độ Demo "Bật đèn", bài thử 20–10–10 & đặt lại kịch bản.',
    permissions: [
      'Điều chỉnh ngưỡng lệch theo giờ & quản lý thiết bị IoT',
      'Điều khiển Chế độ Demo "Bật đèn" & bài thử 20–10–10',
      'Đặt lại kịch bản demo sạch trên cơ sở dữ liệu',
    ],
  },
};

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed?.role && parsed?.email) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function saveSession(session: AuthSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

/**
 * Hỗ trợ đăng nhập Supabase Auth thật (nếu bạn điền VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY),
 * đồng thời hỗ trợ tài khoản Demo chuẩn theo từng vai trò.
 */
export async function loginWithEmailPassword(
  email: string,
  password: string,
  selectedRole: UserRole
): Promise<AuthSession> {
  const cleanEmail = email.trim().toLowerCase();
  const sbUrl = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const sbAnon = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

  // 1. Thử đăng nhập Supabase Auth thật nếu đã cấu hình biến công khai
  if (sbUrl && sbAnon) {
    try {
      const res = await fetch(`${sbUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: sbAnon,
        },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      if (res.ok) {
        const data = await res.json();
        const session: AuthSession = {
          email: data?.user?.email || cleanEmail,
          full_name: data?.user?.user_metadata?.full_name || DEMO_ACCOUNTS[selectedRole].full_name,
          organization: DEMO_ACCOUNTS[selectedRole].organization,
          role: (data?.user?.user_metadata?.role as UserRole) || selectedRole,
          auth_mode: 'supabase',
          logged_in_at: new Date().toISOString(),
        };
        saveSession(session);
        return session;
      }
    } catch {
      // Fallback xuống kiểm tra tài khoản demo
    }
  }

  // 2. Xác thực tài khoản Demo chuẩn theo 4 vai trò
  const matchedDemo = Object.values(DEMO_ACCOUNTS).find(
    (acc) => acc.email.toLowerCase() === cleanEmail && acc.password === password
  );
  if (matchedDemo) {
    const session: AuthSession = {
      email: matchedDemo.email,
      full_name: matchedDemo.full_name,
      organization: matchedDemo.organization,
      role: matchedDemo.role,
      auth_mode: 'demo',
      logged_in_at: new Date().toISOString(),
    };
    saveSession(session);
    return session;
  }

  // Cho phép bất kỳ email hợp lệ + mật khẩu >= 6 ký tự trong bản demo để BGK test nhanh
  if (cleanEmail.includes('@') && password.length >= 6) {
    const template = DEMO_ACCOUNTS[selectedRole];
    const session: AuthSession = {
      email: cleanEmail,
      full_name: template.full_name,
      organization: template.organization,
      role: selectedRole,
      auth_mode: 'demo',
      logged_in_at: new Date().toISOString(),
    };
    saveSession(session);
    return session;
  }

  throw new Error('Email hoặc mật khẩu không hợp lệ (mật khẩu tối thiểu 6 ký tự, hoặc dùng nút "Vào nhanh Demo").');
}
