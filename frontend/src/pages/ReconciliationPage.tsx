import {
  CheckCircle2,
  FileSpreadsheet,
  Flag,
  Receipt,
  Settings2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import { ROLE_META, formatHourRange, formatNum, statusMeta } from '../lib/format';
import type { DashboardPayload, UserRole } from '../types/recx';

interface ReconciliationPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

const SAMPLE_EVN_CSV = `bat_dau,ket_thuc,tong_phat_kwh,ban_luoi_kwh,mua_luoi_kwh,giam_sat_ban_luoi_kwh,nguon_tong_phat,nguon_ban_luoi
2027-01-16T09:00:00+07:00,2027-01-16T10:00:00+07:00,250.5,24.2,98.0,24.5,inverter_api,cong_to
2027-01-16T10:00:00+07:00,2027-01-16T11:00:00+07:00,312.0,30.0,91.5,34.8,inverter_api,cong_to`;

export function ReconciliationPage({
  dashboard,
  role,
  onRefresh,
  onNotify,
}: ReconciliationPageProps) {
  const canEdit = ROLE_META[role].canEdit;
  const isAdmin = role === 'quan_tri';

  const [threshold, setThreshold] = useState(dashboard.site.nguong_lech_pct);
  const [selectedFlagId, setSelectedFlagId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');

  const [csvText, setCsvText] = useState(SAMPLE_EVN_CSV);
  const [granularity, setGranularity] = useState<'gio' | 'thang'>('gio');

  const [evnExport, setEvnExport] = useState(dashboard.monthly_bill.evn_ban_luoi_kwh);
  const [evnImport, setEvnImport] = useState(dashboard.monthly_bill.evn_mua_luoi_kwh);
  const [kyChot, setKyChot] = useState(dashboard.monthly_bill.ky_chot);
  const [busy, setBusy] = useState(false);

  const flaggedRecords = dashboard.effective_hourly.filter(
    (r) => r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh'
  );

  async function handleExplainSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFlagId) return;
    setBusy(true);
    try {
      await api.explainFlaggedRecord(role, selectedFlagId, reason, evidence);
      setSelectedFlagId(null);
      setReason('');
      setEvidence('');
      onRefresh();
      onNotify('Đã tạo bản ghi điều chỉnh nối tiếp vào chuỗi SHA-256 (giữ nguyên bản ghi gốc).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi gửi giải trình', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCsv() {
    setBusy(true);
    try {
      const res = await api.importCsv(role, csvText, granularity);
      onRefresh();
      onNotify(`Đã nạp & đối chiếu tự động ${res.imported} bản ghi (mức: ${granularity === 'gio' ? 'theo giờ' : 'theo tháng — không nội suy'}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi import CSV', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateBill(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updateMonthlyBill(role, evnExport, evnImport, kyChot);
      onRefresh();
      onNotify('Đã đối chiếu lại với biên bản chốt chỉ số điện lực.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi cập nhật biên bản', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateThreshold() {
    setBusy(true);
    try {
      await api.updateThreshold(role, threshold);
      onRefresh();
      onNotify(`Đã cập nhật ngưỡng lệch nguồn mặc định thành ${threshold}%.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Chỉ Quản trị được đổi ngưỡng', 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Thanh quy trình 4 bước đối chiếu (Slide B4b) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {[
          {
            step: '01',
            title: 'Đủ dữ liệu',
            desc: 'Thiếu nguồn nào đánh dấu "thiếu", tuyệt đối không ước tính hay nội suy.',
          },
          {
            step: '02',
            title: 'Hợp lý vật lý',
            desc: 'Ban đêm = 0, không vượt công suất lắp đặt, bán lưới ≤ tổng phát.',
          },
          {
            step: '03',
            title: `Khớp 3 nguồn (≤${dashboard.site.nguong_lech_pct}%)`,
            desc: 'So sánh bán lưới công tơ EVN và Bộ giám sát IoT độc lập tại điểm đấu nối.',
          },
          {
            step: '04',
            title: 'Khớp hóa đơn (<2%)',
            desc: 'Cuối tháng đối chiếu tổng bán lưới với biên bản chốt chỉ số điện lực.',
          },
        ].map((item) => (
          <div
            key={item.step}
            className="bg-white border border-[#CFDABC] rounded-[4px] p-3.5"
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-[#2A581B] text-white rounded-[3px]">
                BƯỚC {item.step}
              </span>
              <span className="text-[13px] font-bold text-[#1D251A]">{item.title}</span>
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Khu vực Giải trình giờ bị gắn cờ */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#CFDABC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#C8820E]" />
            <div>
              <h2 className="text-[15px] font-bold text-[#1D251A]">
                Giờ bị gắn cờ cần giải trình ({flaggedRecords.length})
              </h2>
              <p className="text-[12px] text-[#556250]">
                Giờ bị gắn cờ không tự động vào hồ sơ. Khi giải trình, hệ thống tạo bản ghi <strong>điều chỉnh</strong> nối tiếp và giữ nguyên bản gốc.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[12px]">
            <Settings2 className="w-3.5 h-3.5 text-[#556250]" />
            <span>Ngưỡng lệch:</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="25"
              disabled={!isAdmin}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-16 px-2 py-1 border border-[#CFDABC] rounded-[4px] font-mono text-right bg-[#FAFBF5]"
            />
            <span>%</span>
            {isAdmin && (
              <button
                onClick={handleUpdateThreshold}
                disabled={busy}
                className="px-2.5 py-1 bg-[#2A581B] text-white text-[11.5px] font-semibold rounded-[4px] cursor-pointer"
              >
                Lưu
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-3">
          {flaggedRecords.length === 0 ? (
            <div className="bg-[#EEF4E4] border border-[#B8D496] rounded-[4px] p-4 flex items-center gap-2.5 text-[13px] text-[#2A581B] font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Toàn bộ khung giờ hiện tại đều đạt chuẩn hoặc đã có bản ghi giải trình kèm bằng chứng.
            </div>
          ) : (
            flaggedRecords.map((r) => {
              const st = statusMeta(r.trang_thai);
              const isOpen = selectedFlagId === r.id;
              return (
                <div
                  key={r.id}
                  className="border border-[#E5C17A] bg-[#FEFBF3] rounded-[4px] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-[13.5px] text-[#1D251A]">
                          #{r.chain_index} · {formatHourRange(r.bat_dau, r.ket_thuc)}
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border ${st.badgeClass}`}>
                          {st.label}
                        </span>
                        {r.lech_nguon_pct !== null && (
                          <span className="font-mono text-[11.5px] font-bold text-[#945804]">
                            Lệch {formatNum(r.lech_nguon_pct, 1)}%
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[#556250] tabular-nums">
                        Inverter (A): <strong>{formatNum(r.tong_phat_kwh, 1)} kWh</strong> · Công tơ EVN (C):{' '}
                        <strong>{formatNum(r.ban_luoi_kwh, 1)} kWh</strong> · Bộ giám sát IoT (B):{' '}
                        <strong>{formatNum(r.giam_sat_ban_luoi_kwh, 1)} kWh</strong>
                      </div>
                      <ul className="text-[12px] text-[#8A5004] list-disc list-inside">
                        {r.flag_reasons.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    </div>

                    {canEdit && (
                      <button
                        onClick={() => setSelectedFlagId(isOpen ? null : r.id)}
                        className="px-3 py-1.5 text-[12px] font-semibold bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] rounded-[4px] cursor-pointer"
                      >
                        {isOpen ? 'Đóng mẫu giải trình' : 'Giải trình & tạo bản điều chỉnh'}
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <form
                      onSubmit={handleExplainSubmit}
                      className="mt-3 pt-3 border-t border-[#E5C17A] grid grid-cols-1 md:grid-cols-2 gap-3"
                    >
                      <div>
                        <label className="block text-[11.5px] font-semibold text-[#1D251A] mb-1">
                          Lý do giải trình kỹ thuật *
                        </label>
                        <input
                          required
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder="VD: Mất đồng bộ 5 phút đầu giờ do chuyển nguồn tủ MSB, số công tơ EVN là số chính thức."
                          className="w-full px-3 py-2 text-[12.5px] bg-white border border-[#CFDABC] rounded-[4px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-semibold text-[#1D251A] mb-1">
                          Bằng chứng đính kèm (Mã biên bản / Ảnh công tơ) *
                        </label>
                        <input
                          required
                          value={evidence}
                          onChange={(e) => setEvidence(e.target.value)}
                          placeholder="VD: Biên bản vận hành tủ điện ngày 15/01/2027 + ảnh chụp màn hình EVN"
                          className="w-full px-3 py-2 text-[12.5px] bg-white border border-[#CFDABC] rounded-[4px]"
                        />
                      </div>
                      <div className="md:col-span-2 flex justify-end">
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-4 py-2 text-[12.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] cursor-pointer"
                        >
                          Lưu bản ghi điều chỉnh nối tiếp vào kho chống sửa
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Hàng dưới: Bước 4 Biên bản chốt điện lực + Nhập CSV Điểm C */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Bước 4: Đối chiếu biên bản chốt chỉ số điện lực */}
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5ECD9] pb-3">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#2A581B]" />
              <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                Bước 4 · Đối chiếu biên bản chốt chỉ số EVN
              </h3>
            </div>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border ${
                dashboard.monthly_bill.dat_nguong_2pct
                  ? 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
                  : 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
              }`}
            >
              Sai lệch {formatNum(dashboard.monthly_bill.sai_lech_pct, 2)}% (Mục tiêu &lt; 2%)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[12.5px]">
            <div className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3">
              <div className="text-[11px] text-[#556250]">Tổng bán lưới trên hệ thống</div>
              <div className="text-[18px] font-bold text-[#1D251A] tabular-nums mt-0.5">
                {formatNum(dashboard.monthly_bill.he_thong_ban_luoi_kwh, 1)} kWh
              </div>
            </div>
            <div className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3">
              <div className="text-[11px] text-[#556250]">Tổng bán lưới trên biên bản EVN</div>
              <div className="text-[18px] font-bold text-[#2A581B] tabular-nums mt-0.5">
                {formatNum(dashboard.monthly_bill.evn_ban_luoi_kwh, 1)} kWh
              </div>
            </div>
          </div>

          <form onSubmit={handleUpdateBill} className="space-y-3 text-[12.5px]">
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[#556250] mb-1">Kỳ chốt</label>
                <input
                  value={kyChot}
                  disabled={!canEdit}
                  onChange={(e) => setKyChot(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#556250] mb-1">
                  EVN Bán lưới (kWh)
                </label>
                <input
                  type="number"
                  step="0.1"
                  disabled={!canEdit}
                  value={evnExport}
                  onChange={(e) => setEvnExport(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] font-mono bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#556250] mb-1">
                  EVN Mua lưới (kWh)
                </label>
                <input
                  type="number"
                  step="0.1"
                  disabled={!canEdit}
                  value={evnImport}
                  onChange={(e) => setEvnImport(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] font-mono bg-white"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] text-[#556250]">{dashboard.monthly_bill.ghi_chu}</span>
              {canEdit && (
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-1.5 bg-[#2A581B] hover:bg-[#1F4413] text-white text-[12px] font-semibold rounded-[4px] cursor-pointer shrink-0"
                >
                  Cập nhật đối chiếu
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Nạp CSV công tơ điện lực (Điểm C) & Inverter (Điểm A) */}
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E5ECD9] pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#2A581B]" />
              <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                Nhập CSV số liệu Công tơ EVN (Điểm C) & Inverter (Điểm A)
              </h3>
            </div>
            <select
              value={granularity}
              disabled={!canEdit}
              onChange={(e) => setGranularity(e.target.value as 'gio' | 'thang')}
              className="text-[11.5px] px-2 py-1 border border-[#CFDABC] rounded-[4px] bg-[#FAFBF5]"
            >
              <option value="gio">Mức dữ liệu: Theo giờ</option>
              <option value="thang">Mức dữ liệu: Theo tháng (không nội suy giờ)</option>
            </select>
          </div>

          <textarea
            rows={5}
            disabled={!canEdit}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full font-mono text-[11px] p-2.5 bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] leading-relaxed"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] text-[#556250]">
              Dòng 2 mẫu cố tình lệch IoT &gt; 5% để kiểm chứng tự động gắn cờ.
            </span>
            {canEdit && (
              <button
                onClick={handleImportCsv}
                disabled={busy}
                className="px-3.5 py-1.5 bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] text-[12px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Nạp & chạy đối chiếu
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
