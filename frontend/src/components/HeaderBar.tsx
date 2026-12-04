import {
  Download,
  Inbox,
  Lock,
  Menu,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { translateBlockReason, translateRoleShort, translateSiteName, useI18n } from '../lib/i18n';
import type { DashboardPayload, IssueReportPrefill, UserRole } from '../types/recx';
import { LanguageSwitcher } from './LanguageSwitcher';

interface HeaderBarProps {
  dashboard: DashboardPayload;
  role: UserRole;
  sseConnected: boolean;
  onExportDossier: () => void;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
  onOpenReportModal: (prefill?: IssueReportPrefill) => void;
  onOpenInbox: () => void;
  loading: boolean;
}

export function HeaderBar({
  dashboard,
  role,
  sseConnected,
  onExportDossier,
  onRefresh,
  onOpenMobileMenu,
  onOpenReportModal,
  onOpenInbox,
  loading,
}: HeaderBarProps) {
  const { lang, t } = useI18n();
  const { site, chain_integrity, demo_mode } = dashboard;
  const exportBlocked = dashboard.export_blocked || !chain_integrity.valid;
  const passedGates = (dashboard.readiness_gates || []).filter((g) => g.passed).length;
  const totalGates = (dashboard.readiness_gates || []).length || 4;
  const openIssues = dashboard.open_issues_count ?? 0;

  return (
    <header className="no-print sticky top-0 z-20 bg-white/86 backdrop-blur-md border-b border-[#CFDABC]/75 px-4 sm:px-6 py-3 flex flex-wrap min-[1180px]:flex-nowrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden mt-0.5 p-2 bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border border-[#CFDABC] rounded-[4px] cursor-pointer shrink-0"
          aria-label={t('Mở menu điều hướng', 'Open navigation menu')}
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[16px] sm:text-[18.5px] font-bold tracking-tight text-[#1D251A]">
              {translateSiteName(site.ten_nha_may, lang)} · {site.cong_suat_kwp} kWp
            </h1>
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-[3px] bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC]">
              {site.ma_he}
            </span>
            {demo_mode.enabled && (
              <span
                title={t(
                  'Chế độ Demo phần cứng đang bật — vào tab Sản lượng theo giờ để chạy kịch bản',
                  'Hardware Demo Mode active — open Hourly Output to run test scenarios'
                )}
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
                  {t('SHA-256: Hợp lệ', 'SHA-256: Valid')}
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  {t('SHA-256: Lỗi', 'SHA-256: Error')} (#{chain_integrity.broken_indices.join(', #')})
                </>
              )}
            </span>
          </div>
          <p className="text-[11.5px] sm:text-[12px] text-[#556250] mt-0.5 truncate">
            {t('Nguồn:', 'Sources:')} IoT, Inverter ({site.hang_inverter}),{' '}
            {t('Công tơ EVN', 'EVN Meter')} ({site.so_hieu_cong_to})
            <span className="hidden sm:inline">
              <span className="mx-1.5 text-[#B9C8A5]">|</span>
              {t('Vai trò:', 'Role:')}{' '}
              <strong className="text-[#2A581B]">{translateRoleShort(role, lang)}</strong>
              <span className="mx-1.5 text-[#B9C8A5]">|</span>
              <span className="font-mono text-[11px]">
                {sseConnected ? t('Trực tuyến', 'Online') : t('Đang đồng bộ', 'Syncing')}
              </span>
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <LanguageSwitcher variant="default" compact />

        {role === 'quan_tri' ? (
          <button
            type="button"
            onClick={onOpenInbox}
            title={t('Mở Hộp thư vấn đề', 'Open Issue Inbox')}
            className="px-2.5 sm:px-3 py-2 text-[12px] font-semibold bg-[#F9FAF4] hover:bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Inbox className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('Hộp thư', 'Inbox')}</span>
            {openIssues > 0 && (
              <span className="px-1.5 py-0.2 bg-[#C8372D] text-white text-[10.5px] rounded-[3px] font-mono">
                {openIssues}
              </span>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenReportModal()}
            title={t('Báo vấn đề hoặc đặt câu hỏi cho Quản trị', 'Report issue or question to Admin')}
            className="px-2.5 sm:px-3 py-2 text-[12px] font-semibold bg-[#FEF6E4] hover:bg-[#FCEAC2] text-[#945804] border border-[#E5C17A] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('Báo vấn đề', 'Report issue')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title={t('Tải lại số liệu từ Supabase', 'Reload data from Supabase')}
          className="px-2.5 sm:px-3 py-2 text-[12px] font-medium bg-[#F9FAF4] hover:bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">{t('Làm mới', 'Refresh')}</span>
        </button>

        <button
          type="button"
          onClick={onExportDossier}
          disabled={exportBlocked}
          title={
            exportBlocked
              ? translateBlockReason(dashboard.block_reason, lang)
              : t('Xuất hồ sơ điện sạch', 'Export clean electricity dossier')
          }
          className={`px-3 sm:px-4 py-2 text-[12.5px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 border transition-colors ${
            exportBlocked
              ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C] cursor-not-allowed'
              : 'bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] border-[#C8820E] cursor-pointer'
          }`}
        >
          {exportBlocked ? (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>
                {t('Khóa xuất', 'Locked')} ({passedGates}/{totalGates})
              </span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              <span>{t('Xuất hồ sơ', 'Export')}</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
