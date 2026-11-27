import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { DEMO_ACCOUNTS, loginWithEmailPassword } from '../lib/auth';
import type { AuthSession, UserRole } from '../types/recx';

interface LoginPageProps {
  initialRole: UserRole;
  onLoginSuccess: (session: AuthSession) => void;
  onBackToLanding: () => void;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'nha_may', label: 'Nhà máy xuất khẩu (Nhà máy mẫu A)' },
  { value: 'don_vi_dang_ky', label: 'Đơn vị đăng ký I-REC' },
  { value: 'kiem_toan_vien', label: 'Kiểm toán viên / Nhãn hàng (Chỉ đọc)' },
  { value: 'quan_tri', label: 'Quản trị hệ thống (Demo & Cấu hình)' },
];

export function LoginPage({
  initialRole,
  onLoginSuccess,
  onBackToLanding,
}: LoginPageProps) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState(DEMO_ACCOUNTS[initialRole].email);
  const [password, setPassword] = useState(DEMO_ACCOUNTS[initialRole].password);
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedDemo = DEMO_ACCOUNTS[role];

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    setEmail(DEMO_ACCOUNTS[nextRole].email);
    setPassword(DEMO_ACCOUNTS[nextRole].password);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const session = await loginWithEmailPassword(email, password, role);
      onLoginSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập không thành công.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDemoLogin() {
    setSubmitting(true);
    setError(null);
    try {
      const acc = DEMO_ACCOUNTS[role];
      const session = await loginWithEmailPassword(acc.email, acc.password, role);
      onLoginSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể vào chế độ Demo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-[#17350F]">
      {/* === NỀN ĐỒ HỌA ĐIỆN MẶT TRỜI ÁP MÁI + LƯỚI KỸ THUẬT DỊU MẮT (KHÔNG CHE LẤP FORM) === */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        {/* Lớp chuyển sắc xanh rừng sâu + ánh nắng hổ phách cực dịu ở góc trên */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 82% 14%, rgba(229, 154, 26, 0.22) 0%, rgba(42, 88, 27, 0.12) 34%, rgba(19, 44, 12, 0.96) 78%), linear-gradient(135deg, #16330E 0%, #234B17 52%, #132C0C 100%)',
          }}
        />
        {/* Lưới tọa độ kỹ thuật mảnh */}
        <div className="absolute inset-0 recx-grid-bg opacity-80" />

        {/* Minh họa hình học dãy tấm pin mặt trời áp mái công nghiệp tinh tế ở 2 bên */}
        <svg
          viewBox="0 0 1440 900"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute inset-0 w-full h-full object-cover opacity-[0.22]"
          preserveAspectRatio="xMidYMid slice"
        >
          {/* Đường cong sản lượng bức xạ mặt trời 6h–18h mượt phía nền */}
          <path
            d="M0 720 C 260 720, 420 260, 720 240 C 1020 220, 1180 720, 1440 720"
            stroke="#9FD366"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <path
            d="M0 760 C 280 760, 460 340, 720 325 C 980 310, 1160 760, 1440 760"
            stroke="#E59A1A"
            strokeWidth="1.5"
            strokeOpacity="0.7"
          />
          {/* Các dãy tấm pin áp mái góc nghiêng kỹ thuật ở nửa dưới */}
          <g stroke="#B8D496" strokeWidth="1.2">
            <polygon points="40,860 360,690 520,690 210,860" fill="rgba(104,168,46,0.14)" />
            <line x1="145" y1="805" x2="310" y2="805" />
            <line x1="250" y1="748" x2="415" y2="748" />
            <line x1="200" y1="775" x2="125" y2="860" />
            <line x1="360" y1="690" x2="290" y2="815" />

            <polygon points="920,690 1240,860 1410,860 1080,690" fill="rgba(104,168,46,0.14)" />
            <line x1="1005" y1="735" x2="1165" y2="735" />
            <line x1="1115" y1="795" x2="1280" y2="795" />
            <line x1="1000" y1="690" x2="1325" y2="860" />
          </g>
          {/* Vòng tròn mặt trời kỹ thuật mảnh ở góc trên phải */}
          <circle cx="1220" cy="145" r="76" stroke="#F2A922" strokeWidth="1.2" strokeOpacity="0.45" />
          <circle cx="1220" cy="145" r="118" stroke="#9FD366" strokeWidth="1" strokeDasharray="4 6" strokeOpacity="0.35" />
        </svg>
      </div>

      {/* === KHUNG ĐĂNG NHẬP TRUNG TÂM SẮC NÉT, NỔI BẬT TUYỆT ĐỐI === */}
      <div className="relative z-10 w-full max-w-[460px] space-y-4">
        {/* Nút quay lại Landing Page */}
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#D5E6C4] hover:text-white cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại trang giới thiệu RECxchange
        </button>

        {/* Hộp Login màu trắng tinh khiết, viền sắc nét */}
        <div className="bg-white border border-[#B8D496] rounded-[6px] shadow-2xl overflow-hidden">
          {/* Dải nhấn đầu thẻ */}
          <div className="h-1.5 bg-gradient-to-r from-[#2A581B] via-[#68A82E] to-[#E59A1A]" />

          <div className="p-6 sm:p-7 space-y-5">
            {/* Thương hiệu */}
            <div className="flex items-center gap-3 pb-4 border-b border-[#E5ECD9]">
              <img
                src="/greenfarm-logo.jpg"
                alt="GreenFarm"
                className="w-11 h-11 rounded-full object-cover border border-[#8BB861] shrink-0"
              />
              <div>
                <h1 className="text-[21px] font-bold tracking-tight text-[#2A581B] leading-tight">
                  REC<span className="text-[#E59A1A]">x</span>change
                </h1>
                <p className="text-[12px] text-[#556250]">
                  Đăng nhập cổng đo lường &amp; đối chiếu điện sạch
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Chọn vai trò phân luồng từ Landing Page */}
              <div>
                <label className="block text-[12px] font-semibold text-[#1D251A] mb-1.5">
                  Vai trò truy cập
                </label>
                <select
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-[13px] font-medium bg-[#FAFBF5] text-[#1D251A] border border-[#CFDABC] rounded-[4px] focus:outline-none focus:border-[#2A581B] cursor-pointer"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#556250]">{selectedDemo.tagline}</p>
              </div>

              {/* Email */}
              <div>
                <label className="block text-[12px] font-semibold text-[#1D251A] mb-1.5">
                  Email công việc
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#74836E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.vn"
                    className="w-full pl-9 pr-3 py-2 text-[13px] bg-white border border-[#CFDABC] rounded-[4px] focus:outline-none focus:border-[#2A581B]"
                  />
                </div>
              </div>

              {/* Mật khẩu */}
              <div>
                <label className="block text-[12px] font-semibold text-[#1D251A] mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#74836E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-9 py-2 text-[13px] bg-white border border-[#CFDABC] rounded-[4px] focus:outline-none focus:border-[#2A581B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#74836E] hover:text-[#1D251A] cursor-pointer"
                    aria-label="Hiện/ẩn mật khẩu"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[3px] border-l-[#C8372D] rounded-[4px] px-3 py-2 text-[12px] text-[#A8271E]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                {submitting ? 'Đang xác thực...' : 'Đăng nhập vào bảng điều khiển'}
                <ArrowRight className="w-4 h-4 text-[#F2A922]" />
              </button>
            </form>

            {/* Nút 1 chạm dành cho Ban Giám khảo & demo trực tiếp */}
            <div className="pt-4 border-t border-[#E5ECD9] space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleQuickDemoLogin}
                className="w-full py-2 px-3 text-[12.5px] font-semibold bg-[#FEF6E4] hover:bg-[#FCEAC2] text-[#8E5404] border border-[#E59A1A] rounded-[4px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Zap className="w-3.5 h-3.5" />
                Vào nhanh bản Demo ({selectedDemo.organization})
              </button>

              <div className="flex items-center justify-between text-[11px] text-[#556250] bg-[#FAFBF5] border border-[#E5ECD9] rounded-[4px] px-3 py-2">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#2A581B]" />
                  Tài khoản mẫu đã điền sẵn
                </span>
                <span className="font-mono text-[#2A581B]">{selectedDemo.email}</span>
              </div>
            </div>
          </div>

          <div className="bg-[#F5F8EF] border-t border-[#E5ECD9] px-6 py-2.5 flex items-center justify-between text-[11px] text-[#556250]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2A581B]" />
              Hỗ trợ Supabase Auth &amp; phân quyền 4 nhóm
            </span>
            <span className="font-mono">RECxchange v2.1</span>
          </div>
        </div>
      </div>
    </div>
  );
}
