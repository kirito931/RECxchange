import {
  AlertOctagon,
  Calendar,
  Lightbulb,
  Play,
  Power,
  ShieldX,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import {
  formatDateVn,
  formatHourRange,
  formatNum,
  formatTimeShort,
  recordStatusDisplay,
} from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { DashboardPayload, UserRole } from '../types/recx';

interface HourlyOutputPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export function HourlyOutputPage({
  dashboard,
  role,
  onRefresh,
  onNotify,
}: HourlyOutputPageProps) {
  const { lang, t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [inverterW, setInverterW] = useState(dashboard.demo_mode.mock_inverter_w);
  const [autoStream, setAutoStream] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('all');

  const canDemoHardware = role === 'nha_may' || role === 'quan_tri';
  const isAdmin = role === 'quan_tri';

  const { demo_mode, effective_hourly } = dashboard;
  const latestPoint = demo_mode.points[demo_mode.points.length - 1];

  const uniqueDates = Array.from(new Set(effective_hourly.map((r) => formatDateVn(r.bat_dau))));
  const filteredRows =
    selectedDate === 'all'
      ? effective_hourly
      : effective_hourly.filter((r) => formatDateVn(r.bat_dau) === selectedDate);

  useEffect(() => {
    if (!autoStream || !canDemoHardware) return;
    const timer = window.setInterval(() => {
      void api
        .triggerDemoTick('normal')
        .then(() => onRefresh())
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoStream, canDemoHardware, onRefresh]);

  async function toggleDemoMode() {
    setBusy(true);
    try {
      const nextEnabled = !demo_mode.enabled;
      await api.updateDemoConfig({
        enabled: nextEnabled,
        mock_inverter_w: inverterW,
      });
      setAutoStream(nextEnabled);
      onRefresh();
      onNotify(
        nextEnabled
          ? t('Đã bật Demo Mode — nhận gói tin mỗi 5 giây.', 'Demo Mode enabled — 5s telemetry stream.')
          : t('Đã tắt Demo Mode.', 'Demo Mode disabled.')
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : t('Lỗi cấu hình Demo Mode', 'Failed to update Demo Mode'),
        'err'
      );
    } finally {
      setBusy(false);
    }
  }

  async function runScenario(
    scenario: 'bulb_on_100w' | 'bulb_on_200w' | 'over_export_flag' | 'forged_sig'
  ) {
    setBusy(true);
    try {
      if (inverterW !== demo_mode.mock_inverter_w) {
        await api.updateDemoConfig({ enabled: true, mock_inverter_w: inverterW });
      }
      const outcome = await api.triggerDemoTick(scenario);
      onRefresh();
      const seqNum = outcome?.log?.seq ?? '';
      const labels = {
        bulb_on_100w: t(
          `Gói #${seqNum} (tải 100W · ECDSA hợp lệ) — điện tự dùng tăng.`,
          `Packet #${seqNum} (100W load · valid ECDSA) — self-use increased.`
        ),
        bulb_on_200w: t(
          `Gói #${seqNum} (tải 200W · ECDSA hợp lệ) — điện tự dùng tăng theo tải.`,
          `Packet #${seqNum} (200W load · valid ECDSA) — self-use increased with load.`
        ),
        over_export_flag: t(
          `Gói #${seqNum} (phát lưới > Inverter) — gắn cờ lỗi vật lý.`,
          `Packet #${seqNum} (export > Inverter) — flagged physical violation.`
        ),
        forged_sig: t(
          `Gói giả #${seqNum} sai chữ ký ECDSA P-256 — đã từ chối và ghi nhật ký.`,
          `Forged packet #${seqNum} (invalid ECDSA P-256) — rejected and logged.`
        ),
      };
      onNotify(
        labels[scenario],
        scenario === 'forged_sig' || scenario === 'over_export_flag' ? 'err' : 'ok'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : t('Không thực hiện được kịch bản', 'Scenario execution failed'),
        'err'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {canDemoHardware && (
        <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
          <div className="bg-[#EEF4E4] border-b border-[#CFDABC] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Lightbulb className="w-4 h-4 text-[#C8820E] shrink-0" />
              <div>
                <h2 className="text-[14px] font-bold text-[#1D251A]">
                  {t('Demo phần cứng thời gian thực (ESP32-S3)', 'Real-time Hardware Demo (ESP32-S3)')}
                </h2>
                <p className="text-[11.5px] text-[#556250]">
                  {t(
                    'Chu kỳ 5 giây/gói hoặc chạy thử trực tiếp từng kịch bản tải và tấn công.',
                    '5-second telemetry cadence or trigger load & tamper scenarios directly.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="text-[12px] text-[#556250] flex items-center gap-1.5">
                {t('Inverter (Điểm A):', 'Inverter (Point A):')}
                <input
                  type="number"
                  min={50}
                  max={50000}
                  step={50}
                  value={inverterW}
                  onChange={(e) => setInverterW(Number(e.target.value))}
                  className="w-20 px-2 py-1 bg-white border border-[#CFDABC] rounded-[4px] font-mono text-[12px] text-right tabular-nums"
                />
                <span className="font-mono text-[12px]">W</span>
              </label>
              <button
                type="button"
                onClick={toggleDemoMode}
                disabled={busy}
                className={`px-3 py-1.5 rounded-[4px] text-[12px] font-semibold inline-flex items-center gap-1.5 border cursor-pointer disabled:opacity-50 ${
                  demo_mode.enabled
                    ? 'bg-[#2A581B] text-white border-[#1F4413]'
                    : 'bg-white text-[#2A581B] border-[#2A581B] hover:bg-[#EEF4E4]'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {demo_mode.enabled
                  ? autoStream
                    ? t('Đang phát tự động (5s)', 'Streaming (5s)')
                    : t('Đang bật Demo Mode', 'Demo Mode ON')
                  : t('Bật Demo Mode (5s)', 'Start Demo Mode (5s)')}
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => runScenario('bulb_on_100w')}
                className={`px-3 py-2 text-[12px] font-semibold border rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  demo_mode.enabled && !demo_mode.reverse_export_dpdt && demo_mode.bulb_load_w === 100
                    ? 'bg-[#2A581B] hover:bg-[#1F4413] text-white border-[#1F4413]'
                    : 'bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border-[#B8D496]'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                {t('Bật đèn 100W', '100W Load')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runScenario('bulb_on_200w')}
                className={`px-3 py-2 text-[12px] font-semibold border rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  demo_mode.enabled && !demo_mode.reverse_export_dpdt && demo_mode.bulb_load_w === 200
                    ? 'bg-[#2A581B] hover:bg-[#1F4413] text-white border-[#1F4413]'
                    : 'bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border-[#B8D496]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-[#E59A1A]" />
                {t('Bật đèn 200W (Tăng tự dùng)', '200W Load (Higher self-use)')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runScenario('over_export_flag')}
                className="px-3 py-2 text-[12px] font-semibold bg-[#FEF6E4] hover:bg-[#FCEAC2] text-[#945804] border border-[#E59A1A] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                {t('Đảo chiều DPDT: Phát lưới > Inverter', 'DPDT Reverse: Export > Inverter')}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runScenario('forged_sig')}
                  className="px-3 py-2 text-[12px] font-semibold bg-[#FDF0EF] hover:bg-[#FADBD8] text-[#A8271E] border border-[#E4A19C] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldX className="w-3.5 h-3.5" />
                  {t('Gửi gói giả sai chữ ký ECDSA', 'Send Forged ECDSA Packet')}
                </button>
              )}
            </div>

            {latestPoint && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-3">
                  <div className="text-[11px] text-[#556250] uppercase">
                    {t('Inverter (Điểm A)', 'Inverter (Point A)')}
                  </div>
                  <div className="text-[19px] font-bold text-[#1D251A] tabular-nums">
                    {formatNum(latestPoint.inverter_w, 0, lang)} W
                  </div>
                </div>
                <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-3">
                  <div className="text-[11px] text-[#556250] uppercase">
                    {t('Phát lên lưới (Điểm B)', 'Grid Export (Point B)')}
                  </div>
                  <div className="text-[19px] font-bold text-[#C8820E] tabular-nums">
                    {formatNum(latestPoint.export_w, 0, lang)} W
                  </div>
                </div>
                <div className="border border-[#B8D496] bg-[#EEF4E4] rounded-[4px] p-3">
                  <div className="text-[11px] text-[#2A581B] uppercase font-semibold">
                    {t('Điện tự dùng', 'Self-consumption')}
                  </div>
                  <div className="text-[19px] font-bold text-[#2A581B] tabular-nums">
                    {formatNum(latestPoint.self_consumed_w, 0, lang)} W
                  </div>
                </div>
                <div
                  className={`border rounded-[4px] p-3 ${
                    latestPoint.flagged
                      ? 'border-[#C8372D] bg-[#FDF0EF] text-[#A8271E]'
                      : 'border-[#CFDABC] bg-[#FAFBF5] text-[#2A581B]'
                  }`}
                >
                  <div className="text-[11px] uppercase font-semibold">
                    {t('Gói', 'Packet')} #{latestPoint.seq}
                  </div>
                  <div className="text-[12.5px] font-bold mt-1">
                    {latestPoint.flagged
                      ? t('Lỗi vật lý', 'Physical error')
                      : t('Hợp lệ · ECDSA', 'Valid · ECDSA')}
                  </div>
                </div>
              </div>
            )}

            {latestPoint?.flagged && (
              <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] px-3.5 py-2.5 text-[12.5px] text-[#A8271E] font-medium">
                {lang === 'en'
                  ? `Grid export (${Math.round(latestPoint.export_w)} W) exceeds Inverter output (${latestPoint.inverter_w} W).`
                  : latestPoint.flag_reason}
              </div>
            )}

            {demo_mode.points.length > 0 && (
              <div className="h-[190px] w-full border border-[#E5ECD9] rounded-[4px] p-2 bg-[#FAFBF5]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={demo_mode.points.map((p) => ({
                      time: formatTimeShort(p.ts),
                      self_consumed_w: p.self_consumed_w,
                      export_w: p.export_w,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5ECD9" />
                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#556250' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#556250' }} unit="W" />
                    <Tooltip />
                    <Area
                      type="stepAfter"
                      dataKey="self_consumed_w"
                      name={t('Tự dùng (W)', 'Self-use (W)')}
                      stroke="#2A581B"
                      fill="#B8D496"
                      fillOpacity={0.55}
                      strokeWidth={2}
                    />
                    <Area
                      type="stepAfter"
                      dataKey="export_w"
                      name={t('Phát lưới (W)', 'Export (W)')}
                      stroke="#E59A1A"
                      fill="#FEF6E4"
                      fillOpacity={0.5}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#CFDABC] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-bold text-[#1D251A]">
              {t('Dữ liệu sản lượng theo giờ', 'Hourly generation ledger')}
            </h2>
            <p className="text-[12px] text-[#556250]">
              {t(
                'UTC+7 · Mốc tròn giờ · Tự dùng = Tổng phát − Bán lưới',
                'UTC+7 · Whole-hour slots · Self-use = Generation − Export'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#556250]">
              <Calendar className="w-3.5 h-3.5 text-[#2A581B]" />
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2.5 py-1 bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] text-[12px] font-medium text-[#1D251A]"
              >
                <option value="all">
                  {t(
                    `Tất cả ngày (${effective_hourly.length} giờ)`,
                    `All dates (${effective_hourly.length}h)`
                  )}
                </option>
                {uniqueDates.map((d) => (
                  <option key={d} value={d}>
                    {t('Ngày', 'Date')} {d}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] border-collapse">
            <thead>
              <tr className="bg-[#2A581B] text-white text-left text-[11px] uppercase tracking-[0.03em]">
                <th className="py-2.5 px-3 font-semibold">{t('Mã hệ', 'Site')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('Ngày', 'Date')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('Khung giờ (UTC+7)', 'Hour (UTC+7)')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('Tổng phát (kWh)', 'Gen (kWh)')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('Bán lưới EVN', 'EVN Export')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('IoT kiểm tra', 'IoT Check')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('Lệch (%)', 'Diff (%)')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('Tự dùng (kWh)', 'Self-use (kWh)')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('Mua lưới', 'Import')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('Nguồn', 'Sources')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('Mức', 'Gran.')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('Trạng thái', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECD9]">
              {filteredRows.map((r) => {
                const st = recordStatusDisplay(r, lang);
                const isFlagged = r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh';
                return (
                  <tr
                    key={`${r.id}-${r.chain_index}`}
                    className={isFlagged ? 'bg-[#FEFBF2]' : 'hover:bg-[#F9FAF4]'}
                  >
                    <td className="py-2.5 px-3 font-mono text-[11.5px] font-semibold text-[#2A581B] whitespace-nowrap">
                      {r.ma_he}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11.5px] text-[#556250] whitespace-nowrap">
                      {formatDateVn(r.bat_dau)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-[#1D251A] whitespace-nowrap">
                      {formatHourRange(r.bat_dau, r.ket_thuc)}
                      {r.record_type === 'dieu_chinh' && (
                        <span className="ml-1.5 text-[10px] px-1 py-0.5 bg-[#E3F1E8] text-[#1E5631] border border-[#9EC8AE] rounded-[2px]">
                          {r.adjustment_reason?.startsWith('[Thay thế')
                            ? t('THAY THẾ', 'REPLACED')
                            : t('ĐIỀU CHỈNH', 'ADJUSTED')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                      {formatNum(r.tong_phat_kwh, 1, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatNum(r.ban_luoi_kwh, 1, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatNum(r.giam_sat_ban_luoi_kwh, 1, lang)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right tabular-nums font-mono font-semibold ${
                        (r.lech_nguon_pct ?? 0) > dashboard.site.nguong_lech_pct
                          ? 'text-[#C8820E]'
                          : 'text-[#556250]'
                      }`}
                    >
                      {r.lech_nguon_pct !== null ? `${formatNum(r.lech_nguon_pct, 1, lang)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#2A581B]">
                      {formatNum(r.tu_dung_kwh, 1, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#556250]">
                      {formatNum(r.mua_luoi_kwh, 1, lang)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#556250] whitespace-nowrap">
                      {r.nguon_tong_phat} / {r.nguon_ban_luoi}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] uppercase whitespace-nowrap">
                      {r.muc_du_lieu === 'gio' ? t('Giờ', 'Hour') : t('Tháng', 'Month')}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border whitespace-nowrap ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
                      {(r.adjustment_reason || r.evidence_note) && (
                        <div className="mt-1 text-[11px] text-[#455540] leading-snug max-w-[260px]">
                          {r.adjustment_reason && (
                            <div>
                              <strong>{t('Lý do:', 'Reason:')}</strong> {r.adjustment_reason}
                            </div>
                          )}
                          {r.evidence_note && (
                            <div className="text-[#2A581B]">
                              <strong>{t('Bằng chứng:', 'Evidence:')}</strong> {r.evidence_note}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
