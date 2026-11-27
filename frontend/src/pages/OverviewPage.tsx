import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Flag,
  Lock,
  ShieldX,
} from 'lucide-react';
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
import { ROLE_META, formatDateVn, formatHourLabel, formatNum, formatTimeShort } from '../lib/format';
import type { DashboardPayload, NavTab, UserRole } from '../types/recx';

interface OverviewPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewPage({ dashboard, role, onNavigate }: OverviewPageProps) {
  const { kpis, effective_hourly, raw_telemetry_logs, hash_anchors, devices, site, chain_integrity } =
    dashboard;
  const canEdit = ROLE_META[role].canEdit;

  const chartData = effective_hourly.map((r) => ({
    label: `${formatHourLabel(r.bat_dau)}`,
    date: formatDateVn(r.bat_dau),
    tong_phat_kwh: r.tong_phat_kwh ?? 0,
    tu_dung_kwh: r.tu_dung_kwh ?? 0,
    ban_luoi_kwh: r.ban_luoi_kwh ?? 0,
    giam_sat_kwh: r.giam_sat_ban_luoi_kwh ?? 0,
    flagged: r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh',
    trang_thai: r.trang_thai,
    lech_pct: r.lech_nguon_pct,
  }));

  const flaggedHours = effective_hourly.filter(
    (r) => r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh'
  );
  const flaggedLabelList = flaggedHours
    .map((r) => `${formatHourLabel(r.bat_dau)} (${formatDateVn(r.bat_dau).slice(0, 5)})`)
    .join(', ');
  const latestRejected = raw_telemetry_logs.find((l) => l.verification_status === 'rejected');
  const mainDevice = devices[0];
  const latestAnchor = hash_anchors[0];

  return (
    <div className="space-y-5">
      {!chain_integrity.valid && (
        <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13px] text-[#A8271E]">
            <strong>CẢNH BÁO TOÀN VẸN DỮ LIỆU:</strong> Phát hiện can thiệp tại bản ghi{' '}
            <strong>#{chain_integrity.broken_indices.join(', #')}</strong>. Hệ thống đã tự động khóa
            tính năng tổng hợp và xuất hồ sơ điện sạch.
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tamper')}
            className="px-3 py-1.5 text-[12px] font-semibold bg-[#C8372D] text-white rounded-[4px] cursor-pointer"
          >
            Mở Nhật ký chống sửa
          </button>
        </div>
      )}

      {/* 4 thẻ KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#2A581B] rounded-[4px] p-4">
          <div className="text-[12px] font-medium text-[#556250]">Tổng sản lượng phát</div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#1D251A] tabular-nums leading-none">
            {formatNum(kpis.san_luong_trong_ngay_kwh, 0)}{' '}
            <span className="text-[15px] font-semibold text-[#556250]">kWh</span>
          </div>
          <div className="mt-2 text-[11.5px] font-medium tabular-nums">
            {chain_integrity.valid ? (
              <span className="text-[#2A581B]">
                Tự dùng đủ điều kiện: {formatNum(kpis.tu_dung_hop_le_kwh, 1)} kWh
              </span>
            ) : (
              <span className="text-[#A8271E]">Đang khóa hồ sơ (chuỗi bị lỗi)</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#CFDABC] border-t-[3px] border-t-[#68A82E] rounded-[4px] p-4">
          <div className="text-[12px] font-medium text-[#556250]">Giờ khớp đủ 3 nguồn</div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#2A581B] tabular-nums leading-none">
            {kpis.gio_khop_du_3_nguon}{' '}
            <span className="text-[17px] text-[#7D8C75] font-semibold">
              / {kpis.tong_gio_co_nang}
            </span>
          </div>
          <div className="mt-2 text-[11.5px] text-[#556250]">
            Inverter · Công tơ EVN · Bộ giám sát IoT
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reconciliation')}
          className="text-left bg-white hover:bg-[#FEFBF3] border border-[#CFDABC] border-t-[3px] border-t-[#E59A1A] rounded-[4px] p-4 cursor-pointer transition-colors"
        >
          <div className="text-[12px] font-medium text-[#556250]">Giờ bị gắn cờ</div>
          <div className="mt-1.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-[#C8820E] tabular-nums leading-none">
            {kpis.gio_bi_gan_co}
          </div>
          <div className="mt-2 text-[11.5px] text-[#9E6005] flex items-center justify-between">
            <span>Không tự động vào hồ sơ</span>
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
            <button
              type="button"
              onClick={() => onNavigate('hourly')}
              className="text-[12px] font-semibold text-[#2A581B] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Xem bảng chi tiết theo giờ
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-[300px] sm:h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 24, right: 8, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E6EDD9" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#556250', fontSize: 11.5, fontFamily: 'Lexend' }}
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
                          {d.date} · Khung giờ {d.label}
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">Tổng phát (Inverter):</span>
                          <span className="font-semibold">{formatNum(d.tong_phat_kwh, 1)} kWh</span>
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">Tự dùng tại chỗ:</span>
                          <span className="font-semibold text-[#9CE25B]">
                            {formatNum(d.tu_dung_kwh, 1)} kWh
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 tabular-nums">
                          <span className="text-[#C8D9BA]">Bán lưới EVN / IoT:</span>
                          <span>
                            {formatNum(d.ban_luoi_kwh, 1)} / {formatNum(d.giam_sat_kwh, 1)} kWh
                          </span>
                        </div>
                        {d.flagged && (
                          <div className="pt-1 text-[#F6BE58] font-semibold">
                            ⚑ Bị gắn cờ: lệch nguồn {formatNum(d.lech_pct, 1)}%
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar dataKey="tong_phat_kwh" radius={[2, 2, 0, 0]} maxBarSize={38}>
                  {chartData.map((entry, idx) => (
                    <Cell key={`bar-${idx}`} fill={entry.flagged ? '#E59A1A' : '#68A82E'} />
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
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 bg-[#68A82E] rounded-[2px] inline-block" />
                Khớp đủ nguồn kiểm tra
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 bg-[#E59A1A] rounded-[2px] inline-block" />
                Bị gắn cờ: lệch giữa các nguồn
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
                  {latestRejected ? formatTimeShort(latestRejected.server_received_at).slice(0, 5) : '—'}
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
                {flaggedHours.length > 0
                  ? `${flaggedHours.length} khung giờ bị gắn cờ`
                  : 'Tất cả các giờ đã khớp nguồn'}
              </div>
              <p className="mt-1 text-[12px] text-[#5C3B09] leading-relaxed">
                {flaggedHours.length > 0
                  ? `Khung giờ ${flaggedLabelList}: số liệu vượt ngưỡng đối chiếu theo giờ, không tự động đưa vào hồ sơ khi chưa giải trình.`
                  : 'Không còn khung giờ nào chờ giải trình.'}
              </p>
              {flaggedHours.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('reconciliation')}
                  className="mt-2 text-[11.5px] font-semibold text-[#945804] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {canEdit ? 'Giải trình ngay' : 'Xem chi tiết đối chiếu'}
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            <div
              className={`border border-l-[4px] rounded-[4px] p-3.5 ${
                chain_integrity.valid
                  ? 'bg-[#EEF4E4] border-[#C3D8A4] border-l-[#2A581B]'
                  : 'bg-[#FDF0EF] border-[#E7B5B1] border-l-[#C8372D]'
              }`}
            >
              <div
                className={`flex items-center gap-2 text-[13px] font-bold ${
                  chain_integrity.valid ? 'text-[#2A581B]' : 'text-[#A8271E]'
                }`}
              >
                {chain_integrity.valid ? (
                  <>
                    <FileCheck2 className="w-4 h-4 shrink-0" />
                    Hồ sơ sẵn sàng xuất
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 shrink-0" />
                    Hồ sơ đang bị khóa
                  </>
                )}
              </div>
              <p className="mt-1 text-[12px] text-[#32452A] leading-relaxed">
                {chain_integrity.valid
                  ? 'Ghi rõ mức dữ liệu (đo trực tiếp theo giờ) và mức xác minh (chưa có bên thứ ba). Chỉ đưa phần tự dùng đã qua kiểm tra SHA-256.'
                  : 'Chuỗi mã băm SHA-256 phát hiện can thiệp dữ liệu. Không cho phép xuất hồ sơ cho đến khi toàn vẹn được đảm bảo.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('dossier')}
                className={`mt-2 text-[11.5px] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer ${
                  chain_integrity.valid ? 'text-[#2A581B]' : 'text-[#A8271E]'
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
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                {chain_integrity.valid ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#68A82E]" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#C8372D]" />
                )}
                Xác nhận mã băm gần nhất
              </span>
              <span className="font-mono text-[11px]">
                {latestAnchor ? formatTimeShort(latestAnchor.sent_at) : '—'}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
