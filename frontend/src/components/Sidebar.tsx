import {
  BarChart3,
  Clock,
  FileCheck2,
  GitCompareArrows,
  Inbox,
  Lock,
  LogOut,
  Radio,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { translateRoleDesc, translateRoleShort, useI18n } from '../lib/i18n';
import type { AuthSession, DashboardPayload, NavTab, UserRole } from '../types/recx';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  role: UserRole;
  dashboard: DashboardPayload | null;
  session: AuthSession;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  widthPx: number;
}

type NavItemDef = { id: NavTab; labelVi: string; labelEn: string; icon: typeof BarChart3 };

function getNavItemsForRole(role: UserRole): NavItemDef[] {
  if (role === 'quan_tri') {
    return [
      { id: 'overview', labelVi: 'Điều hành', labelEn: 'Operations', icon: BarChart3 },
      { id: 'inbox', labelVi: 'Hộp thư sự cố', labelEn: 'Issue Inbox', icon: Inbox },
      { id: 'tamper', labelVi: 'Nhật ký chống sửa', labelEn: 'Integrity Log', icon: ShieldCheck },
      { id: 'reconciliation', labelVi: 'Đối chiếu nguồn', labelEn: 'Reconciliation', icon: GitCompareArrows },
      { id: 'hourly', labelVi: 'Sản lượng theo giờ', labelEn: 'Hourly Output', icon: Clock },
      { id: 'dossier', labelVi: 'Hồ sơ & báo cáo', labelEn: 'Dossier & Reports', icon: FileCheck2 },
    ];
  }
  if (role === 'kiem_toan_vien' || role === 'don_vi_dang_ky') {
    return [
      { id: 'overview', labelVi: 'Kiểm chứng', labelEn: 'Verification', icon: ShieldCheck },
      { id: 'tamper', labelVi: 'Nhật ký chống sửa', labelEn: 'Integrity Log', icon: BarChart3 },
      { id: 'dossier', labelVi: 'Hồ sơ & báo cáo', labelEn: 'Dossier & Reports', icon: FileCheck2 },
      { id: 'hourly', labelVi: 'Sản lượng theo giờ', labelEn: 'Hourly Output', icon: Clock },
      { id: 'reconciliation', labelVi: 'Đối chiếu nguồn', labelEn: 'Reconciliation', icon: GitCompareArrows },
      { id: 'inbox', labelVi: 'Báo cáo đã gửi', labelEn: 'My Reports', icon: Inbox },
    ];
  }
  // Nhà máy (khách hàng): Vận hành -> Đối chiếu -> Hồ sơ -> Sản lượng -> Nhật ký -> Báo cáo sự cố
  return [
    { id: 'overview', labelVi: 'Tổng quan', labelEn: 'Overview', icon: BarChart3 },
    { id: 'reconciliation', labelVi: 'Đối chiếu nguồn', labelEn: 'Reconciliation', icon: GitCompareArrows },
    { id: 'dossier', labelVi: 'Hồ sơ & báo cáo', labelEn: 'Dossier & Reports', icon: FileCheck2 },
    { id: 'hourly', labelVi: 'Sản lượng theo giờ', labelEn: 'Hourly Output', icon: Clock },
    { id: 'tamper', labelVi: 'Nhật ký chống sửa', labelEn: 'Integrity Log', icon: ShieldCheck },
    { id: 'inbox', labelVi: 'Báo cáo sự cố', labelEn: 'Issue Reports', icon: Inbox },
  ];
}

export function Sidebar({
  activeTab,
  onSelectTab,
  role,
  dashboard,
  session,
  onLogout,
  mobileOpen,
  onCloseMobile,
  widthPx,
}: SidebarProps) {
  const { lang, t } = useI18n();
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const flaggedCount = dashboard?.kpis.gio_bi_gan_co ?? 0;
  const rejectedCount = dashboard?.kpis.ban_ghi_bi_tu_choi ?? 0;
  const openIssuesCount = dashboard?.open_issues_count ?? 0;
  const chainValid = dashboard?.chain_integrity.valid ?? true;
  const navItems = getNavItemsForRole(role);

  useEffect(() => {
    if (!confirmLogoutOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmLogoutOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmLogoutOpen]);

  function handleSelect(tab: NavTab) {
    onSelectTab(tab);
    onCloseMobile();
  }

  function handleConfirmLogout() {
    setConfirmLogoutOpen(false);
    onCloseMobile();
    onLogout();
  }

  const content = (
    <div className="h-full w-full bg-[#265018] text-white flex flex-col select-none overflow-hidden">
      <div className="px-3.5 lg:px-4 py-4 border-b border-[#376A24]/70 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          title={t('Quay về trang Tổng quan', 'Back to Overview')}
          className="flex items-center gap-2.5 lg:gap-3 text-left hover:opacity-90 transition-opacity cursor-pointer min-w-0"
        >
          <img
            src="/greenfarm-logo.jpg"
            alt="GreenFarm Logo"
            className="w-9 h-9 lg:w-10 lg:h-10 rounded-full object-cover bg-white border border-[#8BB861] shrink-0"
          />
          <div className="leading-tight min-w-0">
            <div className="text-[19px] font-bold tracking-tight text-white truncate">
              REC<span className="text-[#F2A922]">x</span>change
            </div>
            <div className="text-[9.5px] uppercase tracking-[0.02em] text-[#B8D49E] font-medium whitespace-nowrap">
              {t('MRV Điện Sạch · GreenFarm', 'Clean Power MRV · GreenFarm')}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[#DCE9CE] hover:text-white rounded-[6px] hover:bg-[#316020] cursor-pointer"
          aria-label={t('Đóng menu', 'Close menu')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-[13.5px] font-medium rounded-[7px] transition-colors cursor-pointer text-left border-l-[3px] ${
                isActive
                  ? 'bg-[#3A6D26] text-white border-[#F2A922]'
                  : 'text-[#DCE9CE] hover:bg-[#316020] hover:text-white border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0 opacity-90" />
                <span className="truncate">{lang === 'en' ? item.labelEn : item.labelVi}</span>
              </span>
              {item.id === 'inbox' && openIssuesCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-[#C8372D] text-white rounded-[4px] tabular-nums shrink-0">
                  {openIssuesCount}
                </span>
              )}
              {item.id === 'reconciliation' && flaggedCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-[#E59A1A] text-[#1D251A] rounded-[4px] tabular-nums shrink-0">
                  {flaggedCount}
                </span>
              )}
              {item.id === 'tamper' && (!chainValid || rejectedCount > 0) && (
                <span
                  className={`px-1.5 py-0.5 text-[11px] font-semibold rounded-[4px] tabular-nums shrink-0 ${
                    !chainValid
                      ? 'bg-[#C8372D] text-white'
                      : 'bg-[#1D3E12] text-[#F2A922] border border-[#4E803A]'
                  }`}
                >
                  {!chainValid ? t('LỖI', 'ERR') : rejectedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 mx-2.5 mb-2.5 rounded-[9px] overflow-hidden border border-[#376A24]/80 bg-[#204514]">
        <div className="px-3.5 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-1 text-[10.5px] uppercase tracking-[0.06em] text-[#B8D49E] font-semibold">
            <span className="inline-flex items-center gap-1 truncate">
              <Lock className="w-3 h-3 text-[#F2A922] shrink-0" />
              <span className="truncate">{t('Phiên xác thực', 'Session')}</span>
            </span>
            <span className="px-1.5 py-0.5 bg-[#17330E] border border-[#457832] rounded-[3px] text-[#F2A922] font-mono shrink-0">
              {translateRoleShort(role, lang)}
            </span>
          </div>
          <div className="text-[12.5px] font-semibold text-white truncate" title={session.full_name}>
            {session.full_name}
          </div>
          <div className="text-[11px] font-mono text-[#B8D49E] truncate" title={session.email}>
            {session.email}
          </div>
          <p className="text-[10.5px] leading-snug text-[#9EC082] line-clamp-2">
            {translateRoleDesc(role, lang)}
          </p>
        </div>

        <div className="px-3.5 py-2.5 border-t border-[#315E20] bg-[#1B3A10] text-[11px] space-y-2">
          <div className="flex items-center justify-between gap-2 text-[#C5DBB0]">
            <span className="flex items-center gap-1.5 truncate">
              <Radio className="w-3.5 h-3.5 text-[#88C74A] shrink-0" />
              <span className="truncate">{t('Cơ sở dữ liệu', 'Database')}</span>
            </span>
            <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-[3px] bg-[#29531A] text-white shrink-0">
              {dashboard?.storage_mode === 'local_demo' ? 'Local Demo' : 'Supabase PG'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setConfirmLogoutOpen(true)}
            className="w-full py-1.5 px-2.5 text-[11.5px] font-semibold bg-[#29531A] hover:bg-[#356922] text-[#F2A922] hover:text-white border border-[#457832] rounded-[6px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('Đăng xuất', 'Sign out')}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        style={{ width: `${widthPx}px` }}
        className="no-print hidden lg:block sticky top-0 h-screen shrink-0"
      >
        {content}
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-[272px]">{content}</div>
        </div>
      )}

      {confirmLogoutOpen && (
        <div
          className="no-print fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmLogoutOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="bg-white border border-[#CFDABC] rounded-[12px] shadow-2xl max-w-sm w-full overflow-hidden text-[#1D251A]"
          >
            <div className="h-1 bg-gradient-to-r from-[#2A581B] via-[#68A82E] to-[#E59A1A]" />
            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#FEF6E4] border border-[#E5C17A] flex items-center justify-center shrink-0">
                  <LogOut className="w-4.5 h-4.5 text-[#C8820E]" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h2
                    id="logout-confirm-title"
                    className="text-[15px] font-bold text-[#142211] leading-snug"
                  >
                    {t('Xác nhận đăng xuất', 'Confirm sign out')}
                  </h2>
                  <p className="text-[12.5px] text-[#556250] leading-relaxed">
                    {lang === 'en' ? (
                      <>
                        Sign out of <strong className="text-[#1D251A]">{session.full_name}</strong>{' '}
                        (<span className="font-mono text-[11.5px] text-[#2A581B]">{session.email}</span>)
                        and return to the home page?
                      </>
                    ) : (
                      <>
                        Bạn có chắc chắn muốn đăng xuất khỏi tài khoản{' '}
                        <strong className="text-[#1D251A]">{session.full_name}</strong> (
                        <span className="font-mono text-[11.5px] text-[#2A581B]">{session.email}</span>)
                        và quay về trang chủ không?
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(false)}
                  className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#F4F7EE] hover:bg-[#E7EFE0] text-[#2A581B] border border-[#CFDABC] rounded-[6px] cursor-pointer transition-colors"
                >
                  {t('Hủy, ở lại', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLogout}
                  className="px-4 py-2 text-[12.5px] font-semibold bg-[#C8372D] hover:bg-[#A8271E] text-white rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {t('Đăng xuất', 'Sign out')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
