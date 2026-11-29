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
import { GreenFarmScene } from '../components/GreenFarmScene';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { DEMO_ACCOUNTS, loginWithEmailPassword } from '../lib/auth';
import { translateRoleButton, translateRoleDesc, useI18n } from '../lib/i18n';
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
  const { lang, t } = useI18n();
  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState(DEMO_ACCOUNTS[initialRole].email);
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
      setError(t('Vui lòng nhập email công việc.', 'Please enter your work email.'));
      return;
    }
    if (!password) {
      setError(
        t(
          'Vui lòng nhập mật khẩu hoặc dùng nút "Vào nhanh bản Demo" bên dưới.',
          'Please enter your password or use "Quick Demo Access" below.'
        )
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const session = await loginWithEmailPassword(email, password, role);
      onLoginSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Đăng nhập không thành công.', 'Sign-in failed.')
      );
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
      setError(
        err instanceof Error
          ? err.message
          : t('Không thể vào chế độ Demo.', 'Unable to open Demo mode.')
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full overflow-hidden relative flex items-center justify-center p-4 sm:p-6 bg-[#1C3813]">
      <GreenFarmScene />

      <div className="relative z-10 w-full max-w-[470px] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/55 hover:bg-white/80 backdrop-blur-xl backdrop-saturate-150 border border-white/70 text-[12.5px] font-semibold text-[#16310E] shadow-[0_4px_16px_rgba(14,34,9,0.14),inset_0_1px_0_rgba(255,255,255,0.8)] cursor-pointer transition-all"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('Trang chủ RECxchange', 'Back to RECxchange')}
          </button>

          <LanguageSwitcher variant="glass" compact />
        </div>

        <div className="bg-white/62 backdrop-blur-xl backdrop-saturate-150 border border-white/70 ring-1 ring-[#1D3E12]/10 rounded-[16px] shadow-[0_24px_64px_rgba(12,30,8,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#2A581B] via-[#68A82E] to-[#E59A1A]" />

          <div className="p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-[#2A581B]/15">
              <img
                src="/greenfarm-logo.jpg"
                alt="GreenFarm"
                className="w-11 h-11 rounded-full object-cover border border-white/90 shadow-xs shrink-0"
              />
              <div>
                <h1 className="text-[20px] sm:text-[21px] font-bold tracking-tight text-[#1E4412] leading-tight">
                  REC<span className="text-[#D98B0F]">x</span>change
                </h1>
                <p className="text-[12px] font-medium text-[#2E3E29]">
                  {t(
                    'Đăng nhập hệ thống đo đếm và đối chiếu điện sạch',
                    'Sign in to the clean electricity MRV platform'
                  )}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <p
                  id="login-role-label"
                  className="block text-[12px] font-semibold text-[#152411] mb-1.5"
                >
                  {t('Vai trò đăng nhập', 'Account role')}
                </p>
                <div
                  role="group"
                  aria-labelledby="login-role-label"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
                >
                  {ROLE_ORDER.map((r) => {
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleRoleSelect(r)}
                        className={`py-2 px-2 text-[12px] font-semibold rounded-[8px] border cursor-pointer transition-all ${
                          active
                            ? 'bg-[#2A581B] text-white border-[#1F4413] shadow-sm'
                            : 'bg-white/65 text-[#22341D] border-white/75 hover:bg-white/88'
                        }`}
                      >
                        {translateRoleButton(r, lang)}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] font-medium text-[#2A3B25] leading-snug">
                  {translateRoleDesc(role, lang)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[12px] font-semibold text-[#152411] mb-1.5"
                >
                  {t('Email công việc', 'Work email')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#4A5E44] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.vn"
                    className="w-full pl-9 pr-3 py-2 text-[13px] font-medium text-[#152411] bg-white/76 focus:bg-white/95 border border-white/80 focus:border-[#2A581B] rounded-[8px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[12px] font-semibold text-[#152411] mb-1.5"
                >
                  {t('Mật khẩu', 'Password')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#4A5E44] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('Nhập mật khẩu hoặc chọn Demo', 'Enter password or use Demo')}
                    autoComplete="current-password"
                    className="w-full pl-9 pr-9 py-2 text-[13px] font-medium text-[#152411] placeholder:text-[#54654F] bg-white/76 focus:bg-white/95 border border-white/80 focus:border-[#2A581B] rounded-[8px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4A5E44] hover:text-[#152411] cursor-pointer"
                    aria-label={t('Hiện/ẩn mật khẩu', 'Toggle password visibility')}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-[#FDF0EF]/92 backdrop-blur-sm border border-[#E4A19C] border-l-[3px] border-l-[#C8372D] rounded-[8px] px-3 py-2 text-[12px] font-medium text-[#A8271E]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[8px] shadow-md shadow-[#1D3E12]/25 inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
              >
                {submitting
                  ? t('Đang xác thực...', 'Signing in...')
                  : t('Đăng nhập', 'Sign in')}
                <ArrowRight className="w-4 h-4 text-[#F2A922]" />
              </button>
            </form>

            <div className="pt-4 border-t border-[#2A581B]/15 space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleQuickDemoLogin}
                className="w-full py-2 px-3 text-[12.5px] font-semibold bg-[#FEF6E4]/85 hover:bg-[#FCEAC2]/95 text-[#854D04] border border-[#E59A1A]/85 rounded-[8px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                {t(
                  `Vào nhanh bản Demo (${translateRoleButton(role, 'vi')})`,
                  `Quick Demo Access (${translateRoleButton(role, 'en')})`
                )}
              </button>

              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#2A3B25] bg-white/55 border border-white/70 rounded-[8px] px-3 py-2">
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <KeyRound className="w-3.5 h-3.5 text-[#2A581B]" />
                  {t('Tài khoản mẫu', 'Demo account')}
                </span>
                <span className="font-mono font-semibold text-[#1E4412] truncate">
                  {selectedDemo.email}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white/45 border-t border-white/60 px-5 sm:px-6 py-2.5 flex items-center justify-between text-[11px] font-medium text-[#283923]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2A581B]" />
              {t('Phiên ký số · 4 nhóm quyền', 'Signed session · 4 roles')}
            </span>
            <span className="font-mono font-semibold text-[#1E4412]">v3.7.1</span>
          </div>
        </div>
      </div>
    </div>
  );
}
