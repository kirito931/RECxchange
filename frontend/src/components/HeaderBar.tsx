import { Download, Lock, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ROLE_META } from '../lib/format';
import type { DashboardPayload, UserRole } from '../types/recx';

interface HeaderBarProps {
  dashboard: DashboardPayload;
  role: UserRole;
  sseConnected: boolean;
  onExportDossier: () => void;
  onRefresh: () => void;
  loading: boolean;
}

export function HeaderBar({
  dashboard,
  role,
  sseConnected,
  onExportDossier,
  onRefresh,
  loading,
}: HeaderBarProps) {
  const { site, chain_integrity, demo_mode } = dashboard;
  const exportBlocked = !chain_integrity.valid;

  return (
    <header className="no-print sticky top-0 z-20 bg-white border-b border-[#CFDABC] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-[19px] font-bold tracking-tight text-[#1D251A]">
            {site.ten_nha_may} · Hệ áp mái {site.cong_suat_kwp} kWp
          </h1>
          <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-[3px] bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC]">
            {site.ma_he}
          </span>
          {demo_mode.enabled && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[3px] bg-[#FEF6E4] text-[#9E6005] border border-[#E59A1A] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E59A1A] animate-pulse" />
              DEMO BẬT ĐÈN (5s)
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
                <ShieldCheck className="w-3.5 h-3.5" />
                Chuỗi SHA-256: Đạt chuẩn
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5" />
                CẢNH BÁO: Chuỗi bị can thiệp (#{chain_integrity.broken_indices.join(', #')})
              </>
            )}
          </span>
        </div>
        <p className="text-[12.5px] text-[#556250] mt-0.5">
          Ngày 15/01/2027 · Nguồn: bộ giám sát IoT, inverter ({site.hang_inverter}), công tơ điện lực ({site.so_hieu_cong_to})
          <span className="mx-2 text-[#B9C8A5]">|</span>
          <span>
            Vai trò: <strong className="text-[#2A581B]">{ROLE_META[role].short}</strong>
          </span>
          <span className="mx-2 text-[#B9C8A5]">|</span>
          <span className="font-mono text-[11.5px]">
            {sseConnected ? 'Trực tuyến' : 'Đang đồng bộ'}
          </span>
        </p>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          onClick={onRefresh}
          disabled={loading}
          title="Tải lại số liệu từ cơ sở dữ liệu"
          className="px-3 py-2 text-[12.5px] font-medium bg-[#F9FAF4] hover:bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>

        <button
          onClick={onExportDossier}
          disabled={exportBlocked}
          title={
            exportBlocked
              ? 'Đang khóa xuất hồ sơ do phát hiện can thiệp chuỗi mã băm SHA-256'
              : 'Xuất Hồ sơ điện sạch (PDF)'
          }
          className={`px-4 py-2 text-[13px] font-semibold rounded-[4px] inline-flex items-center gap-2 border transition-colors ${
            exportBlocked
              ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C] cursor-not-allowed'
              : 'bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] border-[#C8820E] cursor-pointer'
          }`}
        >
          {exportBlocked ? (
            <>
              <Lock className="w-4 h-4" />
              Khóa xuất · Chuỗi lỗi
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Xuất hồ sơ điện sạch
            </>
          )}
        </button>
      </div>
    </header>
  );
}
