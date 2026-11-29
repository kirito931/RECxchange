import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Inbox,
  MessageSquarePlus,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import {
  formatDateTimeVn,
  formatDateVn,
  formatHourRange,
  formatNum,
  isManualReplacement,
  recordStatusDisplay,
} from '../lib/format';
import {
  translateBlockReason,
  translateGate,
  translateSiteName,
  useI18n,
  type Lang,
} from '../lib/i18n';
import type {
  DashboardPayload,
  IssueReportPrefill,
  NavTab,
  UserRole,
} from '../types/recx';

export function getIotGatewayStatus(dashboard: DashboardPayload, lang: Lang): {
  live: boolean;
  label: string;
  detail: string;
  channel: string;
} {
  const dev = dashboard.devices[0];
  const latestAccepted = dashboard.raw_telemetry_logs.find(
    (l) => l.verification_status === 'accepted'
  );
  const lastSeenIso = latestAccepted?.server_received_at || dev?.last_seen_at || null;
  const lastSeenMs = lastSeenIso ? Date.parse(lastSeenIso) : NaN;
  const ageMs = Number.isFinite(lastSeenMs) ? Date.now() - lastSeenMs : Infinity;
  const isDemo = dashboard.demo_mode.enabled;
  const isFreshLive =
    !isDemo &&
    ageMs >= 0 &&
    ageMs <= 15 * 60 * 1000 &&
    latestAccepted?.transport !== 'simulator';
  const channel = isDemo
    ? 'DEMO / SIMULATOR'
    : isFreshLive && latestAccepted
      ? latestAccepted.transport.toUpperCase()
      : lang === 'en'
        ? 'NO LIVE HARDWARE (Sample)'
        : 'CHƯA KẾT NỐI PHẦN CỨNG (Mẫu)';

  if (isFreshLive && lastSeenIso) {
    return {
      live: true,
      label: lang === 'en' ? 'Connected (live hardware)' : 'Đang kết nối phần cứng trực tiếp',
      detail: `${dev?.dev_id || 'GW01'} · seq #${dev?.last_seq ?? 0} · ${formatDateTimeVn(lastSeenIso)}`,
      channel,
    };
  }
  if (isDemo) {
    return {
      live: false,
      label: lang === 'en' ? 'Demo / simulator active' : 'Đang chạy Demo / giả lập',
      detail: `${dev?.dev_id || 'GW01'} · seq #${dev?.last_seq ?? 0} · ${lastSeenIso ? formatDateTimeVn(lastSeenIso) : '—'}`,
      channel,
    };
  }
  return {
    live: false,
    label:
      lang === 'en'
        ? 'No live hardware packet — sample/simulator data'
        : 'Chưa kết nối thiết bị thật — đang dùng dữ liệu mẫu / giả lập',
    detail: `${dev?.dev_id || 'GW01'} · seq #${dev?.last_seq ?? 0} · ${lang === 'en' ? 'Last packet' : 'Gói cuối'}: ${lastSeenIso ? formatDateTimeVn(lastSeenIso) : '—'}`,
    channel,
  };
}

interface RoleHomeProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onNavigate: (tab: NavTab) => void;
  onOpenIssue?: (issueId: number) => void;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onOpenReportModal: (prefill?: IssueReportPrefill) => void;
}

/**
 * TRANG CHỦ ĐIỀU HÀNH — DÀNH CHO QUẢN TRỊ (quan_tri)
 * Ưu tiên từ trên xuống: 1. Hộp thư vấn đề (xếp mức Cao lên đầu) -> 2. Cảnh báo hệ thống -> 3. Trạng thái nhà máy
 */
export function AdminOperationsHome({
  dashboard,
  onNavigate,
  onOpenIssue,
}: RoleHomeProps) {
  const { lang, t } = useI18n();
  const issues = dashboard.issue_reports || [];
  const openIssues = issues.filter((i) => i.status !== 'da_xong');
  const gates = dashboard.readiness_gates || [];
  const passedGates = gates.filter((g) => g.passed).length;
  const totalGates = gates.length || 4;
  const iotStatus = getIotGatewayStatus(dashboard, lang);

  const eligible = dashboard.effective_hourly.filter(
    (r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh'
  );
  const totalEligibleKwh = eligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0);
  const manualKwh = eligible
    .filter((r) => isManualReplacement(r))
    .reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0);
  const manualRatioPct = totalEligibleKwh > 0 ? (manualKwh / totalEligibleKwh) * 100 : 0;

  const systemAlerts: Array<{ level: 'err' | 'warn' | 'ok'; title: string; detail: string; tab: NavTab }> = [];
  if (!dashboard.chain_integrity.valid) {
    systemAlerts.push({
      level: 'err',
      title: t('Chuỗi mã băm SHA-256 bị lỗi', 'SHA-256 hash chain broken'),
      detail: t(
        `Sai mã băm tại bản ghi #${dashboard.chain_integrity.broken_indices.join(', #')}.`,
        `Hash mismatch at record #${dashboard.chain_integrity.broken_indices.join(', #')}.`
      ),
      tab: 'tamper',
    });
  }
  if (!iotStatus.live) {
    systemAlerts.push({
      level: 'warn',
      title: t('Thiết bị IoT chưa gửi gói phần cứng trực tiếp', 'IoT gateway not sending live hardware packets'),
      detail: `${iotStatus.label} (${iotStatus.detail})`,
      tab: 'hourly',
    });
  }
  if (dashboard.kpis.ban_ghi_bi_tu_choi > 0) {
    systemAlerts.push({
      level: 'warn',
      title: t(
        `${dashboard.kpis.ban_ghi_bi_tu_choi} gói tin giả / replay đã bị chặn`,
        `${dashboard.kpis.ban_ghi_bi_tu_choi} forged / replay packet(s) blocked`
      ),
      detail: t('Xem chi tiết tại Nhật ký chống sửa.', 'Inspect in Integrity Log.'),
      tab: 'tamper',
    });
  }
  if (dashboard.export_blocked && dashboard.chain_integrity.valid) {
    systemAlerts.push({
      level: 'err',
      title: t('Hồ sơ đang bị khóa xuất', 'Dossier export is locked'),
      detail: translateBlockReason(dashboard.block_reason, lang),
      tab: 'dossier',
    });
  }
  if (manualRatioPct >= 10) {
    systemAlerts.push({
      level: 'warn',
      title: t(
        `Tỷ lệ số liệu nhập tay cao (${formatNum(manualRatioPct, 1, lang)}%)`,
        `High manual replacement ratio (${formatNum(manualRatioPct, 1, lang)}%)`
      ),
      detail: t('Vượt ngưỡng khuyến nghị 10%.', 'Exceeds 10% audit guideline.'),
      tab: 'dossier',
    });
  }

  return (
    <div className="space-y-5">
      {/* 1. HỘP THƯ SỰ CỐ */}
      <section className="bg-white border border-[#CFDABC] border-l-[4px] border-l-[#2A581B] rounded-[4px] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECD9] pb-3">
          <div className="flex items-center gap-2">
            <Inbox className="w-5 h-5 text-[#2A581B]" />
            <div>
              <h2 className="text-[15.5px] font-bold text-[#1D251A]">
                {t(`1. Hộp thư vấn đề (${openIssues.length} chưa xử lý)`, `1. Issue Inbox (${openIssues.length} open)`)}
              </h2>
              <p className="text-[12px] text-[#556250]">
                {t(
                  'Báo cáo từ Nhà máy, Đơn vị ĐK, Kiểm toán và đường dẫn chỉ đọc.',
                  'Reports from Factory, Registrant, Auditor, and read-only audit links.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inbox')}
            className="px-3 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {t('Mở toàn bộ Hộp thư', 'Open full Inbox')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {issues.length === 0 ? (
          <div className="bg-[#FAFBF5] border border-[#E5ECD9] rounded-[4px] p-4 flex items-center gap-2.5 text-[12.5px] text-[#556250]">
            <CheckCircle2 className="w-4 h-4 text-[#2A581B] shrink-0" />
            {t(
              'Hiện chưa có báo cáo sự cố nào từ các vai trò.',
              'No incoming issue reports from users or auditors.'
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {issues.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-3 flex flex-wrap items-start justify-between gap-2 text-[12px]"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-[#1D251A]">#{item.id}</span>
                    <span
                      className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[3px] border ${
                        item.severity === 'cao'
                          ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
                          : item.severity === 'trung_binh'
                            ? 'bg-[#FEF6E4] text-[#945804] border-[#E5C17A]'
                            : 'bg-[#F4F5F0] text-[#556250] border-[#CFDABC]'
                      }`}
                    >
                      {item.severity === 'cao'
                        ? t('Cao', 'High')
                        : item.severity === 'trung_binh'
                          ? t('Trung bình', 'Medium')
                          : t('Thấp', 'Low')}
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[3px] border ${
                        item.status === 'moi'
                          ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
                          : item.status === 'dang_xu_ly'
                            ? 'bg-[#FEF6E4] text-[#945804] border-[#E5C17A]'
                            : 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
                      }`}
                    >
                      {item.status === 'moi'
                        ? t('Mới', 'New')
                        : item.status === 'dang_xu_ly'
                          ? t('Đang xử lý', 'In progress')
                          : t('Đã xong', 'Resolved')}
                    </span>
                    <span className="font-semibold text-[#1D251A]">{item.reporter_name}</span>
                    {item.ref_label && (
                      <span className="font-mono text-[11px] text-[#2A581B]">· {item.ref_label}</span>
                    )}
                  </div>
                  <p className="text-[#354430] line-clamp-2">{item.description}</p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="font-mono text-[10.5px] text-[#556250]">
                    {formatDateTimeVn(item.created_at)}
                  </span>
                  <button
                    type="button"
                    onClick={() => (onOpenIssue ? onOpenIssue(item.id) : onNavigate('inbox'))}
                    className="text-[11.5px] font-semibold text-[#2A581B] hover:underline cursor-pointer"
                  >
                    {t('Xử lý →', 'Respond →')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. CẢNH BÁO HỆ THỐNG */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-[#E5ECD9] pb-2.5">
          <h2 className="text-[15px] font-bold text-[#1D251A] inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#C8820E]" />
            {t(`2. Cảnh báo hệ thống (${systemAlerts.length})`, `2. System Alerts (${systemAlerts.length})`)}
          </h2>
          <span className="font-mono text-[11px] text-[#556250]">
            {dashboard.storage_mode === 'local_demo' ? 'Local Demo' : 'Supabase PG'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {systemAlerts.map((al, idx) => (
            <div
              key={idx}
              className={`border border-l-[4px] rounded-[4px] p-3 flex items-start justify-between gap-3 ${
                al.level === 'err'
                  ? 'bg-[#FDF0EF] border-[#E4A19C] border-l-[#C8372D] text-[#A8271E]'
                  : 'bg-[#FEF6E4] border-[#E5C17A] border-l-[#E59A1A] text-[#8A5004]'
              }`}
            >
              <div className="text-[12px] space-y-0.5">
                <div className="font-bold">{al.title}</div>
                <div className="text-[11.5px] opacity-90">{al.detail}</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(al.tab)}
                className="text-[11.5px] font-semibold underline shrink-0 cursor-pointer"
              >
                {t('Mở', 'Open')}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 3. TRẠNG THÁI CƠ SỞ PHÁT ĐIỆN (TRUNG THỰC: ĐÚNG 1 CƠ SỞ BD-001) */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-[#CFDABC] flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-[#1D251A] inline-flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#2A581B]" />
            {t('3. Trạng thái cơ sở phát điện', '3. Monitored Sites')}
          </h2>
          <span className="text-[11.5px] text-[#556250] font-mono">
            {t('1 cơ sở đang hoạt động', '1 active site')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] border-collapse">
            <thead>
              <tr className="bg-[#2A581B] text-white text-[11px] uppercase text-left">
                <th className="py-2.5 px-3">{t('Mã hệ / Nhà máy', 'Site')}</th>
                <th className="py-2.5 px-3">{t('Điều kiện hồ sơ', 'Readiness')}</th>
                <th className="py-2.5 px-3">{t('Giờ gắn cờ', 'Flagged')}</th>
                <th className="py-2.5 px-3">{t('Tỷ lệ nhập tay', 'Manual ratio')}</th>
                <th className="py-2.5 px-3">{t('Thiết bị IoT / Đồng bộ cuối', 'IoT Gateway / Last sync')}</th>
                <th className="py-2.5 px-3 text-right">{t('Thao tác', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="hover:bg-[#FAFBF5]">
                <td className="py-3 px-3">
                  <div className="font-bold text-[#1D251A]">
                    <span className="font-mono text-[#2A581B]">{dashboard.site.ma_he}</span> ·{' '}
                    {translateSiteName(dashboard.site.ten_nha_may, lang)}
                  </div>
                  <div className="text-[11px] text-[#556250]">
                    {dashboard.site.cong_suat_kwp} kWp · {dashboard.site.so_hieu_cong_to}
                  </div>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span
                    className={`text-[11.5px] font-semibold px-2 py-0.5 rounded-[3px] border ${
                      dashboard.export_blocked
                        ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
                        : 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
                    }`}
                  >
                    {passedGates}/{totalGates} {dashboard.export_blocked ? t('Khóa', 'Locked') : t('Đạt', 'Ready')}
                  </span>
                </td>
                <td className="py-3 px-3 font-mono font-semibold text-[#945804]">
                  {dashboard.kpis.gio_bi_gan_co}
                </td>
                <td className="py-3 px-3 font-mono">
                  <span className={manualRatioPct >= 10 ? 'text-[#A8271E] font-bold' : 'text-[#2A581B]'}>
                    {formatNum(manualRatioPct, 1, lang)}%
                  </span>
                </td>
                <td className="py-3 px-3 text-[11.5px]">
                  <div className="font-medium text-[#1D251A]">{iotStatus.detail}</div>
                  <div className="text-[#556250] font-mono text-[10.5px]">{iotStatus.channel}</div>
                </td>
                <td className="py-3 px-3 text-right whitespace-nowrap space-x-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('tamper')}
                    className="px-2.5 py-1 text-[11.5px] font-semibold bg-[#EEF4E4] text-[#2A581B] border border-[#B8D496] rounded-[4px] cursor-pointer"
                  >
                    {t('Kiểm tra chuỗi', 'Verify chain')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('reconciliation')}
                    className="px-2.5 py-1 text-[11.5px] font-semibold bg-white text-[#1D251A] border border-[#CFDABC] rounded-[4px] cursor-pointer"
                  >
                    {t('Đối chiếu', 'Reconcile')}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/**
 * TRANG CHỦ KIỂM CHỨNG — DÀNH CHO ĐƠN VỊ ĐĂNG KÝ & KIỂM TOÁN VIÊN
 * Mở thẳng vào: 4 điều kiện + Head Hash + tỷ lệ nhập tay + danh sách giờ có can thiệp kèm lý do & bằng chứng
 */
export function VerificationHome({
  dashboard,
  onNavigate,
  onRefresh,
  onNotify,
  onOpenReportModal,
}: RoleHomeProps) {
  const { lang, t } = useI18n();
  const [verifying, setVerifying] = useState(false);

  const gates = dashboard.readiness_gates || [];
  const passedCount = gates.filter((g) => g.passed).length;
  const totalGates = gates.length || 4;
  const isBlocked = dashboard.export_blocked || !dashboard.chain_integrity.valid;

  const eligible = dashboard.effective_hourly.filter(
    (r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh'
  );
  const totalEligibleKwh = eligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0);
  const manualEligible = eligible.filter((r) => isManualReplacement(r));
  const manualKwh = manualEligible.reduce((s, r) => s + (r.tu_dung_kwh ?? 0), 0);
  const manualRatioPct = totalEligibleKwh > 0 ? (manualKwh / totalEligibleKwh) * 100 : 0;

  // Toàn bộ các giờ có can thiệp con người (giải trình hoặc nhập tay thay thế)
  const interventions = dashboard.effective_hourly.filter(
    (r) => r.record_type === 'dieu_chinh' || r.trang_thai === 'da_giai_trinh' || isManualReplacement(r)
  );
  const unresolvedFlagged = dashboard.effective_hourly.filter(
    (r) => r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh'
  );

  async function handleQuickVerify() {
    setVerifying(true);
    try {
      const res = await api.verifyChain();
      onRefresh();
      onNotify(
        res.valid
          ? t(
              `Chuỗi SHA-256 hợp lệ (${res.total_checked}/${res.total_checked} bản ghi).`,
              `SHA-256 chain valid (${res.total_checked}/${res.total_checked} records).`
            )
          : t(
              `Sai mã băm tại #${res.broken_indices.join(', #')}.`,
              `Hash mismatch at #${res.broken_indices.join(', #')}.`
            ),
        res.valid ? 'ok' : 'err'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t('Lỗi kiểm tra chuỗi', 'Verification failed'),
        'err'
      );
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 1. CỔNG 4 ĐIỀU KIỆN + HEAD HASH + NÚT KIỂM TRA CHUỖI */}
      <section
        className={`border rounded-[4px] p-4 sm:p-5 space-y-3.5 ${
          isBlocked
            ? 'bg-[#FDF0EF] border-[#E4A19C] border-l-[4px] border-l-[#C8372D]'
            : 'bg-white border-[#CFDABC] border-l-[4px] border-l-[#2A581B]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5ECD9] pb-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {isBlocked ? (
              <ShieldAlert className="w-5 h-5 text-[#C8372D] shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-[#2A581B] shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-bold text-[#1D251A]">
                {t(
                  `Kiểm chứng độ tin cậy dữ liệu (${passedCount}/${totalGates} điều kiện đạt)`,
                  `Data Integrity Verification (${passedCount}/${totalGates} checks passed)`
                )}
              </h2>
              <div className="text-[11.5px] font-mono text-[#556250] break-all mt-0.5">
                Head Hash: {dashboard.chain_integrity.head_hash || 'N/A'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleQuickVerify()}
              disabled={verifying}
              className="px-3.5 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {verifying ? t('Đang kiểm tra...', 'Verifying...') : t('Kiểm tra chuỗi ngay', 'Verify chain now')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dossier')}
              className="px-3 py-1.5 text-[12px] font-semibold bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border border-[#B8D496] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              {t('Mở Hồ sơ & PDF', 'Open Dossier & PDF')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {gates.map((g) => {
            const tg = translateGate(g, lang);
            return (
              <div
                key={g.id}
                className={`border rounded-[4px] p-3 text-[12px] ${
                  g.passed
                    ? 'bg-[#FAFBF5] border-[#B8D496]'
                    : 'bg-white border-[#E4A19C]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  {g.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-[#2A581B] shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#C8372D] shrink-0" />
                  )}
                  <span className={g.passed ? 'text-[#2A581B]' : 'text-[#A8271E]'}>{tg.label}</span>
                </div>
                <p className="mt-1 text-[11.5px] text-[#4A5745] leading-relaxed">{tg.detail}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. 4 CHỈ SỐ KIỂM TOÁN TRỌNG TÂM */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#2A581B] rounded-[4px] p-4">
          <div className="text-[12px] text-[#556250] font-medium">
            {t('Bản ghi trong chuỗi SHA-256', 'SHA-256 chain records')}
          </div>
          <div className="mt-1.5 text-[26px] font-bold text-[#1D251A] tabular-nums leading-none">
            {dashboard.chain_integrity.total_checked}
          </div>
          <div className="mt-2 text-[11.5px] text-[#2A581B]">
            {dashboard.chain_integrity.valid
              ? t('Toàn vẹn 100%', 'All hashes match')
              : t(`Lỗi tại #${dashboard.chain_integrity.broken_indices.join(', #')}`, `Error at #${dashboard.chain_integrity.broken_indices.join(', #')}`)}
          </div>
        </div>

        <div
          className={`bg-white border border-t-[3px] rounded-[4px] p-4 ${
            manualRatioPct >= 10 ? 'border-[#E4A19C] border-t-[#C8372D]' : 'border-[#CFDABC] border-t-[#7C5CBF]'
          }`}
        >
          <div className="text-[12px] text-[#556250] font-medium">
            {t('Tỷ lệ số liệu nhập tay thay thế', 'Manual replacement ratio')}
          </div>
          <div className="mt-1.5 text-[26px] font-bold text-[#1D251A] tabular-nums leading-none">
            {formatNum(manualRatioPct, 1, lang)}%
          </div>
          <div className="mt-2 text-[11.5px] text-[#556250]">
            {manualEligible.length > 0
              ? `${formatNum(manualKwh, 1, lang)} kWh (${manualEligible.length}${t(' giờ', 'h')})`
              : t('0 giờ nhập tay', '0 manual hours')}
          </div>
        </div>

        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#E59A1A] rounded-[4px] p-4">
          <div className="text-[12px] text-[#556250] font-medium">
            {t('Giờ có can thiệp / đang gắn cờ', 'Interventions / Flagged')}
          </div>
          <div className="mt-1.5 text-[26px] font-bold text-[#945804] tabular-nums leading-none">
            {interventions.length}{' '}
            <span className="text-[15px] font-semibold text-[#556250]">
              / {unresolvedFlagged.length} {t('cờ mở', 'open')}
            </span>
          </div>
          <div className="mt-2 text-[11.5px] text-[#556250]">
            {t('Giải trình & thay thế hiển thị bên dưới', 'Details listed below')}
          </div>
        </div>

        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#C8372D] rounded-[4px] p-4">
          <div className="text-[12px] text-[#556250] font-medium">
            {t('Gói IoT bị từ chối (ECDSA)', 'Rejected IoT packets')}
          </div>
          <div className="mt-1.5 text-[26px] font-bold text-[#C8372D] tabular-nums leading-none">
            {dashboard.kpis.ban_ghi_bi_tu_choi}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tamper')}
            className="mt-2 text-[11.5px] font-semibold text-[#A8271E] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {t('Xem nhật ký ECDSA', 'View ECDSA log')} <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 3. DANH SÁCH GIỜ CÓ CAN THIỆP KÈM LÝ DO & BẰNG CHỨNG */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#CFDABC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#1D251A]">
              {t(
                `Các khung giờ có giải trình / nhập tay thay thế (${interventions.length})`,
                `Adjusted & Manual Replacement Hours (${interventions.length})`
              )}
            </h3>
            <p className="text-[12px] text-[#556250]">
              {t(
                'Hiển thị đầy đủ lý do kỹ thuật, bằng chứng đính kèm và mã băm SHA-256 của bản điều chỉnh.',
                'Displays technical explanation, attached evidence note, and SHA-256 hash for every human intervention.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenReportModal({ category: 'so_lieu', ref_type: 'dossier' })}
            className="px-3 py-1.5 text-[12px] font-semibold bg-[#FEF6E4] hover:bg-[#FCEAC2] text-[#945804] border border-[#E59A1A] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            {t('Báo vấn đề', 'Report issue')}
          </button>
        </div>

        {interventions.length === 0 ? (
          <div className="p-5 text-[12.5px] text-[#556250] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#2A581B]" />
            {t(
              'Chưa có khung giờ nào cần giải trình hoặc nhập tay thay thế trong dữ liệu hiện tại.',
              'No explained or manually replaced hours in the current ledger.'
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#E5ECD9]">
            {interventions.map((r) => {
              const st = recordStatusDisplay(r, lang);
              return (
                <div key={r.id} className="p-4 flex flex-wrap items-start justify-between gap-3 hover:bg-[#FAFBF5]">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[13px] text-[#1D251A]">
                        #{r.chain_index} · {formatDateVn(r.bat_dau)} · {formatHourRange(r.bat_dau, r.ket_thuc)}
                      </span>
                      <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-[3px] border ${st.badgeClass}`}>
                        {st.label}
                      </span>
                      {r.ref_record_id && (
                        <span className="font-mono text-[11px] text-[#556250]">
                          ({t('gốc', 'orig')} #{r.ref_record_id})
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#354430] tabular-nums">
                      {t('Tổng phát:', 'Gen:')} <strong>{formatNum(r.tong_phat_kwh, 1, lang)}</strong> ·{' '}
                      {t('Bán lưới EVN:', 'EVN Export:')} <strong>{formatNum(r.ban_luoi_kwh, 1, lang)}</strong> ·{' '}
                      {t('Tự dùng:', 'Self-use:')} <strong className="text-[#2A581B]">{formatNum(r.tu_dung_kwh, 1, lang)} kWh</strong>
                    </div>
                    <div className="text-[12px] bg-[#FAFBF5] border border-[#E5ECD9] rounded-[4px] px-3 py-2 space-y-0.5">
                      <div>
                        <strong className="text-[#1D251A]">{t('Lý do:', 'Reason:')}</strong>{' '}
                        <span className="text-[#354430]">{r.adjustment_reason || '—'}</span>
                      </div>
                      <div>
                        <strong className="text-[#1D251A]">{t('Bằng chứng:', 'Evidence:')}</strong>{' '}
                        <span className="text-[#2A581B]">{r.evidence_note || '—'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="font-mono text-[10.5px] text-[#556250]">
                      SHA-256: {r.record_hash.slice(0, 14)}…
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenReportModal({
                          category: 'so_lieu',
                          severity: 'trung_binh',
                          ref_type: 'hourly_record',
                          ref_label: `#${r.chain_index} · ${formatDateVn(r.bat_dau)} ${formatHourRange(r.bat_dau, r.ket_thuc)}`,
                          ref_hash: r.record_hash,
                        })
                      }
                      className="px-2.5 py-1 text-[11.5px] font-semibold bg-white hover:bg-[#FEF6E4] text-[#945804] border border-[#E5C17A] rounded-[4px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <AlertCircle className="w-3 h-3" />
                      {t('Báo vấn đề mục này', 'Flag this item')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Tóm tắt trạng thái thiết bị IoT trung thực */}
      <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#556250]">
        <span className="inline-flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#2A581B]" />
          <strong className="text-[#1D251A]">{t('Nguồn IoT:', 'IoT Gateway:')}</strong>{' '}
          {getIotGatewayStatus(dashboard, lang).label} ({getIotGatewayStatus(dashboard, lang).detail})
        </span>
        <button
          type="button"
          onClick={() => onNavigate('hourly')}
          className="text-[#2A581B] font-semibold hover:underline cursor-pointer"
        >
          {t('Xem bảng sản lượng theo giờ →', 'View hourly ledger →')}
        </button>
      </div>
    </div>
  );
}
