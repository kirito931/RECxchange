import { Download, Lock, Menu, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ROLE_META } from '../lib/format';
import type { DashboardPayload, UserRole } from '../types/recx';

interface HeaderBarProps {
  dashboard: DashboardPayload;
  role: UserRole;
  sseConnected: boolean;
  onExportDossier: () => void;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
  loading: boolean;
}

export function HeaderBar({
  dashboard,
  role,
  sseConnected,
  onExportDossier,
  onRefresh,
  onOpenMobileMenu,
  loading,
}: HeaderBarProps) {
  const { site, chain_integrity, demo_mode } = dashboard;
  const exportBlocked = dashboard.export_blocked || !chain_integrity.valid;
  const passedGates = (dashboard.readiness_gates || []).filter((g) => g.passed).length;
  const totalGates = (dashboard.readiness_gates || []).length || 4;

  return (
    <header className="no-print sticky top-0 z-20 bg-white/86 backdrop-blur-md border-b border-[#CFDABC]/75 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden mt-0.5 p-2 bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border border-[#CFDABC] rounded-[4px] cursor-pointer shrink-0"
          aria-label="Mở menu điều hướng"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[16px] sm:text-[18.5px] font-bold tracking-tight text-[#1D251A]">
              {site.ten_nha_may} · {site.cong_suat_kwp} kWp
            </h1>
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-[3px] bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC]">
              {site.ma_he}
            </span>
            {demo_mode.enabled && (
              <span
                title="Chế độ Demo phần cứng đang bật — vào tab Sản lượng theo giờ để phát gói tự động hoặc chạy kịch bản"
                className="text-[10.5px] font-semibold px-2 py-0.5 rounded-[3px] bg-[#FEF6E4] text-[#9E6005] border border-[#E59A1A] flex items-center gap-1"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#E59A1A]" />
                DEMO MODE
              </span>
            )}
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-[3px] border inline-flex items-center gap-1 ${
                chain_integrity.valid
                  ? 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
                  : 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
              }`}
            >
              {chain_integrity.valid ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  SHA-256: Đạt chuẩn
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  Chuỗi lỗi (#{chain_integrity.broken_indices.join(', #')})
                </>
              )}
            </span>
          </div>
          <p className="text-[11.5px] sm:text-[12px] text-[#556250] mt-0.5 truncate">
            Nguồn: IoT, Inverter ({site.hang_inverter}), Công tơ EVN ({site.so_hieu_cong_to})
            <span className="hidden sm:inline">
              <span className="mx-1.5 text-[#B9C8A5]">|</span>
              Vai trò: <strong className="text-[#2A581B]">{ROLE_META[role].short}</strong>
              <span className="mx-1.5 text-[#B9C8A5]">|</span>
              <span className="font-mono text-[11px]">
                {sseConnected ? 'Trực tuyến' : 'Đang đồng bộ'}
              </span>
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Tải lại số liệu từ Supabase"
          className="px-2.5 sm:px-3 py-2 text-[12px] font-medium bg-[#F9FAF4] hover:bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Làm mới</span>
        </button>

        <button
          type="button"
          onClick={onExportDossier}
          disabled={exportBlocked}
          title={exportBlocked ? dashboard.block_reason || 'Chưa đạt đủ 4 điều kiện cổng kiểm tra' : 'Xuất hồ sơ điện sạch'}
          className={`px-3 sm:px-4 py-2 text-[12.5px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 border transition-colors ${
            exportBlocked
              ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C] cursor-not-allowed'
              : 'bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] border-[#C8820E] cursor-pointer'
          }`}
        >
          {exportBlocked ? (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>Khóa xuất ({passedGates}/{totalGates})</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              <span>Xuất hồ sơ</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
