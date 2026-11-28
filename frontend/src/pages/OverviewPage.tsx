import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Flag,
  Lock,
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
  ROLE_META,
  formatDateTimeVn,
  formatDateVn,
  formatHourLabel,
  formatNum,
  isManualReplacement,
  recordStatusDisplay,
} from '../lib/format';
import type { DashboardPayload, NavTab, UserRole } from '../types/recx';

interface OverviewPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewPage({ dashboard, role, onNavigate }: OverviewPageProps) {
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
      statusLabel: recordStatusDisplay(r).label,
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

  return (
    <div className="space-y-5">
      {export_blocked && (
        <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13px] text-[#A8271E]">
            <strong>HỒ SƠ ĐANG BỊ KHÓA ({passedGates}/{totalGates} điều kiện đạt):</strong>{' '}
            {block_reason ||
              'Hệ thống phát hiện lỗi kiểm tra toàn vẹn hoặc đối chiếu EVN và đã tự động khóa xuất hồ sơ.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate(chain_integrity.valid ? 'dossier' : 'tamper')}
              className="px-3 py-1.5 text-[12px] font-semibold bg-[#C8372D] text-white rounded-[4px] cursor-pointer"
            >
              {chain_integrity.valid ? 'Xem 4 điều kiện khóa hồ sơ' : 'Mở Nhật ký chống sửa'}
            </button>
          </div>
        </div>
      )}

      {/* 4 thẻ KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#2A581B] rounded-[4px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[12px] font-medium text-[#556250]">Tổng sản lượng phát</div>
            <span className="text-[10.5px] font-mono px-1.5 py-0.5 bg-[#EEF4E4] text-[#2A581B] rounded-[2px]">
              {activeDate === 'all' ? `${uniqueDates.length} ngày` : activeDate}
            </span>
          </div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#1D251A] tabular-nums leading-none">
            {formatNum(activeGenKwh, 1)}{' '}
            <span className="text-[15px] font-semibold text-[#556250]">kWh</span>
          </div>
          <div className="mt-2 text-[11.5px] font-medium tabular-nums">
            {chain_integrity.valid ? (
              <span className="text-[#2A581B]">
                Tự dùng đủ điều kiện: {formatNum(activeSelfUseKwh, 1)} kWh
              </span>
            ) : (
              <span className="text-[#A8271E]">Đang khóa hồ sơ (chuỗi bị lỗi)</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#68A82E] rounded-[4px] p-4">
          <div className="text-[12px] font-medium text-[#556250]">Giờ khớp 3 nguồn (tự động)</div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#2A581B] tabular-nums leading-none">
            {activeAutoMatched3}{' '}
            <span className="text-[17px] text-[#7D8C75] font-semibold">/ {activeRows.length}</span>
          </div>
          <div className="mt-2 text-[11.5px] text-[#556250]">
            {activeExplainedCount > 0 || activeManualCount > 0 ? (
              <span className="font-medium text-[#354430]">
                {activeExplainedCount > 0 ? `${activeExplainedCount} giải trình` : ''}
                {activeExplainedCount > 0 && activeManualCount > 0 ? ' · ' : ''}
                {activeManualCount > 0 ? (
                  <span className="text-[#6B46C1] font-semibold">
                    {activeManualCount} nhập tay thay thế
                  </span>
                ) : null}
              </span>
            ) : (
              'Inverter · Công tơ EVN · Bộ giám sát IoT'
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reconciliation')}
          className="text-left bg-white hover:bg-[#FEFBF3] border border-[#CFDABC] border-t-[3px] border-t-[#E59A1A] rounded-[4px] p-4 cursor-pointer transition-colors"
        >
          <div className="text-[12px] font-medium text-[#556250]">Giờ bị gắn cờ</div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#C8820E] tabular-nums leading-none">
            {activeFlagged.length}
          </div>
          <div className="mt-2 text-[11.5px] text-[#9E6005] flex items-center justify-between">
            <span>
              {activeDate === 'all'
                ? 'Không tự động vào hồ sơ'
                : `Toàn kỳ: ${kpis.gio_bi_gan_co} giờ bị gắn cờ`}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tamper')}
          className="text-left bg-white hover:bg-[#FDF8F8] border border-[#CFDABC] border-t-[3px] border-t-[#C8372D] rounded-[4px] p-4 cursor-pointer transition-colors"
        >
          <div className="text-[12px] font-medium text-[#556250]">Bản ghi bị từ chối</div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#C8372D] tabular-nums leading-none">
            {kpis.ban_ghi_bi_tu_choi}
          </div>
          <div className="mt-2 text-[11.5px] text-[#A8271E] flex items-center justify-between">
            <span>Sai chữ ký ECDSA / Replay</span>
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
                Sản lượng điện mặt trời theo giờ (kWh)
              </h2>
              <p className="text-[12px] text-[#556250]">
                Đối chiếu tự động từng giờ giữa 3 nguồn độc lập · Ngưỡng lệch theo giờ IoT vs Công tơ ≤{' '}
                {formatNum(site.nguong_lech_pct, 1)}%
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
                        Ngày {d}
                      </option>
                    ))}
                    {uniqueDates.length > 1 && (
                      <option value="all">Tất cả ({uniqueDates.length} ngày)</option>
                    )}
                  </select>
                </label>
              )}
              <button
                type="button"
                onClick={() => onNavigate('hourly')}
                className="text-[12px] font-semibold text-[#2A581B] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Xem bảng chi tiết
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="h-[300px] sm:h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 24, right: 8, left: -10, bottom: 4 }}>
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
                  width={64}
                />
                <Tooltip
                  cursor={{ fill: '#EEF4E4' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="bg-[#1D251A] text-white px-3 py-2.5 rounded-[4px] border border-[#3B6E22] text-[12px] space-y-1">
                        <div className="font-bold text-[#F2A922] border-b border-white/15 pb-1">
                          {d.date} · Khung giờ {d.hourLabel}
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">Tổng phát (Inverter):</span>
                          <span className="font-semibold">{formatNum(d.tong_phat_kwh, 1)} kWh</span>
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">Tự dùng tại chỗ:</span>
                          <span className="font-semibold text-[#9CE25B]">
                            {d.trang_thai === 'bat_thuong_vat_ly'
                              ? 'Loại trừ (vật lý)'
                              : `${formatNum(d.tu_dung_kwh, 1)} kWh`}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">Bán lưới EVN / IoT:</span>
                          <span>
                            {formatNum(d.ban_luoi_kwh, 1)} / {formatNum(d.giam_sat_kwh, 1)} kWh
                          </span>
                        </div>
                        <div className="pt-1 border-t border-white/15 text-[11.5px] font-semibold">
                          {d.flagged ? (
                            <span className="text-[#F6BE58]">
                              ⚑{' '}
                              {d.trang_thai === 'bat_thuong_vat_ly'
                                ? 'Bất thường vật lý — loại khỏi hồ sơ'
                                : d.trang_thai === 'thieu_du_lieu'
                                  ? 'Thiếu dữ liệu nguồn — loại khỏi hồ sơ'
                                  : `Bị gắn cờ: lệch nguồn ${formatNum(d.lech_pct, 1)}%`}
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
                Khớp 3 nguồn (tự động)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#2B8A7E] rounded-[2px] inline-block" />
                Đã giải trình
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#7C5CBF] rounded-[2px] inline-block" />
                Nhập tay thay thế
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#E59A1A] rounded-[2px] inline-block" />
                Lệch nguồn
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#C8372D] rounded-[2px] inline-block" />
                Bất thường / Thiếu nguồn
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#2A581B]">
              Tự dùng = Tổng phát − Bán lưới
            </span>
          </div>
        </section>

        <section className="xl:col-span-4 bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-3">
            <div className="pb-2.5 border-b border-[#E5ECD9] flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#1D251A]">Cảnh báo &amp; nhật ký</h2>
              <span className="text-[11px] font-mono text-[#556250] uppercase">Trực tiếp</span>
            </div>

            <div className="bg-[#FDF0EF] border border-[#E7B5B1] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-3.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#A8271E]">
                <ShieldX className="w-4 h-4 shrink-0" />
                Bản ghi giả bị từ chối ({kpis.ban_ghi_bi_tu_choi})
              </div>
              <p className="mt-1 text-[12px] text-[#59231F] leading-relaxed">
                <span className="font-mono font-semibold">
                  {latestRejected ? formatDateTimeVn(latestRejected.server_received_at) : '—'}
                </span>{' '}
                ·{' '}
                {latestRejected?.reject_reason ||
                  'Chữ ký thiết bị không khớp, bản ghi không được ghi vào kho.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tamper')}
                className="mt-2 text-[11.5px] font-semibold text-[#A8271E] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Mở nhật ký chống sửa
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="bg-[#FEF6E4] border border-[#ECCD8A] border-l-[4px] border-l-[#E59A1A] rounded-[4px] p-3.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#945804]">
                <Flag className="w-4 h-4 shrink-0" />
                {allFlaggedHours.length > 0
                  ? `${allFlaggedHours.length} khung giờ bị gắn cờ`
                  : 'Tất cả các giờ đã khớp nguồn'}
              </div>
              <p className="mt-1 text-[12px] text-[#5C3B09] leading-relaxed">
                {allFlaggedHours.length > 0
                  ? `Khung giờ ${flaggedLabelList}: không tự động đưa vào hồ sơ khi chưa đạt đối chiếu.`
                  : 'Không còn khung giờ nào chờ giải trình.'}
              </p>
              {allFlaggedHours.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('reconciliation')}
                  className="mt-2 text-[11.5px] font-semibold text-[#945804] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {canEdit ? 'Mở Đối chiếu & Giải trình' : 'Xem chi tiết đối chiếu'}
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
                    Hồ sơ sẵn sàng xuất ({passedGates}/{totalGates} điều kiện đạt)
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 shrink-0" />
                    Hồ sơ đang bị khóa ({passedGates}/{totalGates} điều kiện đạt)
                  </>
                )}
              </div>
              <p className="mt-1 text-[12px] text-[#32452A] leading-relaxed">
                {!export_blocked
                  ? 'Đạt cả 4 điều kiện: chuỗi SHA-256 toàn vẹn, biên bản EVN < 2%, mốc tròn giờ không trùng lặp và không có bất thường vật lý.'
                  : block_reason}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('dossier')}
                className={`mt-2 text-[11.5px] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer ${
                  !export_blocked ? 'text-[#2A581B]' : 'text-[#A8271E]'
                }`}
              >
                Xem hồ sơ I-REC &amp; Scope 2
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="border-t border-[#E5ECD9] pt-3 space-y-2 text-[11.5px] text-[#556250]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1D251A]">
                <Cpu className="w-3.5 h-3.5 text-[#2A581B]" />
                Bộ giám sát {mainDevice?.dev_id || 'GW01'}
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
                Xác nhận mã băm gần nhất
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
