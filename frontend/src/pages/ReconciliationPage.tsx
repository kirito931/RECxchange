import {
  CheckCircle2,
  FileSpreadsheet,
  Flag,
  Receipt,
  Settings2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { ROLE_META, formatDateVn, formatHourRange, formatNum, statusMeta } from '../lib/format';
import type { DashboardPayload, UserRole } from '../types/recx';

interface ReconciliationPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

const SAMPLE_EVN_CSV = `bat_dau,ket_thuc,tong_phat_kwh,ban_luoi_kwh,mua_luoi_kwh,giam_sat_ban_luoi_kwh,nguon_tong_phat,nguon_ban_luoi
2026-02-01T09:00:00+07:00,2026-02-01T10:00:00+07:00,250.5,24.2,98.0,24.5,inverter_api,cong_to
2026-02-01T10:00:00+07:00,2026-02-01T11:00:00+07:00,312.0,30.0,91.5,34.8,inverter_api,cong_to`;

function extractPeriodYm(label: string): string | null {
  const mMy = label.match(/(?:^|\D)(\d{1,2})[/-](20\d{2})(?:\D|$)/);
  if (mMy) {
    const mm = Number(mMy[1]);
    if (mm >= 1 && mm <= 12) return `${mMy[2]}-${String(mm).padStart(2, '0')}`;
  }
  const yMm = label.match(/(?:^|\D)(20\d{2})[/-](\d{1,2})(?:\D|$)/);
  if (yMm) {
    const mm = Number(yMm[2]);
    if (mm >= 1 && mm <= 12) return `${yMm[1]}-${String(mm).padStart(2, '0')}`;
  }
  return null;
}

export function ReconciliationPage({
  dashboard,
  role,
  onRefresh,
  onNotify,
}: ReconciliationPageProps) {
  const canEdit = ROLE_META[role].canEdit;
  const isFactory = role === 'nha_may';
  const isAdmin = role === 'quan_tri';

  const [threshold, setThreshold] = useState(dashboard.site.nguong_lech_pct);
  const [selectedFlagId, setSelectedFlagId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [explainErr, setExplainErr] = useState<string | null>(null);

  // Biểu mẫu nạp bản thay thế số đo đúng cho giờ bất thường vật lý / thiếu dữ liệu
  const [replaceFlagId, setReplaceFlagId] = useState<number | null>(null);
  const [repGen, setRepGen] = useState('');
  const [repExp, setRepExp] = useState('');
  const [repImp, setRepImp] = useState('');
  const [repIot, setRepIot] = useState('');
  const [repReason, setRepReason] = useState('');
  const [repEvidence, setRepEvidence] = useState('');
  const [replaceErr, setReplaceErr] = useState<string | null>(null);

  const [csvText, setCsvText] = useState(SAMPLE_EVN_CSV);
  const [granularity, setGranularity] = useState<'gio' | 'thang'>('gio');
  const [csvFeedback, setCsvFeedback] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);

  const [evnExport, setEvnExport] = useState(String(dashboard.monthly_bill.evn_ban_luoi_kwh));
  const [evnImport, setEvnImport] = useState(String(dashboard.monthly_bill.evn_mua_luoi_kwh));
  const [kyChot, setKyChot] = useState(dashboard.monthly_bill.ky_chot);
  const [soBienBanEvn, setSoBienBanEvn] = useState(dashboard.monthly_bill.so_bien_ban_evn || '');
  const [billErr, setBillErr] = useState<string | null>(null);
  const [selectedBillYm, setSelectedBillYm] = useState<string | null>(() =>
    extractPeriodYm(dashboard.monthly_bill.ky_chot)
  );
  const [billOverride, setBillOverride] = useState(dashboard.monthly_bill);
  const pendingSavedBillRef = useRef<{
    ym: string;
    bill: DashboardPayload['monthly_bill'];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setThreshold(dashboard.site.nguong_lech_pct);
  }, [dashboard.site.nguong_lech_pct]);

  // Giữ đúng kỳ EVN đang chọn (kể cả kỳ mới vừa lưu trước khi dashboard kịp đồng bộ)
  useEffect(() => {
    const byPeriod = dashboard.monthly_bills_by_period;
    const matched = selectedBillYm && byPeriod ? byPeriod[selectedBillYm] : undefined;
    if (matched) {
      if (pendingSavedBillRef.current?.ym === selectedBillYm) {
        pendingSavedBillRef.current = null;
      }
      setBillOverride(matched);
      return;
    }
    if (pendingSavedBillRef.current && pendingSavedBillRef.current.ym === selectedBillYm) {
      setBillOverride(pendingSavedBillRef.current.bill);
      return;
    }
    const nextBill = dashboard.monthly_bill;
    setBillOverride(nextBill);
    setSelectedBillYm(extractPeriodYm(nextBill.ky_chot));
    setEvnExport(String(nextBill.evn_ban_luoi_kwh));
    setEvnImport(String(nextBill.evn_mua_luoi_kwh));
    setKyChot(nextBill.ky_chot);
    setSoBienBanEvn(nextBill.so_bien_ban_evn || '');
  }, [dashboard.monthly_bill, dashboard.monthly_bills_by_period, selectedBillYm]);

  const flaggedRecords = dashboard.effective_hourly.filter(
    (r) => r.trang_thai !== 'dat' && r.trang_thai !== 'da_giai_trinh'
  );

  async function handleExplainSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFlagId) return;
    if (reason.trim().length < 5) {
      const msg = 'Vui lòng nhập lý do giải trình kỹ thuật (tối thiểu 5 ký tự).';
      setExplainErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (evidence.trim().length < 3) {
      const msg = 'Vui lòng nhập ghi chú bằng chứng đính kèm (tối thiểu 3 ký tự).';
      setExplainErr(msg);
      onNotify(msg, 'err');
      return;
    }
    setExplainErr(null);
    setBusy(true);
    try {
      await api.explainFlaggedRecord(selectedFlagId, reason.trim(), evidence.trim());
      setSelectedFlagId(null);
      setReason('');
      setEvidence('');
      onRefresh();
      onNotify('Đã tạo bản ghi điều chỉnh nối tiếp vào chuỗi SHA-256 (giữ nguyên bản ghi gốc).');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi gửi giải trình';
      setExplainErr(msg);
      onNotify(msg, 'err');
    } finally {
      setBusy(false);
    }
  }

  function openReplaceForm(r: DashboardPayload['effective_hourly'][number]) {
    if (replaceFlagId === r.id) {
      setReplaceFlagId(null);
      return;
    }
    setSelectedFlagId(null);
    setReplaceFlagId(r.id);
    setReplaceErr(null);
    setRepGen(r.tong_phat_kwh !== null ? String(r.tong_phat_kwh) : '');
    setRepExp(r.ban_luoi_kwh !== null ? String(r.ban_luoi_kwh) : '');
    setRepImp(r.mua_luoi_kwh !== null ? String(r.mua_luoi_kwh) : '');
    // TUYỆT ĐỐI KHÔNG tự điền sẵn số IoT từ công tơ EVN! Nếu thiếu IoT thì bắt buộc để trống.
    setRepIot(r.giam_sat_ban_luoi_kwh !== null ? String(r.giam_sat_ban_luoi_kwh) : '');
    setRepReason('');
    setRepEvidence('');
  }

  async function handleReplaceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!replaceFlagId) return;
    const genVal = Number(repGen);
    const expVal = Number(repExp);
    const iotVal = Number(repIot);
    const impVal = repImp.trim() === '' ? null : Number(repImp);
    if (!Number.isFinite(genVal) || !Number.isFinite(expVal) || !Number.isFinite(iotVal)) {
      const msg = 'Vui lòng nhập đủ 3 số đo hợp lệ (Tổng phát, Bán lưới EVN và IoT giám sát).';
      setReplaceErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (repReason.trim().length < 5) {
      const msg = 'Vui lòng nhập lý do thay thế số đo (tối thiểu 5 ký tự).';
      setReplaceErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (repEvidence.trim().length < 3) {
      const msg = 'Vui lòng nhập ghi chú chứng từ / ảnh công tơ đối chiếu (tối thiểu 3 ký tự).';
      setReplaceErr(msg);
      onNotify(msg, 'err');
      return;
    }
    setReplaceErr(null);
    setBusy(true);
    try {
      const res = await api.replaceFaultyRecord({
        ref_record_id: replaceFlagId,
        tong_phat_kwh: genVal,
        ban_luoi_kwh: expVal,
        mua_luoi_kwh: impVal,
        giam_sat_ban_luoi_kwh: iotVal,
        replacement_reason: repReason.trim(),
        evidence_note: repEvidence.trim(),
      });
      if (res.monthly_bill) setBillOverride(res.monthly_bill);
      setReplaceFlagId(null);
      onRefresh();
      onNotify(
        'Đã ghi thêm bản ghi THAY THẾ nối tiếp vào chuỗi SHA-256 (giữ nguyên bản gốc) và cập nhật lại Bước 4 EVN.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi nạp bản ghi thay thế';
      setReplaceErr(msg);
      onNotify(msg, 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCsv() {
    if (!csvText.trim()) {
      const msg = 'Vui lòng nhập nội dung CSV hợp lệ trước khi nạp.';
      setCsvFeedback({ tone: 'err', msg });
      onNotify(msg, 'err');
      return;
    }
    setBusy(true);
    setCsvFeedback(null);
    try {
      const res = await api.importCsv(csvText, granularity);
      if (res.monthly_bill) {
        setBillOverride(res.monthly_bill);
      }
      const tone = res.imported > 0 ? 'ok' : 'err';
      setCsvFeedback({ tone, msg: res.message });
      onRefresh();
      onNotify(res.message, tone);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kiểm tra dữ liệu CSV';
      setCsvFeedback({ tone: 'err', msg });
      onNotify(msg, 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateBill(e: React.FormEvent) {
    e.preventDefault();
    const mMy = kyChot.match(/(?:^|\D)(\d{1,2})[/-](20\d{2})(?:\D|$)/);
    const yMm = kyChot.match(/(?:^|\D)(20\d{2})[/-](\d{1,2})(?:\D|$)/);
    const parsedMonth = mMy ? Number(mMy[1]) : yMm ? Number(yMm[2]) : NaN;
    if (!kyChot.trim() || !Number.isFinite(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
      const msg =
        'Kỳ chốt không hợp lệ (tháng phải nằm từ 01 đến 12, VD: "01/2026" hoặc "02/2026").';
      setBillErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (!soBienBanEvn.trim() || soBienBanEvn.trim().length < 4) {
      const msg =
        'Vui lòng nhập số hiệu biên bản hoặc tên tệp chốt chỉ số EVN (tối thiểu 4 ký tự).';
      setBillErr(msg);
      onNotify(msg, 'err');
      return;
    }
    const expVal = Number(evnExport);
    const impVal = Number(evnImport);
    if (!Number.isFinite(expVal) || expVal < 0 || !Number.isFinite(impVal) || impVal < 0) {
      const msg = 'Số kWh bán lưới và mua lưới EVN phải là số không âm.';
      setBillErr(msg);
      onNotify(msg, 'err');
      return;
    }
    setBillErr(null);
    setBusy(true);
    try {
      const updated = await api.updateMonthlyBill(
        expVal,
        impVal,
        kyChot.trim(),
        soBienBanEvn.trim()
      );
      const savedYm = extractPeriodYm(updated.ky_chot);
      if (savedYm) {
        pendingSavedBillRef.current = { ym: savedYm, bill: updated };
        setSelectedBillYm(savedYm);
      }
      setBillOverride(updated);
      onRefresh();
      onNotify(
        `Đã lưu đối chiếu biên bản EVN ${updated.so_bien_ban_evn} (Bán lưới: ${formatNum(updated.evn_ban_luoi_kwh, 1)} kWh · Mua lưới: ${formatNum(updated.evn_mua_luoi_kwh, 1)} kWh).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi cập nhật biên bản';
      setBillErr(msg);
      onNotify(msg, 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateThreshold() {
    setBusy(true);
    try {
      await api.updateThreshold(threshold);
      onRefresh();
      onNotify(
        `Đã lưu ngưỡng lệch theo giờ mới (${formatNum(threshold, 1)}%). Ngưỡng mới áp dụng cho các bản ghi đối chiếu tiếp theo; bản ghi lịch sử giữ nguyên trạng thái đã băm SHA-256.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Chỉ Quản trị được đổi ngưỡng', 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Quy trình 4 bước (không lộ tên slide nội bộ) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
            desc: 'So sánh bán lưới theo từng giờ giữa Bộ giám sát IoT và Công tơ điện lực.',
          },
          {
            step: '04',
            title: 'Khớp biên bản EVN (< 2%)',
            desc: 'Đối chiếu tổng sản lượng bán lưới cuối kỳ với biên bản chốt chỉ số điện lực.',
          },
        ].map((item) => (
          <div key={item.step} className="bg-white border border-[#CFDABC] rounded-[4px] p-3.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-[#2A581B] text-white rounded-[3px] whitespace-nowrap shrink-0">
                BƯỚC {item.step}
              </span>
              <span className="text-[13px] font-bold text-[#1D251A] leading-snug">{item.title}</span>
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Khu vực Giải trình giờ bị gắn cờ */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#CFDABC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#C8820E] shrink-0" />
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

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <Settings2 className="w-3.5 h-3.5 text-[#556250]" />
              <span>Ngưỡng giờ mới:</span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="25"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-16 px-2 py-1 border border-[#CFDABC] rounded-[4px] font-mono text-right bg-[#FAFBF5]"
              />
              <span>%</span>
              <button
                type="button"
                onClick={handleUpdateThreshold}
                disabled={busy}
                className="px-2.5 py-1 bg-[#2A581B] text-white text-[11.5px] font-semibold rounded-[4px] cursor-pointer"
              >
                Lưu
              </button>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          {flaggedRecords.length === 0 ? (
            <div className="bg-[#EEF4E4] border border-[#B8D496] rounded-[4px] p-4 flex items-center gap-2.5 text-[13px] text-[#2A581B] font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Toàn bộ khung giờ hiện tại đều đạt chuẩn hoặc đã có bản ghi giải trình kèm bằng chứng.
            </div>
          ) : (
            flaggedRecords.map((r) => {
              const st = statusMeta(r.trang_thai);
              const isOpen = selectedFlagId === r.id;
              const isReplaceOpen = replaceFlagId === r.id;
              const canReplace =
                canEdit &&
                (r.trang_thai === 'bat_thuong_vat_ly' || r.trang_thai === 'thieu_du_lieu');
              return (
                <div
                  key={r.id}
                  className="border border-[#E5C17A] bg-[#FEFBF3] rounded-[4px] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-[13.5px] text-[#1D251A]">
                          #{r.chain_index} · {formatDateVn(r.bat_dau)} ·{' '}
                          {formatHourRange(r.bat_dau, r.ket_thuc)}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                        {r.trang_thai === 'co_lech_nguon' && r.lech_nguon_pct !== null && (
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

                    {r.trang_thai === 'co_lech_nguon' && isFactory && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFlagId(isOpen ? null : r.id);
                          setExplainErr(null);
                        }}
                        className="px-3 py-1.5 text-[12px] font-semibold bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] rounded-[4px] cursor-pointer"
                      >
                        {isOpen ? 'Đóng mẫu giải trình' : 'Giải trình & tạo bản điều chỉnh'}
                      </button>
                    )}

                    {r.trang_thai === 'co_lech_nguon' && isAdmin && (
                      <span className="text-[11.5px] px-2.5 py-1 bg-[#FAFBF5] border border-[#CFDABC] text-[#556250] rounded-[4px]">
                        Chỉ Nhà máy được gửi giải trình
                      </span>
                    )}

                    {r.trang_thai === 'bat_thuong_vat_ly' && (
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-[11px] px-2.5 py-1 bg-[#FDF0EF] border border-[#E4A19C] text-[#A8271E] font-semibold rounded-[4px]">
                          Không được giải trình — bắt buộc nạp số liệu đo đúng
                        </span>
                        {canReplace && (
                          <button
                            type="button"
                            onClick={() => openReplaceForm(r)}
                            className="px-3 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] cursor-pointer"
                          >
                            {isReplaceOpen ? 'Đóng mẫu thay thế' : 'Nạp bản thay thế số đo đúng'}
                          </button>
                        )}
                      </div>
                    )}

                    {r.trang_thai === 'thieu_du_lieu' && (
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-[11px] px-2.5 py-1 bg-[#FAFBF5] border border-[#CFDABC] text-[#556250] rounded-[4px]">
                          Thiếu dữ liệu nguồn — không tự nội suy
                        </span>
                        {canReplace && (
                          <button
                            type="button"
                            onClick={() => openReplaceForm(r)}
                            className="px-3 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] cursor-pointer"
                          >
                            {isReplaceOpen ? 'Đóng mẫu thay thế' : 'Bổ sung đủ 3 nguồn (Thay thế)'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isReplaceOpen && canReplace && (
                    <form
                      onSubmit={handleReplaceSubmit}
                      noValidate
                      className="mt-3 pt-3 border-t border-[#E5C17A] space-y-3"
                    >
                      <div className="text-[11.5px] text-[#8A5004] bg-[#FEF6E4] border border-[#E5C17A] rounded-[4px] px-3 py-2 font-medium">
                        Bản ghi thay thế sẽ được ghi thêm (append-only) với nhãn{' '}
                        <strong>Thay thế · Nhập tay (không có chữ ký thiết bị)</strong> và tách
                        riêng trong hồ sơ — bản gốc vẫn được giữ nguyên. Tuyệt đối không sao chép số
                        từ công tơ EVN sang ô IoT đang trống.
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-[12px]">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            Tổng phát Inverter (kWh) *
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={repGen}
                            onChange={(e) => setRepGen(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            Bán lưới EVN (kWh) *
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={repExp}
                            onChange={(e) => setRepExp(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            IoT giám sát bán lưới (kWh) *
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={repIot}
                            onChange={(e) => setRepIot(e.target.value)}
                            placeholder="Nhập số đo thực từ IoT..."
                            className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            Mua lưới EVN (kWh)
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={repImp}
                            onChange={(e) => setRepImp(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] font-mono"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            Lý do nạp bản thay thế (tối thiểu 5 ký tự) *
                          </label>
                          <input
                            value={repReason}
                            onChange={(e) => setRepReason(e.target.value)}
                            placeholder="VD: Đọc lại chỉ số gốc từ công tơ EVN & cảm biến IoT sau lỗi truyền."
                            className="w-full px-3 py-1.5 text-[12px] bg-white border border-[#CFDABC] rounded-[4px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            Bằng chứng đối chiếu (tối thiểu 3 ký tự) *
                          </label>
                          <input
                            value={repEvidence}
                            onChange={(e) => setRepEvidence(e.target.value)}
                            placeholder="VD: Biên bản đọc chỉ số công tơ EVN & log RS485"
                            className="w-full px-3 py-1.5 text-[12px] bg-white border border-[#CFDABC] rounded-[4px]"
                          />
                        </div>
                      </div>
                      {replaceErr && (
                        <div className="text-[12px] text-[#A8271E] font-medium bg-[#FDF0EF] border border-[#E4A19C] rounded-[4px] px-3 py-2">
                          {replaceErr}
                        </div>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-4 py-2 text-[12.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] cursor-pointer"
                        >
                          Lưu bản ghi THAY THẾ vào chuỗi chống sửa
                        </button>
                      </div>
                    </form>
                  )}

                  {isOpen && (
                    <form
                      onSubmit={handleExplainSubmit}
                      noValidate
                      className="mt-3 pt-3 border-t border-[#E5C17A] grid grid-cols-1 md:grid-cols-2 gap-3"
                    >
                      <div>
                        <label className="block text-[11.5px] font-semibold text-[#1D251A] mb-1">
                          Lý do giải trình kỹ thuật (tối thiểu 5 ký tự) *
                        </label>
                        <input
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder="VD: Chuyển nguồn tủ MSB làm lệch 5 phút đầu giờ, lấy số công tơ EVN."
                          className="w-full px-3 py-2 text-[12.5px] bg-white border border-[#CFDABC] rounded-[4px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-semibold text-[#1D251A] mb-1">
                          Bằng chứng đính kèm (tối thiểu 3 ký tự) *
                        </label>
                        <input
                          value={evidence}
                          onChange={(e) => setEvidence(e.target.value)}
                          placeholder="VD: Biên bản vận hành 15/01/2026 + ảnh chụp công tơ EVN"
                          className="w-full px-3 py-2 text-[12.5px] bg-white border border-[#CFDABC] rounded-[4px]"
                        />
                      </div>
                      {explainErr && (
                        <div className="md:col-span-2 text-[12px] text-[#A8271E] font-medium bg-[#FDF0EF] border border-[#E4A19C] rounded-[4px] px-3 py-2">
                          {explainErr}
                        </div>
                      )}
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

      {/* Bước 4: Biên bản chốt EVN & Nhập CSV (ẩn nhập CSV với vai trò chỉ đọc) */}
      <div className={`grid grid-cols-1 ${canEdit ? 'lg:grid-cols-2' : ''} gap-5`}>
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-4">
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

          {/* Danh sách biên bản EVN đã lưu riêng theo từng kỳ (chọn nhanh để xem/sửa mà không ghi đè kỳ khác) */}
          {dashboard.monthly_bills_by_period &&
            Object.keys(dashboard.monthly_bills_by_period).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-[#556250] font-medium">Biên bản các kỳ đã lưu:</span>
                {Object.entries(dashboard.monthly_bills_by_period)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([ym, b]) => {
                    const label = `${ym.slice(5)}/${ym.slice(0, 4)}`;
                    const isSelected = billOverride.ky_chot === b.ky_chot;
                    return (
                      <button
                        key={ym}
                        type="button"
                        onClick={() => {
                          pendingSavedBillRef.current = null;
                          setSelectedBillYm(ym);
                          setBillOverride(b);
                          setKyChot(b.ky_chot);
                          setSoBienBanEvn(b.so_bien_ban_evn || '');
                          setEvnExport(String(b.evn_ban_luoi_kwh));
                          setEvnImport(String(b.evn_mua_luoi_kwh));
                          setBillErr(null);
                        }}
                        className={`px-2 py-0.5 rounded-[4px] border font-mono cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#2A581B] text-white border-[#1F4413]'
                            : b.dat_nguong_2pct
                              ? 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496] hover:bg-[#DFECCB]'
                              : 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
                        }`}
                      >
                        {label} {b.dat_nguong_2pct ? '✓' : '✕'}
                      </button>
                    );
                  })}
              </div>
            )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12px]">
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

          {canEdit ? (
            <form onSubmit={handleUpdateBill} noValidate className="space-y-3 text-[12.5px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#556250] mb-1">
                    Kỳ chốt (MM/YYYY) *
                  </label>
                  <input
                    value={kyChot}
                    onChange={(e) => setKyChot(e.target.value)}
                    placeholder="VD: 01/2026 (Dữ liệu ngày mẫu)"
                    className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#556250] mb-1">
                    Số hiệu biên bản / tệp EVN *
                  </label>
                  <input
                    value={soBienBanEvn}
                    onChange={(e) => setSoBienBanEvn(e.target.value)}
                    placeholder="VD: BB-EVN-BD-2026-0115"
                    className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] font-mono bg-white"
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
                    value={evnImport}
                    onChange={(e) => setEvnImport(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] font-mono bg-white"
                  />
                </div>
              </div>
              {billErr && (
                <div className="text-[12px] text-[#A8271E] font-medium bg-[#FDF0EF] border border-[#E4A19C] rounded-[4px] px-3 py-2">
                  {billErr}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] text-[#556250]">{billOverride.ghi_chu}</span>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-1.5 bg-[#2A581B] hover:bg-[#1F4413] text-white text-[12px] font-semibold rounded-[4px] cursor-pointer shrink-0"
                >
                  Cập nhật đối chiếu
                </button>
              </div>
            </form>
          ) : (
            <p className="text-[12px] text-[#556250]">{billOverride.ghi_chu}</p>
          )}
        </section>

        {canEdit && (
          <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECD9] pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#2A581B]" />
                <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                  Nhập CSV số liệu Công tơ EVN &amp; Inverter
                </h3>
              </div>
              <select
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as 'gio' | 'thang')}
                className="text-[11.5px] px-2 py-1 border border-[#CFDABC] rounded-[4px] bg-[#FAFBF5]"
              >
                <option value="gio">Mức dữ liệu: Theo giờ</option>
                <option value="thang">Mức dữ liệu: Theo tháng (không nội suy giờ)</option>
              </select>
            </div>

            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full font-mono text-[11px] p-2.5 bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] text-[#556250]">
                CSV mẫu thuộc kỳ 02/2026 (tách riêng khỏi biên bản 01/2026). Bắt buộc đủ 3 nguồn,
                mốc tròn 1 giờ &amp; chặn xung đột số liệu.
              </span>
              <button
                type="button"
                onClick={handleImportCsv}
                disabled={busy}
                className="px-3.5 py-1.5 bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] text-[12px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Nạp &amp; chạy đối chiếu
              </button>
            </div>

            {csvFeedback && (
              <div
                className={`text-[12px] px-3 py-2 rounded-[4px] border font-medium ${
                  csvFeedback.tone === 'ok'
                    ? 'bg-[#EEF4E4] border-[#B8D496] text-[#2A581B]'
                    : 'bg-[#FDF0EF] border-[#E4A19C] text-[#A8271E]'
                }`}
              >
                {csvFeedback.msg}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
