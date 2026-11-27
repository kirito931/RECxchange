import {
  CheckCircle2,
  FileSpreadsheet,
  Flag,
  Receipt,
  Settings2,
  Upload,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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

  const [evnExport, setEvnExport] = useState(String(dashboard.monthly_bill.evn_ban_luoi_kwh));
  const [evnImport, setEvnImport] = useState(String(dashboard.monthly_bill.evn_mua_luoi_kwh));
  const [kyChot, setKyChot] = useState(dashboard.monthly_bill.ky_chot);
  const [billOverride, setBillOverride] = useState(dashboard.monthly_bill);
  const [busy, setBusy] = useState(false);

  // Đồng bộ khi dashboard tải mới từ server
  useEffect(() => {
    setThreshold(dashboard.site.nguong_lech_pct);
  }, [dashboard.site.nguong_lech_pct]);

  useEffect(() => {
    setBillOverride(dashboard.monthly_bill);
    setEvnExport(String(dashboard.monthly_bill.evn_ban_luoi_kwh));
    setEvnImport(String(dashboard.monthly_bill.evn_mua_luoi_kwh));
    setKyChot(dashboard.monthly_bill.ky_chot);
  }, [dashboard.monthly_bill.ngay_cap_nhat]);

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
      onNotify(
        `Đã nạp & đối chiếu tự động ${res.imported} bản ghi (mức: ${granularity === 'gio' ? 'theo giờ' : 'theo tháng — không nội suy'}).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi import CSV', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateBill(e: React.FormEvent) {
    e.preventDefault();
    const expVal = Number(evnExport);
    const impVal = Number(evnImport);
    if (!Number.isFinite(expVal) || expVal < 0 || !Number.isFinite(impVal) || impVal < 0) {
      onNotify('Số kWh bán lưới và mua lưới EVN phải là số không âm.', 'err');
      return;
    }
    setBusy(true);
    try {
      const updated = await api.updateMonthlyBill(role, expVal, impVal, kyChot);
      setBillOverride(updated);
      onRefresh();
      onNotify(
        `Đã cập nhật đối chiếu biên bản EVN (Bán lưới: ${formatNum(updated.evn_ban_luoi_kwh, 1)} kWh · Mua lưới: ${formatNum(updated.evn_mua_luoi_kwh, 1)} kWh).`
      );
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
      onNotify(`Đã cập nhật ngưỡng lệch theo giờ thành ${formatNum(threshold, 1)}%.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Chỉ Quản trị được đổi ngưỡng', 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Thanh quy trình 4 bước đối chiếu (phân biệt rõ ngưỡng 5% theo giờ vs <2% theo kỳ EVN) */}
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
            title: `Khớp 3 nguồn giờ (≤ ${formatNum(dashboard.site.nguong_lech_pct, 1)}%)`,
            desc: 'Ngưỡng theo giờ giữa Bộ giám sát IoT và Công tơ EVN (Slide B4b).',
          },
          {
            step: '04',
            title: 'Khớp biên bản EVN (< 2%)',
            desc: 'Ngưỡng tổng sản lượng bán lưới cả kỳ so với biên bản chốt điện lực (Slide 7).',
          },
        ].map((item) => (
          <div key={item.step} className="bg-white border border-[#CFDABC] rounded-[4px] p-3.5">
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
                Giờ bị gắn cờ không tự động vào hồ sơ. Khi giải trình, hệ thống tạo bản ghi{' '}
                <strong>điều chỉnh</strong> nối tiếp và giữ nguyên bản gốc.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[12px]">
            <Settings2 className="w-3.5 h-3.5 text-[#556250]" />
            <span>Ngưỡng lệch theo giờ:</span>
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
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                        {r.lech_nguon_pct !== null && (
                          <span className="font-mono text-[11.5px] font-bold text-[#945804]">
                            Lệch {formatNum(r.lech_nguon_pct, 1)}%
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[#556250] tabular-nums">
                        Inverter (A): <strong>{formatNum(r.tong_phat_kwh, 1)} kWh</strong> · Công tơ
                        EVN (C): <strong>{formatNum(r.ban_luoi_kwh, 1)} kWh</strong> · Bộ giám sát
                        IoT (B): <strong>{formatNum(r.giam_sat_ban_luoi_kwh, 1)} kWh</strong>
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

      {/* Hàng dưới: Bước 4 Biên bản chốt điện lực (hiển thị đủ cả Bán lưới & Mua lưới) + Nhập CSV */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECD9] pb-3">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#2A581B]" />
              <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                Bước 4 · Đối chiếu biên bản chốt chỉ số EVN
              </h3>
            </div>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border tabular-nums ${
                billOverride.dat_nguong_2pct
                  ? 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
                  : 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
              }`}
            >
              Lệch bán lưới {formatNum(billOverride.sai_lech_pct, 2)}% (Mục tiêu &lt; 2%)
            </span>
          </div>

          {/* Hiển thị đủ 4 chỉ số (Bán lưới & Mua lưới: Hệ thống vs Biên bản EVN) để sửa ô nào thấy đổi ngay */}
          <div className="grid grid-cols-2 gap-2.5 text-[12px]">
            <div className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3">
              <div className="text-[11px] text-[#556250]">Bán lưới · Hệ thống / EVN</div>
              <div className="text-[16px] font-bold text-[#1D251A] tabular-nums mt-0.5">
                {formatNum(billOverride.he_thong_ban_luoi_kwh, 1)} /{' '}
                <span className="text-[#2A581B]">{formatNum(billOverride.evn_ban_luoi_kwh, 1)}</span>{' '}
                <span className="text-[11px] font-normal text-[#556250]">kWh</span>
              </div>
              <div className="text-[11px] text-[#556250] mt-0.5 tabular-nums">
                Sai lệch: <strong>{formatNum(billOverride.sai_lech_pct, 2)}%</strong>
              </div>
            </div>
            <div className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3">
              <div className="text-[11px] text-[#556250]">Mua lưới · Hệ thống / EVN</div>
              <div className="text-[16px] font-bold text-[#1D251A] tabular-nums mt-0.5">
                {formatNum(billOverride.he_thong_mua_luoi_kwh, 1)} /{' '}
                <span className="text-[#2A581B]">{formatNum(billOverride.evn_mua_luoi_kwh, 1)}</span>{' '}
                <span className="text-[11px] font-normal text-[#556250]">kWh</span>
              </div>
              <div className="text-[11px] text-[#556250] mt-0.5 tabular-nums">
                Sai lệch: <strong>{formatNum(billOverride.sai_lech_mua_luoi_pct, 2)}%</strong>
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
                  min="0"
                  disabled={!canEdit}
                  value={evnExport}
                  onChange={(e) => setEvnExport(e.target.value)}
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
                  min="0"
                  disabled={!canEdit}
                  value={evnImport}
                  onChange={(e) => setEvnImport(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] font-mono bg-white"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] text-[#556250]">{billOverride.ghi_chu}</span>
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

        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E5ECD9] pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#2A581B]" />
              <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                Nhập CSV số liệu Công tơ EVN (Điểm C) &amp; Inverter (Điểm A)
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
                Nạp &amp; chạy đối chiếu
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
