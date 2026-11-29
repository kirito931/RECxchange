import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Flag,
  Lock,
  MessageSquare,
  ShieldX,
} from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AdminOperationsHome,
  VerificationHome,
  getIotGatewayStatus,
} from '../components/RoleHomeViews';
import {
  ROLE_META,
  formatDateTimeVn,
  formatDateVn,
  formatHourLabel,
  formatNum,
  isManualReplacement,
  recordStatusDisplay,
} from '../lib/format';
import { translateBlockReason, translateRejectReason, useI18n } from '../lib/i18n';
import type { DashboardPayload, IssueReportPrefill, NavTab, UserRole } from '../types/recx';

interface OverviewPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onNavigate: (tab: NavTab) => void;
  onOpenIssue?: (issueId: number) => void;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onOpenReportModal: (prefill?: IssueReportPrefill) => void;
}

export function OverviewPage({
  dashboard,
  role,
  onNavigate,
  onOpenIssue,
  onRefresh,
  onNotify,
  onOpenReportModal,
}: OverviewPageProps) {
  const { lang, t } = useI18n();

  if (role === 'quan_tri') {
    return (
      <AdminOperationsHome
        dashboard={dashboard}
        role={role}
        onNavigate={onNavigate}
        onOpenIssue={onOpenIssue}
        onRefresh={onRefresh}
        onNotify={onNotify}
        onOpenReportModal={onOpenReportModal}
      />
    );
  }

  if (role === 'kiem_toan_vien' || role === 'don_vi_dang_ky') {
    return (
      <VerificationHome
        dashboard={dashboard}
        role={role}
        onNavigate={onNavigate}
        onOpenIssue={onOpenIssue}
        onRefresh={onRefresh}
        onNotify={onNotify}
        onOpenReportModal={onOpenReportModal}
      />
    );
  }

  const iotStatus = getIotGatewayStatus(dashboard, lang);
  const {
    kpis,
    effective_hourly,
    raw_telemetry_logs,
    hash_anchors,
    devices,
    site,
    chain_integrity,
    export_blocked,
    block_reason,
    readiness_gates,
  } = dashboard;
  const canEdit = ROLE_META[role].canEdit;

  const uniqueDates = Array.from(new Set(effective_hourly.map((r) => formatDateVn(r.bat_dau))));
  const [selectedDate, setSelectedDate] = useState<string>('');
  const activeDate =
    selectedDate && (selectedDate === 'all' || uniqueDates.includes(selectedDate))
      ? selectedDate
      : uniqueDates[0] || 'all';

  const activeRows =
    activeDate === 'all'
      ? effective_hourly
      : effective_hourly.filter((r) => formatDateVn(r.bat_dau) === activeDate);

  const showDateInAxis = activeDate === 'all' && uniqueDates.length > 1;

  const activeGenKwh = Number(
    activeRows.reduce((sum, r) => sum + (r.tong_phat_kwh ?? 0), 0).toFixed(1)
  );
  const activeSelfUseKwh = chain_integrity.valid
    ? Number(
        activeRows
          .filter((r) => r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh')
          .reduce((sum, r) => sum + (r.tu_dung_kwh ?? 0), 0)
          .toFixed(1)
      )
    : 0;
  const activeAutoMatched3 = activeRows.filter(
    (r) => r.trang_thai === 'dat' && !isManualReplacement(r) && r.giam_sat_ban_luoi_kwh !== null
  ).length;
  const activeExplainedCount = activeRows.filter(
    (r) => r.trang_thai === 'da_giai_trinh' && !isManualReplacement(r)
  ).length;
  const activeManualCount = activeRows.filter(
    (r) => isManualReplacement(r) && (r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh')
  ).length;
  const activeFlagged = activeRows.filter(
    (r) => r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh'
  );

  const chartData = activeRows.map((r) => {
    const dStr = formatDateVn(r.bat_dau);
    const hStr = formatHourLabel(r.bat_dau);
    const isManual = isManualReplacement(r);
    const isExplained = r.trang_thai === 'da_giai_trinh' && !isManual;
    const isFlagged = r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh';
    const barColor =
      r.trang_thai === 'bat_thuong_vat_ly' || r.trang_thai === 'thieu_du_lieu'
        ? '#C8372D'
        : isFlagged
          ? '#E59A1A'
          : isManual
            ? '#7C5CBF'
            : isExplained
              ? '#2B8A7E'
              : '#68A82E';
    return {
      label: showDateInAxis ? `${dStr.slice(0, 5)} ${hStr}` : hStr,
      hourLabel: hStr,
      date: dStr,
      tong_phat_kwh: r.tong_phat_kwh ?? 0,
      tu_dung_kwh: r.tu_dung_kwh ?? 0,
      ban_luoi_kwh: r.ban_luoi_kwh ?? 0,
      giam_sat_kwh: r.giam_sat_ban_luoi_kwh ?? 0,
      flagged: isFlagged,
      isManual,
      isExplained,
      barColor,
      statusLabel: recordStatusDisplay(r, lang).label,
      trang_thai: r.trang_thai,
      lech_pct: r.lech_nguon_pct,
    };
  });

  const allFlaggedHours = effective_hourly.filter(
    (r) => r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh'
  );
  const flaggedLabelList = allFlaggedHours
    .map((r) => `${formatHourLabel(r.bat_dau)} (${formatDateVn(r.bat_dau).slice(0, 5)})`)
    .join(', ');
  const latestRejected = raw_telemetry_logs.find((l) => l.verification_status === 'rejected');
  const mainDevice = devices[0];
  const latestAnchor = hash_anchors[0];
  const passedGates = readiness_gates.filter((g) => g.passed).length;
  const totalGates = readiness_gates.length || 4;
  const visibleIssues = dashboard.issue_reports || [];
  const openAuditorQuestions = visibleIssues.filter(
    (i) =>
      (i.reporter_role === 'audit_link' || i.reporter_role === 'kiem_toan_vien') &&
      i.status !== 'da_xong'
  );
  const auditorQuestionRefs = Array.from(
    new Set(
      openAuditorQuestions
        .map((q) => q.ref_label?.trim())
        .filter((x): x is string => Boolean(x))
    )
  );
  const repliedIssues = visibleIssues.filter(
    (i) => Boolean(i.admin_reply) || (i.comments && i.comments.length > 0)
  );
  const highlightIssue = openAuditorQuestions[0] || repliedIssues[0] || null;

  return (
    <div className="space-y-5">
      {/* Dải vận hành nhanh cho Nhà máy: Tình trạng hồ sơ + Việc cần làm + Trạng thái thiết bị IoT trung thực */}
      <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 text-[12px]">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <span
            className={`font-semibold px-2.5 py-1 rounded-[3px] border ${
              export_blocked
                ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
                : 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
            }`}
          >
            {t(`Hồ sơ: ${passedGates}/${totalGates} điều kiện đạt`, `Dossier: ${passedGates}/${totalGates} checks passed`)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#354430]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                iotStatus.live ? 'bg-[#4E9A1E]' : 'bg-[#E59A1A]'
              }`}
            />
            <strong>IoT:</strong> {iotStatus.label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {allFlaggedHours.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('reconciliation')}
              className="px-2.5 py-1 text-[11.5px] font-semibold bg-[#FEF6E4] hover:bg-[#FCEAC2] text-[#945804] border border-[#E5C17A] rounded-[4px] cursor-pointer"
            >
              {t(`Xử lý ${allFlaggedHours.length} giờ gắn cờ`, `Resolve ${allFlaggedHours.length} flagged`)}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onOpenReportModal({
                category: 'thiet_bi',
                ref_type: 'telemetry',
                ref_label: iotStatus.detail,
              })
            }
            className="px-2.5 py-1 text-[11.5px] font-semibold bg-[#F9FAF4] hover:bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[4px] cursor-pointer"
          >
            {t('Báo vấn đề', 'Report issue')}
          </button>
        </div>
      </div>

      {(openAuditorQuestions.length > 0 || repliedIssues.length > 0) && (
        <div
          className={`border border-l-[4px] rounded-[4px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] ${
            openAuditorQuestions.length > 0
              ? 'bg-[#FEF6E4] border-[#E5C17A] border-l-[#E59A1A] text-[#5C3B09]'
              : 'bg-[#EEF4E4] border-[#B8D496] border-l-[#2A581B] text-[#1D3E12]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquare className="w-4 h-4 shrink-0" />
            <div className="min-w-0">
              {openAuditorQuestions.length > 0 ? (
                <span>
                  <strong>
                    {t(
                      `Kiểm toán viên vừa gửi ${openAuditorQuestions.length} câu hỏi về số liệu cơ sở này.`,
                      `Auditor submitted ${openAuditorQuestions.length} question(s) about this site.`
                    )}
                  </strong>
                  {auditorQuestionRefs.length > 0 && (
                    <span className="ml-1.5 font-mono text-[11.5px] text-[#8A5004]">
                      ({auditorQuestionRefs.join(' · ')})
                    </span>
                  )}
                </span>
              ) : (
                <span>
                  <strong>
                    {t(
                      `Quản trị đã phản hồi ${repliedIssues.length} mục vấn đề của bạn.`,
                      `Admin replied to ${repliedIssues.length} of your issue(s).`
                    )}
                  </strong>{' '}
                  {repliedIssues[0].admin_reply ? `“${repliedIssues[0].admin_reply.slice(0, 90)}”` : ''}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              highlightIssue && onOpenIssue ? onOpenIssue(highlightIssue.id) : onNavigate('inbox')
            }
            className="px-3 py-1.5 text-[11.5px] font-semibold bg-white hover:bg-[#FAFBF5] text-[#2A581B] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            {t('Xem & phản hồi', 'View & reply')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {export_blocked && (
        <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13px] text-[#A8271E]">
            <strong>
              {t(
                `Khóa xuất hồ sơ (${passedGates}/${totalGates} điều kiện đạt):`,
                `Export locked (${passedGates}/${totalGates} checks passed):`
              )}
            </strong>{' '}
            {translateBlockReason(block_reason, lang)}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate(chain_integrity.valid ? 'dossier' : 'tamper')}
              className="px-3 py-1.5 text-[12px] font-semibold bg-[#C8372D] text-white rounded-[4px] cursor-pointer"
            >
              {chain_integrity.valid
                ? t('Xem điều kiện khóa', 'View lock checks')
                : t('Mở Nhật ký chống sửa', 'Open Integrity Log')}
            </button>
          </div>
        </div>
      )}

      {/* 4 thẻ KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#2A581B] rounded-[4px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[12px] font-medium text-[#556250]">
              {t('Tổng sản lượng phát', 'Total generation')}
            </div>
            <span className="text-[10.5px] font-mono px-1.5 py-0.5 bg-[#EEF4E4] text-[#2A581B] rounded-[2px]">
              {activeDate === 'all'
                ? `${uniqueDates.length} ${t('ngày', 'days')}`
                : activeDate}
            </span>
          </div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#1D251A] tabular-nums leading-none">
            {formatNum(activeGenKwh, 1, lang)}{' '}
            <span className="text-[15px] font-semibold text-[#556250]">kWh</span>
          </div>
          <div className="mt-2 text-[11.5px] font-medium tabular-nums">
            {chain_integrity.valid ? (
              <span className="text-[#2A581B]">
                {t('Tự dùng đủ điều kiện:', 'Eligible self-use:')}{' '}
                {formatNum(activeSelfUseKwh, 1, lang)} kWh
              </span>
            ) : (
              <span className="text-[#A8271E]">
                {t(
                  'Tự dùng đủ điều kiện: 0 kWh (tạm khóa do chuỗi SHA-256 hỏng)',
                  'Eligible self-use: 0 kWh (locked: SHA-256 chain broken)'
                )}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#68A82E] rounded-[4px] p-4">
          <div className="text-[12px] font-medium text-[#556250]">
            {t('Giờ khớp 3 nguồn (tự động)', '3-source matched hours (auto)')}
          </div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#2A581B] tabular-nums leading-none">
            {activeAutoMatched3}{' '}
            <span className="text-[17px] text-[#7D8C75] font-semibold">/ {activeRows.length}</span>
          </div>
          <div className="mt-2 text-[11.5px] text-[#556250]">
            {activeExplainedCount > 0 || activeManualCount > 0 ? (
              <span className="font-medium text-[#354430]">
                {activeExplainedCount > 0
                  ? `${activeExplainedCount} ${t('giải trình', 'explained')}`
                  : ''}
                {activeExplainedCount > 0 && activeManualCount > 0 ? ' · ' : ''}
                {activeManualCount > 0 ? (
                  <span className="text-[#6B46C1] font-semibold">
                    {activeManualCount} {t('nhập tay thay thế', 'manual replacement')}
                  </span>
                ) : null}
              </span>
            ) : (
              t('Inverter · Công tơ EVN · IoT', 'Inverter · EVN Meter · IoT')
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reconciliation')}
          className="text-left bg-white hover:bg-[#FEFBF3] border border-[#CFDABC] border-t-[3px] border-t-[#E59A1A] rounded-[4px] p-4 cursor-pointer transition-colors"
        >
          <div className="text-[12px] font-medium text-[#556250]">
            {t('Giờ bị gắn cờ', 'Flagged hours')}
          </div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#C8820E] tabular-nums leading-none">
            {activeFlagged.length}
          </div>
          <div className="mt-2 text-[11.5px] text-[#9E6005] flex items-center justify-between">
            <span>
              {activeDate === 'all'
                ? t('Chưa đưa vào hồ sơ', 'Excluded from dossier')
                : t(`Toàn kỳ: ${kpis.gio_bi_gan_co} giờ`, `All periods: ${kpis.gio_bi_gan_co}h`)}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tamper')}
          className="text-left bg-white hover:bg-[#FDF8F8] border border-[#CFDABC] border-t-[3px] border-t-[#C8372D] rounded-[4px] p-4 cursor-pointer transition-colors"
        >
          <div className="text-[12px] font-medium text-[#556250]">
            {t('Gói tin bị từ chối', 'Rejected packets')}
          </div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#C8372D] tabular-nums leading-none">
            {kpis.ban_ghi_bi_tu_choi}
          </div>
          <div className="mt-2 text-[11.5px] text-[#A8271E] flex items-center justify-between">
            <span>{t('Sai chữ ký ECDSA / Replay', 'Bad ECDSA sig / Replay')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>
      </div>

      {/* Khu vực chính 2 cột */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 flex flex-col min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E5ECD9]">
            <div>
              <h2 className="text-[15px] font-bold text-[#1D251A]">
                {t('Sản lượng điện mặt trời theo giờ (kWh)', 'Hourly solar generation (kWh)')}
              </h2>
              <p className="text-[12px] text-[#556250]">
                {t(
                  `Đối chiếu 3 nguồn theo giờ · Ngưỡng lệch IoT / EVN ≤ ${formatNum(site.nguong_lech_pct, 1, lang)}%`,
                  `3-source hourly check · IoT / EVN variance threshold ≤ ${formatNum(site.nguong_lech_pct, 1, lang)}%`
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {uniqueDates.length > 0 && (
                <label className="inline-flex items-center gap-1.5 text-[12px] text-[#556250]">
                  <Calendar className="w-3.5 h-3.5 text-[#2A581B]" />
                  <select
                    value={activeDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="px-2 py-1 bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] text-[12px] font-medium text-[#1D251A]"
                  >
                    {uniqueDates.map((d) => (
                      <option key={d} value={d}>
                        {t('Ngày', 'Date')} {d}
                      </option>
                    ))}
                    {uniqueDates.length > 1 && (
                      <option value="all">
                        {t(`Tất cả (${uniqueDates.length} ngày)`, `All (${uniqueDates.length} days)`)}
                      </option>
                    )}
                  </select>
                </label>
              )}
              <button
                type="button"
                onClick={() => onNavigate('hourly')}
                className="text-[12px] font-semibold text-[#2A581B] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {t('Xem bảng chi tiết', 'View table')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="h-[300px] sm:h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 24, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E6EDD9" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#556250', fontSize: showDateInAxis ? 10.5 : 11.5, fontFamily: 'Lexend' }}
                  axisLine={{ stroke: '#CFDABC' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#556250', fontSize: 11, fontFamily: 'Lexend' }}
                  axisLine={false}
                  tickLine={false}
                  unit=" kWh"
                  width={76}
                />
                <Tooltip
                  cursor={{ fill: '#EEF4E4' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="bg-[#1D251A] text-white px-3 py-2.5 rounded-[4px] border border-[#3B6E22] text-[12px] space-y-1">
                        <div className="font-bold text-[#F2A922] border-b border-white/15 pb-1">
                          {d.date} · {t('Khung giờ', 'Hour')} {d.hourLabel}
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">
                            {t('Tổng phát (Inverter):', 'Generation (Inverter):')}
                          </span>
                          <span className="font-semibold">{formatNum(d.tong_phat_kwh, 1, lang)} kWh</span>
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">
                            {t('Tự dùng tại chỗ:', 'On-site self-use:')}
                          </span>
                          <span className="font-semibold text-[#9CE25B]">
                            {d.trang_thai === 'bat_thuong_vat_ly'
                              ? t('Loại trừ (lỗi vật lý)', 'Excluded (physical error)')
                              : `${formatNum(d.tu_dung_kwh, 1, lang)} kWh`}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">
                            {t('Bán lưới EVN / IoT:', 'Grid export EVN / IoT:')}
                          </span>
                          <span>
                            {formatNum(d.ban_luoi_kwh, 1, lang)} / {formatNum(d.giam_sat_kwh, 1, lang)} kWh
                          </span>
                        </div>
                        <div className="pt-1 border-t border-white/15 text-[11.5px] font-semibold">
                          {d.flagged ? (
                            <span className="text-[#F6BE58]">
                              ⚑{' '}
                              {d.trang_thai === 'bat_thuong_vat_ly'
                                ? t('Lỗi vật lý — loại khỏi hồ sơ', 'Physical error — excluded')
                                : d.trang_thai === 'thieu_du_lieu'
                                  ? t('Thiếu dữ liệu — loại khỏi hồ sơ', 'Missing data — excluded')
                                  : t(
                                      `Lệch nguồn ${formatNum(d.lech_pct, 1, lang)}%`,
                                      `Source variance ${formatNum(d.lech_pct, 1, lang)}%`
                                    )}
                            </span>
                          ) : d.isManual ? (
                            <span className="text-[#D4BBFF]">◆ {d.statusLabel}</span>
                          ) : d.isExplained ? (
                            <span className="text-[#7DE2D1]">✓ {d.statusLabel}</span>
                          ) : (
                            <span className="text-[#9CE25B]">✓ {d.statusLabel}</span>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="tong_phat_kwh" radius={[2, 2, 0, 0]} maxBarSize={38}>
                  {chartData.map((entry, idx) => (
                    <Cell key={`bar-${idx}`} fill={entry.barColor} />
                  ))}
                  <LabelList
                    dataKey="flagged"
                    position="top"
                    content={(props) => {
                      const x = Number(props.x ?? 0);
                      const y = Number(props.y ?? 0);
                      const width = Number(props.width ?? 0);
                      if (!props.value) return null;
                      return (
                        <text
                          x={x + width / 2}
                          y={y - 6}
                          textAnchor="middle"
                          fill="#C8372D"
                          fontSize={13}
                          fontWeight={700}
                        >
                          ⚑
                        </text>
                      );
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 pt-3 border-t border-[#E5ECD9] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#556250]">
            <div className="flex flex-wrap items-center gap-3.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#68A82E] rounded-[2px] inline-block" />
                {t('Khớp 3 nguồn (tự động)', '3-source match (auto)')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#2B8A7E] rounded-[2px] inline-block" />
                {t('Đã giải trình', 'Explained')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#7C5CBF] rounded-[2px] inline-block" />
                {t('Nhập tay thay thế', 'Manual replacement')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#E59A1A] rounded-[2px] inline-block" />
                {t('Lệch nguồn', 'Source mismatch')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#C8372D] rounded-[2px] inline-block" />
                {t('Lỗi vật lý / Thiếu nguồn', 'Physical / Missing')}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#2A581B]">
              {t('Tự dùng = Tổng phát − Bán lưới', 'Self-use = Generation − Export')}
            </span>
          </div>
        </section>

        <section className="xl:col-span-4 bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-3">
            <div className="pb-2.5 border-b border-[#E5ECD9] flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#1D251A]">
                {t('Cảnh báo & nhật ký', 'Alerts & status')}
              </h2>
              <span className="text-[11px] font-mono text-[#556250] uppercase">
                {t('Trực tiếp', 'Live')}
              </span>
            </div>

            <div className="bg-[#FDF0EF] border border-[#E7B5B1] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-3.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#A8271E]">
                <ShieldX className="w-4 h-4 shrink-0" />
                {t(
                  `Gói tin giả bị từ chối (${kpis.ban_ghi_bi_tu_choi})`,
                  `Rejected packets (${kpis.ban_ghi_bi_tu_choi})`
                )}
              </div>
              <p className="mt-1 text-[12px] text-[#59231F] leading-relaxed">
                <span className="font-mono font-semibold">
                  {latestRejected ? formatDateTimeVn(latestRejected.server_received_at) : '—'}
                </span>{' '}
                · {translateRejectReason(latestRejected?.reject_reason, lang)}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tamper')}
                className="mt-2 text-[11.5px] font-semibold text-[#A8271E] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {t('Mở nhật ký chống sửa', 'Open integrity log')}
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="bg-[#FEF6E4] border border-[#ECCD8A] border-l-[4px] border-l-[#E59A1A] rounded-[4px] p-3.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#945804]">
                <Flag className="w-4 h-4 shrink-0" />
                {allFlaggedHours.length > 0
                  ? t(`${allFlaggedHours.length} giờ bị gắn cờ`, `${allFlaggedHours.length} flagged hour(s)`)
                  : t('Không có giờ gắn cờ', 'No flagged hours')}
              </div>
              <p className="mt-1 text-[12px] text-[#5C3B09] leading-relaxed">
                {allFlaggedHours.length > 0
                  ? `${flaggedLabelList} — ${t('chưa đưa vào hồ sơ.', 'excluded from dossier.')}`
                  : t('Tất cả khung giờ đã qua đối chiếu.', 'All hours reconciled.')}
              </p>
              {allFlaggedHours.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('reconciliation')}
                  className="mt-2 text-[11.5px] font-semibold text-[#945804] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {canEdit
                    ? t('Mở Đối chiếu nguồn', 'Open Reconciliation')
                    : t('Xem chi tiết', 'View details')}
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            <div
              className={`border border-l-[4px] rounded-[4px] p-3.5 ${
                !export_blocked
                  ? 'bg-[#EEF4E4] border-[#C3D8A4] border-l-[#2A581B]'
                  : 'bg-[#FDF0EF] border-[#E7B5B1] border-l-[#C8372D]'
              }`}
            >
              <div
                className={`flex items-center gap-2 text-[13px] font-bold ${
                  !export_blocked ? 'text-[#2A581B]' : 'text-[#A8271E]'
                }`}
              >
                {!export_blocked ? (
                  <>
                    <FileCheck2 className="w-4 h-4 shrink-0" />
                    {t(
                      `Sẵn sàng xuất hồ sơ (${passedGates}/${totalGates})`,
                      `Ready to export (${passedGates}/${totalGates})`
                    )}
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 shrink-0" />
                    {t(
                      `Đang khóa xuất (${passedGates}/${totalGates})`,
                      `Export locked (${passedGates}/${totalGates})`
                    )}
                  </>
                )}
              </div>
              <p className="mt-1 text-[12px] text-[#32452A] leading-relaxed">
                {!export_blocked
                  ? t(
                      'SHA-256 hợp lệ · EVN < 2% · Mốc tròn giờ · Không lỗi vật lý.',
                      'SHA-256 valid · EVN < 2% · Whole-hour slots · No physical errors.'
                    )
                  : translateBlockReason(block_reason, lang)}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('dossier')}
                className={`mt-2 text-[11.5px] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer ${
                  !export_blocked ? 'text-[#2A581B]' : 'text-[#A8271E]'
                }`}
              >
                {t('Xem hồ sơ I-REC & Scope 2', 'Open I-REC & Scope 2 Dossier')}
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="border-t border-[#E5ECD9] pt-3 space-y-2 text-[11.5px] text-[#556250]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1D251A]">
                <Cpu className="w-3.5 h-3.5 text-[#2A581B]" />
                {t('Bộ giám sát', 'Gateway')} {mainDevice?.dev_id || 'GW01'}
              </span>
              <span className="font-mono text-[#2A581B]">seq #{mainDevice?.last_seq ?? 0}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                {chain_integrity.valid ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#68A82E]" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#C8372D]" />
                )}
                {t('Xác nhận mã băm gần nhất', 'Latest hash anchor')}
              </span>
              <span className="font-mono text-[11px] whitespace-nowrap">
                {latestAnchor ? formatDateTimeVn(latestAnchor.sent_at) : '—'}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
