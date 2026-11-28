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

const ROLE_ORDER: UserRole[] = ['nha_may', 'don_vi_dang_ky', 'kiem_toan_vien', 'quan_tri'];

export function LoginPage({
  initialRole,
  onLoginSuccess,
  onBackToLanding,
}: LoginPageProps) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState(DEMO_ACCOUNTS[initialRole].email);
  // Không tự điền sẵn mật khẩu lên giao diện để tránh lộ mật khẩu Quản trị khi trình chiếu
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedDemo = DEMO_ACCOUNTS[role];

  function handleRoleSelect(nextRole: UserRole) {
    setRole(nextRole);
    setEmail(DEMO_ACCOUNTS[nextRole].email);
    setPassword('');
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      setError('Vui lòng nhập email công việc.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu (hoặc bấm nút "Vào nhanh bản Demo" bên dưới).');
      return;
    }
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
    <div className="min-h-screen w-full overflow-hidden relative flex items-center justify-center p-4 sm:p-6 bg-[#132B0C]">
      {/* Nền Spline trượt mượt tốc độ vừa phải (3 dải sóng spline + ánh sáng dịu lướt liên tục) */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 80% 16%, rgba(229, 154, 26, 0.20) 0%, rgba(42, 88, 27, 0.25) 38%, rgba(16, 38, 10, 0.96) 78%), linear-gradient(135deg, #132C0C 0%, #1F4514 52%, #10240A 100%)',
          }}
        />
        <div className="absolute inset-0 recx-grid-bg opacity-65" />

        {/* Hai khối sáng mềm trôi chậm */}
        <div
          className="recx-orb-1 absolute -top-24 right-[10%] w-[420px] h-[420px] rounded-full blur-3xl opacity-30"
          style={{
            background:
              'radial-gradient(circle, rgba(242,169,34,0.55) 0%, rgba(104,168,46,0.22) 55%, transparent 75%)',
          }}
        />
        <div
          className="recx-orb-2 absolute -bottom-28 left-[8%] w-[460px] h-[460px] rounded-full blur-3xl opacity-30"
          style={{
            background:
              'radial-gradient(circle, rgba(104,168,46,0.6) 0%, rgba(42,88,27,0.25) 55%, transparent 75%)',
          }}
        />

        {/* Dải Spline 1 (trượt trái tốc độ 28s) */}
        <div className="recx-spline-track-1 absolute inset-y-0 left-0 flex w-[200%] opacity-45">
          {[0, 1].map((idx) => (
            <svg
              key={`sp1-${idx}`}
              viewBox="0 0 1440 900"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-1/2 h-full shrink-0"
              preserveAspectRatio="none"
            >
              <path
                d="M0 560 C 240 360, 480 740, 720 560 C 960 380, 1200 740, 1440 560"
                stroke="url(#sp1Grad)"
                strokeWidth="3"
              />
              <path
                d="M0 600 C 240 400, 480 780, 720 600 C 960 420, 1200 780, 1440 600 L 1440 900 L 0 900 Z"
                fill="url(#sp1Fill)"
              />
              <defs>
                <linearGradient id="sp1Grad" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#8CC63F" stopOpacity="0.3" />
                  <stop offset="50%" stopColor="#F2A922" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#8CC63F" stopOpacity="0.3" />
                </linearGradient>
                <linearGradient id="sp1Fill" x1="720" y1="420" x2="720" y2="900" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#68A82E" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#132B0C" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
          ))}
        </div>

        {/* Dải Spline 2 (trượt phải ngược chiều chậm 36s tạo chiều sâu mượt mà) */}
        <div className="recx-spline-track-2 absolute inset-y-0 left-0 flex w-[200%] opacity-40">
          {[0, 1].map((idx) => (
            <svg
              key={`sp2-${idx}`}
              viewBox="0 0 1440 900"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-1/2 h-full shrink-0"
              preserveAspectRatio="none"
            >
              <path
                d="M0 320 C 300 480, 540 160, 720 320 C 900 480, 1140 160, 1440 320"
                stroke="url(#sp2Grad)"
                strokeWidth="2.2"
                strokeDasharray="10 8"
              />
              <path
                d="M0 365 C 300 525, 540 205, 720 365 C 900 525, 1140 205, 1440 365"
                stroke="#9FD366"
                strokeOpacity="0.32"
                strokeWidth="1.4"
              />
              <defs>
                <linearGradient id="sp2Grad" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#A9DC76" stopOpacity="0.25" />
                  <stop offset="50%" stopColor="#A9DC76" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#A9DC76" stopOpacity="0.25" />
                </linearGradient>
              </defs>
            </svg>
          ))}
        </div>

        {/* Dải Spline 3 (dải ánh vàng năng lượng mặt trời trượt êm 22s) */}
        <div className="recx-spline-track-3 absolute inset-y-0 left-0 flex w-[200%] opacity-35">
          {[0, 1].map((idx) => (
            <svg
              key={`sp3-${idx}`}
              viewBox="0 0 1440 900"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-1/2 h-full shrink-0"
              preserveAspectRatio="none"
            >
              <path
                d="M0 700 C 360 590, 540 810, 720 700 C 900 590, 1080 810, 1440 700"
                stroke="#F2A922"
                strokeWidth="2"
                strokeOpacity="0.65"
              />
              <path
                d="M0 735 C 360 625, 540 845, 720 735 C 900 625, 1080 845, 1440 735"
                stroke="#68A82E"
                strokeWidth="1.5"
                strokeOpacity="0.55"
              />
            </svg>
          ))}
        </div>
      </div>

      {/* Hộp Đăng nhập trung tâm */}
      <div className="relative z-10 w-full max-w-[470px] space-y-3.5">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#D5E6C4] hover:text-white cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại trang giới thiệu RECxchange
        </button>

        <div className="bg-white/96 backdrop-blur-md border border-[#B8D496]/80 rounded-[10px] shadow-[0_24px_60px_rgba(7,19,5,0.45)] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#2A581B] via-[#68A82E] to-[#E59A1A]" />

          <div className="p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-[#E5ECD9]">
              <img
                src="/greenfarm-logo.jpg"
                alt="GreenFarm"
                className="w-11 h-11 rounded-full object-cover border border-[#8BB861] shrink-0"
              />
              <div>
                <h1 className="text-[20px] sm:text-[21px] font-bold tracking-tight text-[#2A581B] leading-tight">
                  REC<span className="text-[#E59A1A]">x</span>change
                </h1>
                <p className="text-[12px] text-[#556250]">
                  Chọn vai trò &amp; đăng nhập cổng đối chiếu điện sạch
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Bộ chọn 4 vai trò nằm gọn gàng bên trong trang Đăng nhập */}
              <div>
                <label className="block text-[12px] font-semibold text-[#1D251A] mb-1.5">
                  Chọn vai trò đăng nhập (khóa quyền theo tài khoản)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {ROLE_ORDER.map((r) => {
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleRoleSelect(r)}
                        className={`py-2 px-2 text-[12px] font-semibold rounded-[6px] border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#2A581B] text-white border-[#1F4413]'
                            : 'bg-[#FAFBF5] text-[#354430] border-[#CFDABC] hover:bg-[#EEF4E4]'
                        }`}
                      >
                        {DEMO_ACCOUNTS[r].shortTitle}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-[#556250] leading-snug">
                  {selectedDemo.tagline}
                </p>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#1D251A] mb-1.5">
                  Email công việc
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#74836E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.vn"
                    className="w-full pl-9 pr-3 py-2 text-[13px] bg-white border border-[#CFDABC] rounded-[6px] focus:outline-none focus:border-[#2A581B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#1D251A] mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#74836E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu hoặc bấm Vào nhanh bản Demo"
                    autoComplete="current-password"
                    className="w-full pl-9 pr-9 py-2 text-[13px] bg-white border border-[#CFDABC] rounded-[6px] focus:outline-none focus:border-[#2A581B]"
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
                <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[3px] border-l-[#C8372D] rounded-[6px] px-3 py-2 text-[12px] text-[#A8271E]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[6px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                {submitting ? 'Đang xác thực...' : 'Đăng nhập vào bảng điều khiển'}
                <ArrowRight className="w-4 h-4 text-[#F2A922]" />
              </button>
            </form>

            <div className="pt-4 border-t border-[#E5ECD9] space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleQuickDemoLogin}
                className="w-full py-2 px-3 text-[12.5px] font-semibold bg-[#FEF6E4] hover:bg-[#FCEAC2] text-[#8E5404] border border-[#E59A1A] rounded-[6px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                Vào nhanh bản Demo ({selectedDemo.shortTitle})
              </button>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#556250] bg-[#FAFBF5] border border-[#E5ECD9] rounded-[6px] px-3 py-2">
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <KeyRound className="w-3.5 h-3.5 text-[#2A581B]" />
                  Tài khoản mẫu
                </span>
                <span className="font-mono text-[#2A581B] truncate">{selectedDemo.email}</span>
              </div>
            </div>
          </div>

          <div className="bg-[#F5F8EF] border-t border-[#E5ECD9] px-5 sm:px-6 py-2.5 flex items-center justify-between text-[11px] text-[#556250]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2A581B]" />
              Xác thực phiên ký số · Phân quyền 4 nhóm
            </span>
            <span className="font-mono font-semibold text-[#2A581B]">v2.6</span>
          </div>
        </div>
      </div>
    </div>
  );
}
