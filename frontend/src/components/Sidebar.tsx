import {
  BarChart3,
  Clock,
  FileCheck2,
  GitCompareArrows,
  Lock,
  LogOut,
  Radio,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ROLE_META } from '../lib/format';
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

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof BarChart3 }> = [
  { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
  { id: 'hourly', label: 'Sản lượng theo giờ', icon: Clock },
  { id: 'reconciliation', label: 'Đối chiếu nguồn', icon: GitCompareArrows },
  { id: 'tamper', label: 'Nhật ký chống sửa', icon: ShieldCheck },
  { id: 'dossier', label: 'Hồ sơ & báo cáo', icon: FileCheck2 },
];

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
  const flaggedCount = dashboard?.kpis.gio_bi_gan_co ?? 0;
  const rejectedCount = dashboard?.kpis.ban_ghi_bi_tu_choi ?? 0;
  const chainValid = dashboard?.chain_integrity.valid ?? true;

  function handleSelect(tab: NavTab) {
    onSelectTab(tab);
    onCloseMobile();
  }

  const content = (
    <div className="h-full w-full bg-[#265018] text-white flex flex-col select-none overflow-hidden">
      {/* Đầu sidebar: Nhấn vào Logo quay về Tổng quan */}
      <div className="px-3.5 lg:px-4 py-4 border-b border-[#376A24]/70 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          title="Quay về trang Tổng quan"
          className="flex items-center gap-2.5 lg:gap-3 text-left hover:opacity-90 transition-opacity cursor-pointer min-w-0"
        >
          <img
            src="/greenfarm-logo.jpg"
            alt="Logo GreenFarm"
            className="w-9 h-9 lg:w-10 lg:h-10 rounded-full object-cover bg-white border border-[#8BB861] shrink-0"
          />
          <div className="leading-tight min-w-0">
            <div className="text-[19px] font-bold tracking-tight text-white truncate">
              REC<span className="text-[#F2A922]">x</span>change
            </div>
            <div className="text-[9.5px] uppercase tracking-[0.02em] text-[#B8D49E] font-medium whitespace-nowrap">
              MRV Điện Sạch · GreenFarm
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[#DCE9CE] hover:text-white rounded-[6px] hover:bg-[#316020] cursor-pointer"
          aria-label="Đóng menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 5 mục điều hướng */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
        {NAV_ITEMS.map((item) => {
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
                <span className="truncate">{item.label}</span>
              </span>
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
                  {!chainValid ? 'LỖI' : rejectedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Khối Tài khoản & Vai trò bị KHÓA theo phiên đăng nhập */}
      <div className="shrink-0 mx-2.5 mb-2.5 rounded-[9px] overflow-hidden border border-[#376A24]/80 bg-[#204514]">
        <div className="px-3.5 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-1 text-[10.5px] uppercase tracking-[0.06em] text-[#B8D49E] font-semibold">
            <span className="inline-flex items-center gap-1 truncate">
              <Lock className="w-3 h-3 text-[#F2A922] shrink-0" />
              <span className="truncate">Phiên xác thực</span>
            </span>
            <span className="px-1.5 py-0.5 bg-[#17330E] border border-[#457832] rounded-[3px] text-[#F2A922] font-mono shrink-0">
              {ROLE_META[role].short}
            </span>
          </div>
          <div className="text-[12.5px] font-semibold text-white truncate" title={session.full_name}>
            {session.full_name}
          </div>
          <div className="text-[11px] font-mono text-[#B8D49E] truncate" title={session.email}>
            {session.email}
          </div>
          <p className="text-[10.5px] leading-snug text-[#9EC082] line-clamp-2">
            {ROLE_META[role].desc}
          </p>
        </div>

        <div className="px-3.5 py-2.5 border-t border-[#315E20] bg-[#1B3A10] text-[11px] space-y-2">
          <div className="flex items-center justify-between gap-2 text-[#C5DBB0]">
            <span className="flex items-center gap-1.5 truncate">
              <Radio className="w-3.5 h-3.5 text-[#88C74A] shrink-0" />
              <span className="truncate">Cơ sở dữ liệu</span>
            </span>
            <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-[3px] bg-[#29531A] text-white shrink-0">
              {dashboard?.storage_mode === 'local_demo' ? 'Local Demo' : 'Supabase PG'}
            </span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-1.5 px-2.5 text-[11.5px] font-semibold bg-[#29531A] hover:bg-[#356922] text-[#F2A922] hover:text-white border border-[#457832] rounded-[6px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Đăng xuất</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar cố định với độ rộng kéo chỉnh mượt mà */}
      <aside
        style={{ width: `${widthPx}px` }}
        className="no-print hidden lg:block sticky top-0 h-screen shrink-0"
      >
        {content}
      </aside>

      {/* Mobile / iPad drawer trượt mượt */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-[272px]">{content}</div>
        </div>
      )}
    </>
  );
}
