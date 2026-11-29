import {
  AlertCircle,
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
import { translateBillNote, translateFlagReason, useI18n } from '../lib/i18n';
import type { DashboardPayload, IssueReportPrefill, UserRole } from '../types/recx';

interface ReconciliationPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onOpenReportModal: (prefill?: IssueReportPrefill) => void;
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
  onOpenReportModal,
}: ReconciliationPageProps) {
  const { lang, t } = useI18n();
  const canEdit = ROLE_META[role].canEdit;
  const isFactory = role === 'nha_may';
  const isAdmin = role === 'quan_tri';

  const [threshold, setThreshold] = useState(dashboard.site.nguong_lech_pct);
  const [selectedFlagId, setSelectedFlagId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [explainErr, setExplainErr] = useState<string | null>(null);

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
      const msg = t(
        'Vui lòng nhập lý do giải trình kỹ thuật (tối thiểu 5 ký tự).',
        'Please enter a technical explanation (minimum 5 characters).'
      );
      setExplainErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (evidence.trim().length < 3) {
      const msg = t(
        'Vui lòng nhập ghi chú bằng chứng đính kèm (tối thiểu 3 ký tự).',
        'Please enter an evidence note (minimum 3 characters).'
      );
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
      onNotify(
        t(
          'Đã ghi bản điều chỉnh nối tiếp vào chuỗi SHA-256.',
          'Adjustment record appended to SHA-256 chain.'
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('Lỗi gửi giải trình', 'Explanation failed');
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
    // Do not prefill missing IoT from EVN meter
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
      const msg = t(
        'Vui lòng nhập đủ 3 số đo hợp lệ (Tổng phát, Bán lưới EVN và IoT).',
        'Please enter valid numbers for Generation, EVN Export, and IoT.'
      );
      setReplaceErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (repReason.trim().length < 5) {
      const msg = t(
        'Vui lòng nhập lý do thay thế số đo (tối thiểu 5 ký tự).',
        'Please enter a replacement reason (minimum 5 characters).'
      );
      setReplaceErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (repEvidence.trim().length < 3) {
      const msg = t(
        'Vui lòng nhập ghi chú chứng từ đối chiếu (tối thiểu 3 ký tự).',
        'Please enter verification evidence (minimum 3 characters).'
      );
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
        t(
          'Đã ghi bản thay thế vào chuỗi SHA-256 và cập nhật đối chiếu EVN.',
          'Replacement record appended to SHA-256 chain and EVN variance recalculated.'
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('Lỗi nạp bản thay thế', 'Replacement failed');
      setReplaceErr(msg);
      onNotify(msg, 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCsv() {
    if (!csvText.trim()) {
      const msg = t('Nội dung CSV đang trống.', 'CSV content is empty.');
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
      const displayMsg =
        lang === 'en'
          ? res.imported === 0 && res.skipped_duplicates > 0
            ? `Skipped ${res.skipped_duplicates} duplicate row(s) already in ledger.`
            : `Imported ${res.imported} row(s). EVN ${res.monthly_bill?.ky_chot ?? ''}: variance ${formatNum(res.monthly_bill?.sai_lech_pct, 2, 'en')}%.`
          : res.message;
      setCsvFeedback({ tone, msg: displayMsg });
      onRefresh();
      onNotify(displayMsg, tone);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('Lỗi kiểm tra dữ liệu CSV', 'CSV import error');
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
      const msg = t(
        'Kỳ chốt không hợp lệ (tháng 01–12, VD: "01/2026").',
        'Invalid period (month must be 01–12, e.g. "01/2026").'
      );
      setBillErr(msg);
      onNotify(msg, 'err');
      return;
    }
    if (!soBienBanEvn.trim() || soBienBanEvn.trim().length < 4) {
      const msg = t(
        'Vui lòng nhập số biên bản hoặc tên tệp EVN (tối thiểu 4 ký tự).',
        'Please enter EVN statement reference (minimum 4 characters).'
      );
      setBillErr(msg);
      onNotify(msg, 'err');
      return;
    }
    const expVal = Number(evnExport);
    const impVal = Number(evnImport);
    if (!Number.isFinite(expVal) || expVal < 0 || !Number.isFinite(impVal) || impVal < 0) {
      const msg = t('Số kWh bán lưới và mua lưới phải ≥ 0.', 'Export and import kWh must be ≥ 0.');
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
        t(
          `Đã lưu biên bản EVN ${updated.so_bien_ban_evn} (Bán: ${formatNum(updated.evn_ban_luoi_kwh, 1, lang)} · Mua: ${formatNum(updated.evn_mua_luoi_kwh, 1, lang)} kWh).`,
          `Saved EVN statement ${updated.so_bien_ban_evn} (Export: ${formatNum(updated.evn_ban_luoi_kwh, 1, lang)} · Import: ${formatNum(updated.evn_mua_luoi_kwh, 1, lang)} kWh).`
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('Lỗi cập nhật biên bản', 'Update failed');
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
        t(
          `Đã lưu ngưỡng lệch theo giờ (${formatNum(threshold, 1, lang)}%), áp dụng cho các bản ghi mới.`,
          `Hourly variance threshold updated to ${formatNum(threshold, 1, lang)}% for new records.`
        )
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : t('Chỉ Quản trị được đổi ngưỡng', 'Admin role required'),
        'err'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            step: '01',
            title: t('Đủ 3 nguồn', '3 Sources Required'),
            desc: t(
              'Thiếu nguồn nào đánh dấu thiếu, không ước tính hay nội suy.',
              'Missing any source is marked incomplete — no interpolation.'
            ),
          },
          {
            step: '02',
            title: t('Giới hạn vật lý', 'Physical Bounds'),
            desc: t(
              'Ngoài giờ nắng = 0, không vượt công suất lắp đặt, bán lưới ≤ tổng phát.',
              'Night = 0, within installed capacity, export ≤ generation.'
            ),
          },
          {
            step: '03',
            title: t(
              `Lệch nguồn (≤ ${formatNum(dashboard.site.nguong_lech_pct, 1, lang)}%)`,
              `Source Match (≤ ${formatNum(dashboard.site.nguong_lech_pct, 1, lang)}%)`
            ),
            desc: t(
              'So sánh bán lưới theo giờ giữa cảm biến IoT và công tơ EVN.',
              'Hourly export cross-check between IoT sensor and EVN meter.'
            ),
          },
          {
            step: '04',
            title: t('Biên bản EVN (< 2%)', 'EVN Statement (< 2%)'),
            desc: t(
              'Đối chiếu tổng bán lưới cuối kỳ với biên bản chốt chỉ số EVN.',
              'Reconciles period export total against official EVN settlement.'
            ),
          },
        ].map((item) => (
          <div key={item.step} className="bg-white border border-[#CFDABC] rounded-[4px] p-3.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-[#2A581B] text-white rounded-[3px] whitespace-nowrap shrink-0">
                {t('BƯỚC', 'STEP')} {item.step}
              </span>
              <span className="text-[13px] font-bold text-[#1D251A] leading-snug">{item.title}</span>
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#CFDABC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#C8820E] shrink-0" />
            <div>
              <h2 className="text-[15px] font-bold text-[#1D251A]">
                {t(`Giờ bị gắn cờ (${flaggedRecords.length})`, `Flagged hours (${flaggedRecords.length})`)}
              </h2>
              <p className="text-[12px] text-[#556250]">
                {t(
                  'Các giờ này chưa đưa vào hồ sơ. Khi giải trình hoặc thay thế, hệ thống ghi thêm bản nối tiếp và giữ nguyên bản gốc.',
                  'Excluded from dossier until resolved. Explanations and replacements are appended while preserving originals.'
                )}
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <Settings2 className="w-3.5 h-3.5 text-[#556250]" />
              <span>{t('Ngưỡng lệch:', 'Threshold:')}</span>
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
                {t('Lưu', 'Save')}
              </button>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          {flaggedRecords.length === 0 ? (
            <div className="bg-[#EEF4E4] border border-[#B8D496] rounded-[4px] p-4 flex items-center gap-2.5 text-[13px] text-[#2A581B] font-medium">
              <CheckCircle2 className="w-4 h-4" />
              {t('Không còn khung giờ nào bị gắn cờ.', 'No flagged hours remaining.')}
            </div>
          ) : (
            flaggedRecords.map((r) => {
              const st = statusMeta(r.trang_thai, lang);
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
                            {t('Lệch', 'Diff')} {formatNum(r.lech_nguon_pct, 1, lang)}%
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[#556250] tabular-nums">
                        Inverter (A): <strong>{formatNum(r.tong_phat_kwh, 1, lang)} kWh</strong> ·{' '}
                        {t('Công tơ EVN (C)', 'EVN Meter (C)')}:{' '}
                        <strong>{formatNum(r.ban_luoi_kwh, 1, lang)} kWh</strong> ·{' '}
                        {t('IoT (B)', 'IoT (B)')}:{' '}
                        <strong>{formatNum(r.giam_sat_ban_luoi_kwh, 1, lang)} kWh</strong>
                      </div>
                      <ul className="text-[12px] text-[#8A5004] list-disc list-inside">
                        {r.flag_reasons.map((msg, i) => (
                          <li key={i}>{translateFlagReason(msg, lang)}</li>
                        ))}
                      </ul>
                      {!isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenReportModal({
                              category: 'so_lieu',
                              severity: r.trang_thai === 'bat_thuong_vat_ly' ? 'cao' : 'trung_binh',
                              ref_type: 'hourly_record',
                              ref_label: `#${r.chain_index} · ${formatDateVn(r.bat_dau)} ${formatHourRange(r.bat_dau, r.ket_thuc)}`,
                              ref_hash: r.record_hash,
                            })
                          }
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#556250] hover:text-[#2A581B] cursor-pointer"
                        >
                          <AlertCircle className="w-3 h-3" />
                          {t('Báo vấn đề với giờ này', 'Report issue on this hour')}
                        </button>
                      )}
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
                        {isOpen
                          ? t('Đóng mẫu giải trình', 'Close form')
                          : t('Giải trình & điều chỉnh', 'Explain & adjust')}
                      </button>
                    )}

                    {r.trang_thai === 'co_lech_nguon' && isAdmin && (
                      <span className="text-[11.5px] px-2.5 py-1 bg-[#FAFBF5] border border-[#CFDABC] text-[#556250] rounded-[4px]">
                        {t('Chỉ Nhà máy được gửi giải trình', 'Factory role required to explain')}
                      </span>
                    )}

                    {r.trang_thai === 'bat_thuong_vat_ly' && (
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-[11px] px-2.5 py-1 bg-[#FDF0EF] border border-[#E4A19C] text-[#A8271E] font-semibold rounded-[4px]">
                          {t(
                            'Không giải trình được — cần nạp lại số đo đúng',
                            'Cannot explain — submit corrected reading'
                          )}
                        </span>
                        {canReplace && (
                          <button
                            type="button"
                            onClick={() => openReplaceForm(r)}
                            className="px-3 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] cursor-pointer"
                          >
                            {isReplaceOpen
                              ? t('Đóng mẫu thay thế', 'Close form')
                              : t('Nạp bản thay thế', 'Submit replacement')}
                          </button>
                        )}
                      </div>
                    )}

                    {r.trang_thai === 'thieu_du_lieu' && (
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-[11px] px-2.5 py-1 bg-[#FAFBF5] border border-[#CFDABC] text-[#556250] rounded-[4px]">
                          {t('Thiếu nguồn — không nội suy', 'Missing source — no interpolation')}
                        </span>
                        {canReplace && (
                          <button
                            type="button"
                            onClick={() => openReplaceForm(r)}
                            className="px-3 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] cursor-pointer"
                          >
                            {isReplaceOpen
                              ? t('Đóng mẫu thay thế', 'Close form')
                              : t('Bổ sung đủ 3 nguồn', 'Supply all 3 sources')}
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
                        {lang === 'en' ? (
                          <>
                            Appends a <strong>Manual replacement</strong> record (unsigned) and
                            separates it in the dossier while keeping the original. Never copy EVN
                            meter readings into a blank IoT field.
                          </>
                        ) : (
                          <>
                            Bản thay thế được ghi nối tiếp với nhãn <strong>Nhập tay thay thế</strong>{' '}
                            (không chữ ký thiết bị) và tách riêng trong hồ sơ; bản gốc giữ nguyên.
                            Không chép số EVN vào ô IoT trống.
                          </>
                        )}
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-[12px]">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            {t('Tổng phát Inverter (kWh) *', 'Inverter Gen (kWh) *')}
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
                            {t('Bán lưới EVN (kWh) *', 'EVN Export (kWh) *')}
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
                            {t('IoT giám sát bán lưới (kWh) *', 'IoT Export Check (kWh) *')}
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={repIot}
                            onChange={(e) => setRepIot(e.target.value)}
                            placeholder={t('Nhập số đo thực từ IoT...', 'Actual IoT reading...')}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            {t('Mua lưới EVN (kWh)', 'EVN Import (kWh)')}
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
                            {t('Lý do thay thế (tối thiểu 5 ký tự) *', 'Reason (min 5 chars) *')}
                          </label>
                          <input
                            value={repReason}
                            onChange={(e) => setRepReason(e.target.value)}
                            placeholder={t(
                              'VD: Đọc lại chỉ số gốc từ công tơ EVN & cảm biến IoT.',
                              'e.g. Re-read meter registers after RS485 dropout.'
                            )}
                            className="w-full px-3 py-1.5 text-[12px] bg-white border border-[#CFDABC] rounded-[4px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D251A] mb-1">
                            {t('Bằng chứng đối chiếu (tối thiểu 3 ký tự) *', 'Evidence (min 3 chars) *')}
                          </label>
                          <input
                            value={repEvidence}
                            onChange={(e) => setRepEvidence(e.target.value)}
                            placeholder={t(
                              'VD: Biên bản công tơ EVN & log RS485',
                              'e.g. EVN meter log & RS485 dump'
                            )}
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
                          {t('Lưu bản thay thế vào chuỗi', 'Append replacement record')}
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
                          {t(
                            'Lý do giải trình kỹ thuật (tối thiểu 5 ký tự) *',
                            'Technical explanation (min 5 chars) *'
                          )}
                        </label>
                        <input
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder={t(
                            'VD: Chuyển nguồn tủ MSB làm lệch 5 phút đầu giờ, lấy số công tơ EVN.',
                            'e.g. MSB switchover caused 5-min drift; using EVN meter.'
                          )}
                          className="w-full px-3 py-2 text-[12.5px] bg-white border border-[#CFDABC] rounded-[4px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-semibold text-[#1D251A] mb-1">
                          {t('Bằng chứng đính kèm (tối thiểu 3 ký tự) *', 'Evidence note (min 3 chars) *')}
                        </label>
                        <input
                          value={evidence}
                          onChange={(e) => setEvidence(e.target.value)}
                          placeholder={t(
                            'VD: Biên bản vận hành 15/01/2026 + ảnh công tơ EVN',
                            'e.g. Ops log 15/01/2026 + EVN meter photo'
                          )}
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
                          {t('Lưu bản điều chỉnh vào chuỗi', 'Append adjustment record')}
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

      <div className={`grid grid-cols-1 ${canEdit ? 'lg:grid-cols-2' : ''} gap-5`}>
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECD9] pb-3">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#2A581B]" />
              <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                {t('Bước 4 · Biên bản chốt chỉ số EVN', 'Step 4 · EVN Settlement Statement')}
              </h3>
            </div>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border tabular-nums ${
                billOverride.dat_nguong_2pct
                  ? 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
                  : 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
              }`}
            >
              {t('Lệch bán lưới', 'Export variance')} {formatNum(billOverride.sai_lech_pct, 2, lang)}% (&lt; 2%)
            </span>
          </div>

          {dashboard.monthly_bills_by_period &&
            Object.keys(dashboard.monthly_bills_by_period).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-[#556250] font-medium">
                  {t('Biên bản đã lưu:', 'Saved periods:')}
                </span>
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
              <div className="text-[11px] text-[#556250]">
                {t('Bán lưới · Hệ thống / EVN', 'Export · System / EVN')}
              </div>
              <div className="text-[16px] font-bold text-[#1D251A] tabular-nums mt-0.5">
                {formatNum(billOverride.he_thong_ban_luoi_kwh, 1, lang)} /{' '}
                <span className="text-[#2A581B]">{formatNum(billOverride.evn_ban_luoi_kwh, 1, lang)}</span>{' '}
                <span className="text-[11px] font-normal text-[#556250]">kWh</span>
              </div>
              <div className="text-[11px] text-[#556250] mt-0.5 tabular-nums">
                {t('Sai lệch:', 'Variance:')}{' '}
                <strong>{formatNum(billOverride.sai_lech_pct, 2, lang)}%</strong>
              </div>
            </div>
            <div className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3">
              <div className="text-[11px] text-[#556250]">
                {t('Mua lưới · Hệ thống / EVN', 'Import · System / EVN')}
              </div>
              <div className="text-[16px] font-bold text-[#1D251A] tabular-nums mt-0.5">
                {formatNum(billOverride.he_thong_mua_luoi_kwh, 1, lang)} /{' '}
                <span className="text-[#2A581B]">{formatNum(billOverride.evn_mua_luoi_kwh, 1, lang)}</span>{' '}
                <span className="text-[11px] font-normal text-[#556250]">kWh</span>
              </div>
              <div className="text-[11px] text-[#556250] mt-0.5 tabular-nums">
                {t('Sai lệch:', 'Variance:')}{' '}
                <strong>{formatNum(billOverride.sai_lech_mua_luoi_pct, 2, lang)}%</strong>
              </div>
            </div>
          </div>

          {canEdit ? (
            <form onSubmit={handleUpdateBill} noValidate className="space-y-3 text-[12.5px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#556250] mb-1">
                    {t('Kỳ chốt (MM/YYYY) *', 'Period (MM/YYYY) *')}
                  </label>
                  <input
                    value={kyChot}
                    onChange={(e) => setKyChot(e.target.value)}
                    placeholder={t('VD: 01/2026', 'e.g. 01/2026')}
                    className="w-full px-2.5 py-1.5 border border-[#CFDABC] rounded-[4px] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#556250] mb-1">
                    {t('Số hiệu biên bản EVN *', 'EVN statement ref *')}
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
                    {t('EVN Bán lưới (kWh)', 'EVN Export (kWh)')}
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
                    {t('EVN Mua lưới (kWh)', 'EVN Import (kWh)')}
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
                <span className="text-[11.5px] text-[#556250]">
                  {translateBillNote(billOverride.ghi_chu, lang)}
                </span>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-1.5 bg-[#2A581B] hover:bg-[#1F4413] text-white text-[12px] font-semibold rounded-[4px] cursor-pointer shrink-0"
                >
                  {t('Cập nhật đối chiếu', 'Save reconciliation')}
                </button>
              </div>
            </form>
          ) : (
            <p className="text-[12px] text-[#556250]">
              {translateBillNote(billOverride.ghi_chu, lang)}
            </p>
          )}
        </section>

        {canEdit && (
          <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECD9] pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#2A581B]" />
                <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                  {t('Nhập CSV Công tơ EVN & Inverter', 'Import EVN Meter & Inverter CSV')}
                </h3>
              </div>
              <select
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as 'gio' | 'thang')}
                className="text-[11.5px] px-2 py-1 border border-[#CFDABC] rounded-[4px] bg-[#FAFBF5]"
              >
                <option value="gio">{t('Mức dữ liệu: Theo giờ', 'Granularity: Hourly')}</option>
                <option value="thang">
                  {t('Mức dữ liệu: Theo tháng (không nội suy giờ)', 'Granularity: Monthly (no interpolation)')}
                </option>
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
                {t(
                  'Mẫu kỳ 02/2026 (tách riêng với 01/2026) · Cần đủ 3 nguồn, mốc tròn 1 giờ.',
                  'Sample for 02/2026 (separate from 01/2026) · Requires 3 sources and whole-hour slots.'
                )}
              </span>
              <button
                type="button"
                onClick={handleImportCsv}
                disabled={busy}
                className="px-3.5 py-1.5 bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] text-[12px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {t('Nạp CSV & đối chiếu', 'Import & reconcile')}
              </button>
            </div>

            {csvFeedback && (
              <div
                className={`text-[12px] font-medium px-3 py-2 rounded-[4px] border ${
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
