import {
  BarChart3,
  Clock,
  FileCheck2,
  GitCompareArrows,
  LogOut,
  Radio,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { ROLE_META } from '../lib/format';
import type { AuthSession, DashboardPayload, NavTab, UserRole } from '../types/recx';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  role: UserRole;
  onChangeRole: (role: UserRole) => void;
  dashboard: DashboardPayload | null;
  session: AuthSession;
  onLogout: () => void;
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
  onChangeRole,
  dashboard,
  session,
  onLogout,
}: SidebarProps) {
  const flaggedCount = dashboard?.kpis.gio_bi_gan_co ?? 0;
  const rejectedCount = dashboard?.kpis.ban_ghi_bi_tu_choi ?? 0;
  const chainValid = dashboard?.chain_integrity.valid ?? true;

  return (
    <aside className="no-print sticky top-0 h-screen w-64 shrink-0 bg-[#265018] text-white flex flex-col border-r border-[#1B3C10] select-none overflow-hidden">
      {/* Đầu sidebar: Nhấn vào Logo quay về Tổng quan */}
      <button
        type="button"
        onClick={() => onSelectTab('overview')}
        title="Quay về trang Tổng quan"
        className="w-full px-4 py-4 border-b border-[#376A24] flex items-center gap-3 text-left hover:bg-[#2F5F1F] transition-colors cursor-pointer shrink-0"
      >
        <img
          src="/greenfarm-logo.jpg"
          alt="Logo GreenFarm"
          className="w-10 h-10 rounded-full object-cover bg-white border border-[#8BB861] shrink-0"
        />
        <div className="leading-tight">
          <div className="text-[20px] font-bold tracking-tight text-white">
            REC<span className="text-[#F2A922]">x</span>change
          </div>
          <div className="text-[10px] uppercase tracking-[0.08em] text-[#B8D49E] font-medium">
            MRV Điện Sạch · GreenFarm
          </div>
        </div>
      </button>

      {/* 5 mục điều hướng (cuộn độc lập nếu màn hình rất thấp) */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-[13.5px] font-medium rounded-[4px] transition-colors cursor-pointer text-left border-l-[3px] ${
                isActive
                  ? 'bg-[#3A6D26] text-white border-[#F2A922]'
                  : 'text-[#DCE9CE] hover:bg-[#316020] hover:text-white border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0 opacity-90" />
                <span>{item.label}</span>
              </span>
              {item.id === 'reconciliation' && flaggedCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-[#E59A1A] text-[#1D251A] rounded-[3px] tabular-nums">
                  {flaggedCount}
                </span>
              )}
              {item.id === 'tamper' && (!chainValid || rejectedCount > 0) && (
                <span
                  className={`px-1.5 py-0.5 text-[11px] font-semibold rounded-[3px] tabular-nums ${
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

      {/* Khối Vai trò truy cập + Trạng thái được CỐ ĐỊNH (Freeze) ở đáy màn hình */}
      <div className="shrink-0 border-t border-[#376A24] bg-[#204514]">
        <div className="px-3 py-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.06em] text-[#B8D49E] font-semibold">
              <UserCog className="w-3.5 h-3.5" />
              Vai trò truy cập (4 nhóm)
            </span>
          </div>
          <select
            value={role}
            onChange={(e) => onChangeRole(e.target.value as UserRole)}
            className="w-full bg-[#17330E] text-white text-[12px] px-2.5 py-1.5 rounded-[4px] border border-[#457832] focus:outline-none focus:border-[#F2A922] cursor-pointer"
          >
            {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].label}
              </option>
            ))}
          </select>
          <p className="text-[10.5px] leading-snug text-[#A9C78E]">{ROLE_META[role].desc}</p>
        </div>

        {/* Trạng thái hạ tầng + Thông tin tài khoản & Đăng xuất */}
        <div className="px-3 py-2.5 border-t border-[#315E20] bg-[#1B3A10] text-[11px] space-y-1.5">
          <div className="flex items-center justify-between text-[#C5DBB0]">
            <span className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#88C74A]" />
              Lưu trữ
            </span>
            <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-[3px] bg-[#29531A] text-white">
              {dashboard?.storage_mode === 'supabase_hybrid' ? 'Supabase PG' : 'Local Demo'}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#C5DBB0] pt-1 border-t border-[#29531A]">
            <span className="truncate max-w-[140px] text-[10.5px]" title={session.email}>
              {session.email}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F2A922] hover:text-white cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              Thoát
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
