import {
  AlertOctagon,
  Lightbulb,
  Play,
  Power,
  ShieldX,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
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
  ROLE_META,
  formatHourRange,
  formatNum,
  formatTimeShort,
  statusMeta,
} from '../lib/format';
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
  const [busy, setBusy] = useState(false);
  const [inverterW, setInverterW] = useState(dashboard.demo_mode.mock_inverter_w);
  const canEdit = ROLE_META[role].canEdit;

  const { demo_mode, effective_hourly } = dashboard;
  const latestPoint = demo_mode.points[demo_mode.points.length - 1];

  async function toggleDemoMode() {
    setBusy(true);
    try {
      await api.updateDemoConfig(role, {
        enabled: !demo_mode.enabled,
        mock_inverter_w: inverterW,
      });
      onRefresh();
      onNotify(
        !demo_mode.enabled
          ? 'Đã bật Chế độ Demo "Bật đèn" (chu kỳ 5 giây/gói).'
          : 'Đã tắt Chế độ Demo.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi cấu hình', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function runScenario(
    scenario: 'bulb_on_100w' | 'bulb_on_200w' | 'over_export_flag' | 'forged_sig'
  ) {
    setBusy(true);
    try {
      await api.updateDemoConfig(role, { enabled: true, mock_inverter_w: inverterW });
      await api.triggerDemoTick(role, scenario);
      onRefresh();
      const labels = {
        bulb_on_100w: 'ESP32 đã gửi gói tải đèn 100W (ký ECDSA hợp lệ) — điện tự dùng đã tăng!',
        bulb_on_200w: 'ESP32 đã gửi gói tải đèn 200W (ký ECDSA hợp lệ) — điện tự dùng tăng mạnh!',
        over_export_flag: 'Phát hiện phát ngược lưới > sản lượng Inverter — đã gắn cờ báo đỏ!',
        forged_sig: 'Gói tin sai chữ ký ECDSA P-256 đã bị chặn & ghi vào nhật ký từ chối!',
      };
      onNotify(labels[scenario], scenario === 'forged_sig' || scenario === 'over_export_flag' ? 'err' : 'ok');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thực hiện được', 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Khung Chế độ Demo "Bật đèn thì điện tự dùng tăng" (Hợp đồng IT-06 với Khoa) */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="bg-[#EEF4E4] border-b border-[#CFDABC] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lightbulb className="w-4 h-4 text-[#C8820E]" />
            <div>
              <h2 className="text-[14px] font-bold text-[#1D251A]">
                Chế độ Demo Phần cứng Realtime — Kịch bản "Bật đèn thì điện tự dùng tăng" (IT-06)
              </h2>
              <p className="text-[11.5px] text-[#556250]">
                Nhận gói tin mỗi 5 giây từ mạch ESP32-S3 của Khoa (MQTT TLS / HTTP POST) hoặc chạy mô phỏng trực tiếp ngay tại đây.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="text-[12px] text-[#556250] flex items-center gap-1.5">
              Inverter giả lập (Điểm A):
              <input
                type="number"
                min={50}
                max={50000}
                step={50}
                disabled={!canEdit}
                value={inverterW}
                onChange={(e) => setInverterW(Number(e.target.value))}
                className="w-24 px-2 py-1 bg-white border border-[#CFDABC] rounded-[4px] font-mono text-[12px] text-right tabular-nums"
              />
              <span className="font-mono text-[12px]">W</span>
            </label>
            <button
              onClick={toggleDemoMode}
              disabled={busy || !canEdit}
              className={`px-3 py-1.5 rounded-[4px] text-[12px] font-semibold inline-flex items-center gap-1.5 border cursor-pointer disabled:opacity-50 ${
                demo_mode.enabled
                  ? 'bg-[#2A581B] text-white border-[#1F4413]'
                  : 'bg-white text-[#2A581B] border-[#2A581B] hover:bg-[#EEF4E4]'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {demo_mode.enabled ? 'Đang bật Demo Mode' : 'Bật Demo Mode'}
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Nút bấm kịch bản kiểm thử nhanh */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              disabled={busy || !canEdit}
              onClick={() => runScenario('bulb_on_100w')}
              className="px-3 py-2 text-[12px] font-semibold bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border border-[#B8D496] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              Bật đèn 100W (Ký ECDSA thật)
            </button>
            <button
              disabled={busy || !canEdit}
              onClick={() => runScenario('bulb_on_200w')}
              className="px-3 py-2 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white border border-[#1F4413] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5 text-[#F2A922]" />
              Bật đèn 200W (Tăng tự dùng)
            </button>
            <button
              disabled={busy || !canEdit}
              onClick={() => runScenario('over_export_flag')}
              className="px-3 py-2 text-[12px] font-semibold bg-[#FEF6E4] hover:bg-[#FCEAC2] text-[#945804] border border-[#E59A1A] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              Đảo chiều DPDT: Bơm phát lưới &gt; Inverter
            </button>
            <button
              disabled={busy || !canEdit}
              onClick={() => runScenario('forged_sig')}
              className="px-3 py-2 text-[12px] font-semibold bg-[#FDF0EF] hover:bg-[#FADBD8] text-[#A8271E] border border-[#E4A19C] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ShieldX className="w-3.5 h-3.5" />
              Gửi gói giả sai chữ ký ECDSA
            </button>
          </div>

          {/* Hiển thị thông số tức thời của Demo Mode */}
          {latestPoint && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-3">
                <div className="text-[11px] text-[#556250] uppercase">Inverter (Điểm A)</div>
                <div className="text-[20px] font-bold text-[#1D251A] tabular-nums">
                  {formatNum(latestPoint.inverter_w, 0)} W
                </div>
              </div>
              <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-3">
                <div className="text-[11px] text-[#556250] uppercase">Phát lên lưới (Điểm B)</div>
                <div className="text-[20px] font-bold text-[#C8820E] tabular-nums">
                  {formatNum(latestPoint.export_w, 0)} W
                </div>
              </div>
              <div className="border border-[#B8D496] bg-[#EEF4E4] rounded-[4px] p-3">
                <div className="text-[11px] text-[#2A581B] uppercase font-semibold">
                  Điện tự dùng (E_tự_dùng)
                </div>
                <div className="text-[20px] font-bold text-[#2A581B] tabular-nums">
                  {formatNum(latestPoint.self_consumed_w, 0)} W
                </div>
              </div>
              <div
                className={`border rounded-[4px] p-3 ${
                  latestPoint.flagged
                    ? 'border-[#C8372D] bg-[#FDF0EF] text-[#A8271E]'
                    : 'border-[#CFDABC] bg-[#FAFBF5] text-[#2A581B]'
                }`}
              >
                <div className="text-[11px] uppercase font-semibold">Trạng thái gói #{latestPoint.seq}</div>
                <div className="text-[13px] font-bold mt-1">
                  {latestPoint.flagged ? 'BÁO ĐỎ: Bất thường vật lý' : 'Hợp lệ · Chữ ký ECDSA PASS'}
                </div>
              </div>
            </div>
          )}

          {latestPoint?.flagged && (
            <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] px-3.5 py-2.5 text-[12.5px] text-[#A8271E] font-medium">
              {latestPoint.flag_reason}
            </div>
          )}

          {demo_mode.points.length > 0 && (
            <div className="h-[190px] w-full border border-[#E5ECD9] rounded-[4px] p-2 bg-[#FAFBF5]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={demo_mode.points.map((p) => ({
                    time: formatTimeShort(p.ts),
                    inverter_w: p.inverter_w,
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
                    name="Tự dùng (W)"
                    stroke="#2A581B"
                    fill="#B8D496"
                    fillOpacity={0.55}
                    strokeWidth={2}
                  />
                  <Area
                    type="stepAfter"
                    dataKey="export_w"
                    name="Phát lưới (W)"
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

      {/* Bảng 12 trường bản ghi theo giờ đúng chuẩn Slide B4a */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#CFDABC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#1D251A]">
              Bảng dữ liệu chuẩn hóa theo giờ (12 trường chuẩn RECxchange)
            </h2>
            <p className="text-[12px] text-[#556250]">
              Mọi bản ghi dùng giờ Việt Nam (UTC+7) và mốc tròn giờ · Công thức: Tự dùng = Tổng phát − Bán lưới
            </p>
          </div>
          <span className="font-mono text-[11.5px] px-2.5 py-1 bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[3px]">
            {effective_hourly.length} khung giờ hiệu lực
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] border-collapse">
            <thead>
              <tr className="bg-[#2A581B] text-white text-left text-[11.5px] uppercase tracking-[0.03em]">
                <th className="py-2.5 px-3 font-semibold">Khung giờ (UTC+7)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Tổng phát (kWh)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Bán lưới EVN</th>
                <th className="py-2.5 px-3 font-semibold text-right">IoT kiểm tra</th>
                <th className="py-2.5 px-3 font-semibold text-right">Lệch (%)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Tự dùng (kWh)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Mua lưới</th>
                <th className="py-2.5 px-3 font-semibold">Nguồn</th>
                <th className="py-2.5 px-3 font-semibold">Mức</th>
                <th className="py-2.5 px-3 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECD9]">
              {effective_hourly.map((r) => {
                const st = statusMeta(r.trang_thai);
                const isFlagged = r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh';
                return (
                  <tr
                    key={`${r.id}-${r.chain_index}`}
                    className={isFlagged ? 'bg-[#FEFBF2]' : 'hover:bg-[#F9FAF4]'}
                  >
                    <td className="py-2.5 px-3 font-mono font-medium text-[#1D251A] whitespace-nowrap">
                      {formatHourRange(r.bat_dau, r.ket_thuc)}
                      {r.record_type === 'dieu_chinh' && (
                        <span className="ml-1.5 text-[10px] px-1 py-0.5 bg-[#E3F1E8] text-[#1E5631] border border-[#9EC8AE] rounded-[2px]">
                          ĐIỀU CHỈNH
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                      {formatNum(r.tong_phat_kwh, 1)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatNum(r.ban_luoi_kwh, 1)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatNum(r.giam_sat_ban_luoi_kwh, 1)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right tabular-nums font-mono font-semibold ${
                        (r.lech_nguon_pct ?? 0) > dashboard.site.nguong_lech_pct
                          ? 'text-[#C8820E]'
                          : 'text-[#556250]'
                      }`}
                    >
                      {r.lech_nguon_pct !== null ? `${formatNum(r.lech_nguon_pct, 1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#2A581B]">
                      {formatNum(r.tu_dung_kwh, 1)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#556250]">
                      {formatNum(r.mua_luoi_kwh, 1)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#556250]">
                      {r.nguon_tong_phat} / {r.nguon_ban_luoi}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] uppercase">
                      {r.muc_du_lieu === 'gio' ? 'Giờ' : 'Tháng'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border whitespace-nowrap ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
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
