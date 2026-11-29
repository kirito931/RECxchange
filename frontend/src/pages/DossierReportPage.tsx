import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileJson,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Link as LinkIcon,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sun,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import {
  formatDateTimeVn,
  formatDateVn,
  formatHourRange,
  formatNum,
  recordStatusDisplay,
} from '../lib/format';
import {
  buildLocalizedStatement,
  translateBlockReason,
  translateChecklistItem,
  translateDataLevel,
  translateDoubleCountNote,
  translateGate,
  translateOnSiteNote,
  translateScope2Note,
  translateSiteName,
  translateVerificationLevel,
  useI18n,
} from '../lib/i18n';
import { downloadJson, openPrintableDossierPdf } from '../lib/pdfExport';
import type { DashboardPayload, DossierReport, UserRole } from '../types/recx';

interface DossierReportPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export function DossierReportPage({
  dashboard,
  role,
  onRefresh,
  onNotify,
}: DossierReportPageProps) {
  const { lang, t } = useI18n();
  const [dossier, setDossier] = useState<DossierReport | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('');

  const [irecMwhInput, setIrecMwhInput] = useState<string>('0');
  const [irecCertInput, setIrecCertInput] = useState<string>('');
  const [irecProofInput, setIrecProofInput] = useState<string>('');
  const [appliedIrec, setAppliedIrec] = useState({ mwh: 0, cert: '', proof: '' });

  const [linkLabel, setLinkLabel] = useState(
    'Đường dẫn kiểm toán chỉ đọc — Nhãn hàng / Kiểm toán viên'
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const isAuditor = role === 'kiem_toan_vien';
  const effectiveIrecMwh = isAuditor ? 0 : appliedIrec.mwh;
  const effectiveIrecCert = isAuditor ? '' : appliedIrec.cert;
  const effectiveIrecProof = isAuditor ? '' : appliedIrec.proof;

  useEffect(() => {
    void api
      .getDossier(
        false,
        'json',
        effectiveIrecMwh,
        effectiveIrecCert,
        effectiveIrecProof,
        selectedPeriod || undefined
      )
      .then((res) => {
        setDossier(res);
        if (!selectedPeriod && res.selected_period) {
          setSelectedPeriod(res.selected_period);
        }
      })
      .catch(() => {});
  }, [
    role,
    selectedPeriod,
    effectiveIrecMwh,
    effectiveIrecCert,
    effectiveIrecProof,
    dashboard.all_chain_records.length,
    dashboard.chain_integrity.valid,
    dashboard.monthly_bill.ngay_cap_nhat,
    dashboard.export_blocked,
  ]);

  useEffect(() => {
    if (!previewOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setPreviewOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewOpen]);

  function handleApplyIrec(e: React.FormEvent) {
    e.preventDefault();
    const num = Math.max(0, Number(irecMwhInput) || 0);
    setAppliedIrec({
      mwh: num,
      cert: irecCertInput.trim(),
      proof: irecProofInput.trim(),
    });
    if (num > 0 && (!irecCertInput.trim() || !irecProofInput.trim())) {
      onNotify(
        t(
          'Đang ở chế độ giả định tính thử (thiếu mã chứng chỉ hoặc chứng từ hủy I-REC).',
          'Applied as hypothetical estimate (missing I-REC certificate ID or redemption proof).'
        ),
        'err'
      );
    } else {
      onNotify(
        t(
          `Đã áp dụng khấu trừ I-REC đã hủy: ${formatNum(num, 3, lang)} MWh.`,
          `Applied retired I-REC deduction: ${formatNum(num, 3, lang)} MWh.`
        )
      );
    }
  }

  async function handleExportPdf() {
    if (!dossier || dossier.export_blocked) {
      onNotify(translateBlockReason(dossier?.block_reason, lang), 'err');
      return;
    }
    try {
      const fresh = await api.getDossier(
        true,
        'pdf',
        effectiveIrecMwh,
        effectiveIrecCert,
        effectiveIrecProof,
        dossier.selected_period
      );
      setDossier(fresh);
      openPrintableDossierPdf(fresh, lang);
      onRefresh();
      onNotify(
        t(
          `Đã mở bản in PDF kỳ ${fresh.selected_period_label}.`,
          `Opened printable PDF for period ${fresh.selected_period_label}.`
        )
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t('Không thể xuất PDF', 'PDF export failed'),
        'err'
      );
    }
  }

  async function handleExportCsv() {
    if (!dossier || dossier.export_blocked) {
      onNotify(translateBlockReason(dossier?.block_reason, lang), 'err');
      return;
    }
    try {
      await api.downloadCsv(dossier.selected_period);
      onRefresh();
      onNotify(
        t(
          `Đã tải tệp CSV kỳ ${dossier.selected_period_label}.`,
          `Downloaded CSV for period ${dossier.selected_period_label}.`
        )
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t('Không thể tải CSV', 'CSV download failed'),
        'err'
      );
    }
  }

  async function handleExportJson() {
    if (!dossier || dossier.export_blocked) {
      onNotify(translateBlockReason(dossier?.block_reason, lang), 'err');
      return;
    }
    try {
      const fresh = await api.getDossier(
        true,
        'json',
        effectiveIrecMwh,
        effectiveIrecCert,
        effectiveIrecProof,
        dossier.selected_period
      );
      downloadJson(fresh, `RECxchange_${fresh.site.ma_he}_${fresh.selected_period}_dossier.json`);
      onRefresh();
      onNotify(
        t(
          `Đã tải hồ sơ JSON kỳ ${fresh.selected_period_label}.`,
          `Downloaded JSON dossier for period ${fresh.selected_period_label}.`
        )
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t('Không thể tải JSON', 'JSON download failed'),
        'err'
      );
    }
  }

  async function handleCreateLink(e: React.FormEvent) {
    e.preventDefault();
    if (!linkLabel.trim()) {
      onNotify(
        t('Vui lòng nhập nhãn cho đường dẫn chỉ đọc.', 'Please enter a label for the audit link.'),
        'err'
      );
      return;
    }
    setBusy(true);
    try {
      await api.createAuditLink(linkLabel.trim(), 30);
      onRefresh();
      onNotify(t('Đã tạo đường dẫn kiểm toán chỉ đọc.', 'Read-only audit link created.'));
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : t('Không đủ quyền tạo đường dẫn', 'Insufficient permissions'),
        'err'
      );
    } finally {
      setBusy(false);
    }
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}/audit/${token}`;
    void navigator.clipboard.writeText(url);
    onNotify(t(`Đã sao chép: ${url}`, `Copied: ${url}`));
  }

  if (!dossier) {
    return (
      <div className="bg-white border border-[#CFDABC] rounded-[4px] p-8 text-center text-[13px] text-[#556250]">
        {t('Đang tổng hợp hồ sơ I-REC & Scope 2...', 'Compiling I-REC & Scope 2 dossier...')}
      </div>
    );
  }

  const isBlocked = dossier.export_blocked;
  const isChainBroken = !dossier.integrity.chain_valid;
  const gates = dossier.readiness_gates || dashboard.readiness_gates || [];
  const passedCount = gates.filter((g) => g.passed).length;
  const auditUrlPreview = dossier.integrity.audit_link_token
    ? `${window.location.origin}/audit/${dossier.integrity.audit_link_token}`
    : t('Chưa tạo đường dẫn kiểm toán', 'No audit link created');
  const formatYm = (ym: string) => {
    const m = ym.match(/^(\d{4})-(\d{2})$/);
    return m ? `${m[2]}/${m[1]}` : ym;
  };
  const statementText = buildLocalizedStatement(dossier, lang);

  return (
    <div className="space-y-5">
      {isBlocked && (
        <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-4 flex items-start gap-3 text-[#A8271E]">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-[13px] space-y-1">
            <div className="font-bold">
              {t(
                `Khóa xuất hồ sơ (${passedCount}/${gates.length || 4} điều kiện đạt)`,
                `Export locked (${passedCount}/${gates.length || 4} checks passed)`
              )}
            </div>
            <p className="text-[12.5px]">{translateBlockReason(dossier.block_reason, lang)}</p>
          </div>
        </div>
      )}

      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECD9] pb-2.5">
          <div className="flex items-center gap-2">
            {isBlocked ? (
              <ShieldAlert className="w-4 h-4 text-[#C8372D]" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#2A581B]" />
            )}
            <h3 className="text-[14.5px] font-bold text-[#1D251A]">
              {t(
                `4 điều kiện xuất hồ sơ · Kỳ ${dossier.selected_period_label}`,
                `4 export readiness checks · Period ${dossier.selected_period_label}`
              )}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dossier.available_periods.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-[12px] text-[#556250]">
                <Calendar className="w-3.5 h-3.5 text-[#2A581B]" />
                <span>{t('Kỳ báo cáo:', 'Period:')}</span>
                <select
                  value={dossier.selected_period}
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="px-2 py-1 bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] text-[12px] font-semibold text-[#1D251A]"
                >
                  {dossier.available_periods.map((ym) => (
                    <option key={ym} value={ym}>
                      {t('Kỳ', 'Period')} {formatYm(ym)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <span
              className={`text-[11.5px] font-semibold px-2.5 py-0.5 rounded-[3px] border ${
                isBlocked
                  ? 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]'
                  : 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]'
              }`}
            >
              {isBlocked
                ? t(`Khóa xuất (${passedCount}/${gates.length})`, `Locked (${passedCount}/${gates.length})`)
                : t(`Sẵn sàng (${passedCount}/${gates.length})`, `Ready (${passedCount}/${gates.length})`)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {gates.map((g) => {
            const tg = translateGate(g, lang);
            return (
              <div
                key={g.id}
                className={`border rounded-[4px] p-3 text-[12px] ${
                  g.passed
                    ? 'bg-[#FAFBF5] border-[#B8D496]'
                    : 'bg-[#FDF0EF] border-[#E4A19C]'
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

      <section className="bg-white border border-[#CFDABC] border-l-[4px] border-l-[#2A581B] rounded-[4px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <h2 className="text-[16px] font-bold text-[#1D251A]">
              {t('Hồ sơ bằng chứng điện sạch', 'Clean electricity evidence dossier')}
            </h2>
            <div className="text-[12.5px] text-[#354430]">
              <strong>{t('Mức dữ liệu:', 'Data granularity:')}</strong>{' '}
              {translateDataLevel(dossier.metadata_disclosure.muc_du_lieu, lang)}
              <span className="mx-2 text-[#B9C8A5]">|</span>
              <strong>{t('Xác minh:', 'Verification:')}</strong>{' '}
              {translateVerificationLevel(dossier.metadata_disclosure.muc_xac_minh, lang)}
            </div>
            <p className="text-[12px] text-[#556250]">
              {t(
                'Hồ sơ đo đếm và đối chiếu sản lượng — không phải chứng chỉ I-REC.',
                'Metering & reconciliation dossier — not an I-REC certificate.'
              )}{' '}
              {translateDoubleCountNote(dossier.metadata_disclosure.nguyen_tac_chong_tinh_hai_lan, lang)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className={`px-3 py-2 text-[12.5px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 border cursor-pointer ${
                isBlocked
                  ? 'bg-[#FDF0EF] hover:bg-[#FADBD8] text-[#A8271E] border-[#E4A19C]'
                  : 'bg-white hover:bg-[#EEF4E4] text-[#2A581B] border-[#2A581B]'
              }`}
            >
              <Eye className="w-4 h-4" />
              {isBlocked
                ? t('Xem bản nháp (KHÔNG HỢP LỆ)', 'Preview draft (INVALID)')
                : t('Xem bản in PDF', 'Preview PDF')}
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isBlocked}
              className={`px-3.5 py-2 text-[12.5px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 ${
                isBlocked
                  ? 'bg-[#F3ECEB] text-[#A8271E] border border-[#E4A19C] cursor-not-allowed'
                  : 'bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] cursor-pointer'
              }`}
            >
              {isBlocked ? <Lock className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
              {t('Xuất PDF', 'Export PDF')}
            </button>

            {isBlocked ? (
              <span className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#F3ECEB] text-[#A8271E] border border-[#E4A19C] rounded-[4px] inline-flex items-center gap-1.5 cursor-not-allowed">
                <Lock className="w-4 h-4" /> {t('CSV (Đã khóa)', 'CSV (Locked)')}
              </span>
            ) : (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {t('Tải CSV', 'Download CSV')}
              </button>
            )}

            <button
              type="button"
              onClick={handleExportJson}
              disabled={isBlocked}
              className={`px-3.5 py-2 text-[12.5px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 border ${
                isBlocked
                  ? 'bg-[#F3ECEB] text-[#A8271E] border-[#E4A19C] cursor-not-allowed'
                  : 'bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border-[#B8D496] cursor-pointer'
              }`}
            >
              {isBlocked ? <Lock className="w-4 h-4" /> : <FileJson className="w-4 h-4" />}
              {t('Tải JSON', 'Download JSON')}
            </button>
          </div>
        </div>

        <div
          className={`border rounded-[4px] p-3.5 text-[12.5px] ${
            isBlocked
              ? 'bg-[#FDF0EF] border-[#E4A19C] text-[#A8271E]'
              : 'bg-[#FEF6E4] border-[#E8C87E] text-[#1D251A]'
          }`}
        >
          <div
            className={`text-[11px] font-bold uppercase tracking-[0.04em] mb-1 ${
              isBlocked ? 'text-[#A8271E]' : 'text-[#945804]'
            }`}
          >
            {isBlocked
              ? t('Tuyên bố bị đình chỉ', 'Disclosure suspended')
              : t('Mẫu tuyên bố số liệu cho nhãn hàng', 'Suggested disclosure statement')}
          </div>
          <p className="italic">"{statementText}"</p>
        </div>
      </section>

      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-4">
        <div className="border-b border-[#E5ECD9] pb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h3 className="text-[15px] font-bold text-[#1D251A]">
              {t('Phần A · Phát thải Scope 2 (GHG Protocol)', 'Part A · Scope 2 Emissions (GHG Protocol)')}
            </h3>
            <p className="text-[12px] text-[#556250] mt-0.5">
              {translateScope2Note(dossier.scope2.chu_thich, lang)}
            </p>
          </div>

          <span className="font-mono text-[11.5px] font-semibold px-2.5 py-1.5 bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[3px] shrink-0">
            {t('Hệ số lưới VN', 'VN Grid Factor')} ({dossier.scope2.nam_tham_chieu_he_so}):{' '}
            {formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3, lang)} tCO₂/MWh
          </span>
        </div>

        {isAuditor ? (
          <div className="text-[12px] text-[#556250] bg-[#FAFBF5] border border-[#CFDABC] px-3 py-2 rounded-[4px] inline-flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#2A581B]" />
            {t('I-REC đã hủy bù điện lưới:', 'Retired I-REC for grid power:')}{' '}
            <strong>{formatNum(dossier.scope2.irec_da_huy_mwh, 3, lang)} MWh</strong> (
            {t('Chỉ đọc', 'Read-only')})
          </div>
        ) : (
          <form
            onSubmit={handleApplyIrec}
            noValidate
            className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3.5 space-y-2.5 text-[12px]"
          >
            <div className="font-semibold text-[#1D251A]">
              {t(
                'Khấu trừ I-REC đã hủy cho điện mua lưới (Market-based Scope 2)',
                'Retired I-REC deduction for grid power (Market-based Scope 2)'
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-[11px] text-[#556250] mb-1">
                  {t('I-REC đã hủy (MWh)', 'Retired I-REC (MWh)')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={irecMwhInput}
                  onChange={(e) => setIrecMwhInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] font-mono text-[#1D251A]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[11px] text-[#556250] mb-1">
                  {t('Mã chứng chỉ I-REC (để tính chính thức)', 'I-REC certificate ID (for official claim)')}
                </label>
                <input
                  type="text"
                  value={irecCertInput}
                  onChange={(e) => setIrecCertInput(e.target.value)}
                  placeholder="VD: IREC-VN-2026-000182"
                  className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] font-mono text-[#1D251A]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11px] text-[#556250] mb-1">
                  {t('Chứng từ / tệp xác nhận hủy', 'Redemption proof / file')}
                </label>
                <input
                  type="text"
                  value={irecProofInput}
                  onChange={(e) => setIrecProofInput(e.target.value)}
                  placeholder="VD: Redemption_Statement_Q1.pdf"
                  className="w-full px-2.5 py-1.5 bg-white border border-[#CFDABC] rounded-[4px] text-[#1D251A]"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full px-3 py-1.5 bg-[#2A581B] hover:bg-[#1F4413] text-white font-semibold rounded-[4px] cursor-pointer"
                >
                  {t('Áp dụng', 'Apply')}
                </button>
              </div>
            </div>

            {dossier.scope2.irec_la_gia_dinh_tinh_thu && (
              <div className="bg-[#FEF6E4] border border-[#E5C17A] text-[#945804] px-3 py-2 rounded-[4px] flex items-start gap-2 text-[11.5px]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>{t('GIẢ ĐỊNH TÍNH THỬ:', 'HYPOTHETICAL ESTIMATE:')}</strong>{' '}
                  {t(
                    'Thiếu mã chứng chỉ hoặc chứng từ hủy I-REC. Số Market-based bên dưới chỉ để tham khảo và không đưa vào PDF hay tuyên bố chính thức.',
                    'Missing I-REC certificate ID or redemption proof. Market-based value below is for preview only and excluded from official PDF/statements.'
                  )}
                </span>
              </div>
            )}

            {dossier.scope2.irec_bi_gioi_han_theo_dien_luoi && (
              <div className="bg-[#FEF6E4] border border-[#E5C17A] text-[#945804] px-3 py-2 rounded-[4px] text-[11.5px]">
                <strong>{t('Giới hạn theo điện mua lưới:', 'Capped at grid import:')}</strong>{' '}
                {t(
                  `Số nhập (${formatNum(dossier.scope2.irec_da_huy_yeu_cau_mwh, 3, lang)} MWh) vượt điện mua lưới (${formatNum(dossier.scope2.dien_mua_luoi_mwh, 3, lang)} MWh), đã giới hạn tối đa ở ${formatNum(dossier.scope2.irec_da_huy_mwh, 3, lang)} MWh.`,
                  `Requested ${formatNum(dossier.scope2.irec_da_huy_yeu_cau_mwh, 3, lang)} MWh exceeds grid import (${formatNum(dossier.scope2.dien_mua_luoi_mwh, 3, lang)} MWh); capped at ${formatNum(dossier.scope2.irec_da_huy_mwh, 3, lang)} MWh.`
                )}
              </div>
            )}
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#556250]">
              {t(`Điện mua lưới (Kỳ ${dossier.selected_period_label})`, `Grid power (${dossier.selected_period_label})`)}
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#1D251A] tabular-nums">
              {isChainBroken ? (
                <span className="text-[#A8271E]">—</span>
              ) : (
                <>
                  {formatNum(dossier.scope2.dien_mua_luoi_kwh, 1, lang)}{' '}
                  <span className="text-[13px] font-medium text-[#556250]">kWh</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250] tabular-nums">
              {isChainBroken ? (
                t('Ẩn số liệu do chuỗi SHA-256 bị lỗi.', 'Hidden due to SHA-256 chain error.')
              ) : (
                <>
                  {formatNum(dossier.scope2.dien_mua_luoi_mwh, 3, lang)} MWh{' '}
                  {t('từ công tơ EVN.', 'from EVN meter.')}
                </>
              )}
            </p>
          </div>

          <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#556250]">
              {t('Scope 2 · Theo vị trí', 'Scope 2 · Location-based')}
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#1D251A] tabular-nums">
              {isChainBroken ? (
                <span className="text-[#A8271E]">—</span>
              ) : (
                <>
                  {formatNum(dossier.scope2.location_based_tco2, 3, lang)}{' '}
                  <span className="text-[13px] font-medium text-[#556250]">tCO₂</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250] tabular-nums">
              {isChainBroken
                ? t('Ẩn khi dữ liệu chưa hợp lệ.', 'Hidden while chain is invalid.')
                : `= ${formatNum(dossier.scope2.dien_mua_luoi_mwh, 3, lang)} MWh × ${formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3, lang)} tCO₂/MWh`}
            </p>
          </div>

          <div
            className={`border rounded-[4px] p-4 ${
              dossier.scope2.irec_la_gia_dinh_tinh_thu
                ? 'border-[#E5C17A] bg-[#FEF6E4]'
                : 'border-[#B8D496] bg-[#EEF4E4]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className={`text-[11.5px] uppercase font-semibold ${
                  dossier.scope2.irec_la_gia_dinh_tinh_thu ? 'text-[#945804]' : 'text-[#2A581B]'
                }`}
              >
                {t('Scope 2 · Theo thị trường', 'Scope 2 · Market-based')}
              </div>
              {dossier.scope2.irec_la_gia_dinh_tinh_thu && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 bg-[#E59A1A] text-[#1D251A] rounded-[2px] whitespace-nowrap">
                  {t('GIẢ ĐỊNH', 'ESTIMATE')}
                </span>
              )}
            </div>
            <div
              className={`mt-1.5 text-[24px] font-bold tabular-nums ${
                isChainBroken
                  ? 'text-[#A8271E]'
                  : dossier.scope2.irec_la_gia_dinh_tinh_thu
                    ? 'text-[#945804]'
                    : 'text-[#2A581B]'
              }`}
            >
              {isChainBroken ? (
                '—'
              ) : (
                <>
                  {formatNum(dossier.scope2.market_based_tco2, 3, lang)}{' '}
                  <span className="text-[13px] font-medium">tCO₂</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#32452A] tabular-nums">
              {isChainBroken ? (
                t('Ẩn do chuỗi SHA-256 bị lỗi.', 'Hidden due to SHA-256 error.')
              ) : (
                <>
                  {t('Khấu trừ', 'Deducted')}{' '}
                  <strong>{formatNum(dossier.scope2.irec_da_huy_mwh, 3, lang)} MWh</strong> I-REC
                  {dossier.scope2.irec_ma_chung_chi
                    ? ` (${dossier.scope2.irec_ma_chung_chi})`
                    : dossier.scope2.irec_da_huy_mwh > 0
                      ? t(' (tính thử, không đưa vào PDF)', ' (estimate only, excluded from PDF)')
                      : t(' trên phần mua lưới.', ' on grid imports.')}
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3.5">
        <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center gap-2">
          <Sun className="w-4 h-4 text-[#E59A1A]" />
          <h3 className="text-[15px] font-bold text-[#1D251A]">
            {t('Phần B · Điện mặt trời tự dùng tại chỗ (ngoài Scope 2)', 'Part B · On-Site Solar Self-Consumption (excl. Scope 2)')}
          </h3>
        </div>

        {dossier.on_site_renewable.canh_bao_ty_le_nhap_tay && (
          <div className="bg-[#FEF6E4] border border-[#E5C17A] border-l-[4px] border-l-[#E59A1A] rounded-[4px] px-3.5 py-2.5 flex items-start gap-2 text-[12px] text-[#8A5004]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C8820E]" />
            <span>
              <strong>{t('Tỷ lệ nhập tay ≥ 10%:', 'High manual ratio (≥ 10%):')}</strong>{' '}
              {t(
                `Nhập tay thay thế chiếm ${formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1, lang)}% (${formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1, lang)} kWh / ${dossier.on_site_renewable.so_gio_nhap_tay} giờ). Cần đối chiếu biên bản công tơ gốc cho các giờ này.`,
                `Manual replacements account for ${formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1, lang)}% (${formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1, lang)} kWh / ${dossier.on_site_renewable.so_gio_nhap_tay}h). Audit original meter logs for these slots.`
              )}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            className={`border rounded-[4px] p-4 ${
              dashboard.chain_integrity.valid
                ? 'border-[#B8D496] bg-[#EEF4E4]'
                : 'border-[#E4A19C] bg-[#FDF0EF]'
            }`}
          >
            <div
              className={`text-[11.5px] uppercase font-semibold ${
                dashboard.chain_integrity.valid ? 'text-[#2A581B]' : 'text-[#A8271E]'
              }`}
            >
              {t('Điện mặt trời tự dùng hợp lệ', 'Eligible on-site self-use')}
            </div>
            <div
              className={`mt-1.5 text-[24px] font-bold tabular-nums ${
                dashboard.chain_integrity.valid ? 'text-[#2A581B]' : 'text-[#A8271E]'
              }`}
            >
              {formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1, lang)}{' '}
              <span className="text-[13px] font-medium">kWh</span>
            </div>
            {dashboard.chain_integrity.valid ? (
              <p className="mt-1 text-[11.5px] text-[#32452A] tabular-nums">
                {formatNum(dossier.on_site_renewable.tu_dung_hop_le_mwh, 3, lang)} MWh ·{' '}
                <strong>{formatNum(dossier.summary.ty_le_dien_sach_tu_dung_pct, 1, lang)}%</strong>{' '}
                {t('tổng tiêu thụ nhà máy.', 'of total facility use.')}
              </p>
            ) : (
              <p className="mt-1 text-[11.5px] text-[#A8271E] font-medium">
                {t(
                  'Tạm khóa về 0 kWh do chuỗi SHA-256 hỏng — khôi phục toàn vẹn chuỗi để tính lại.',
                  'Temporarily locked at 0 kWh due to broken SHA-256 chain — restore integrity to recalculate.'
                )}
              </p>
            )}
            {dossier.on_site_renewable.so_gio_nhap_tay > 0 && (
              <div className="mt-2 pt-2 border-t border-[#B8D496] text-[11px] text-[#8A5004] space-y-0.5 tabular-nums">
                <div>
                  • {t('Tự động / ký số:', 'Automated / signed:')}{' '}
                  <strong>{formatNum(dossier.on_site_renewable.tu_dung_tu_thiet_bi_kwh, 1, lang)} kWh</strong>
                </div>
                <div>
                  • {t('Nhập tay thay thế:', 'Manual replacement:')}{' '}
                  <strong>{formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1, lang)} kWh</strong>{' '}
                  ({dossier.on_site_renewable.so_gio_nhap_tay}
                  {t(' giờ', 'h')} · {formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1, lang)}%)
                </div>
              </div>
            )}
          </div>

          <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#556250]">
              {t('Phát thải tự phát tại chỗ', 'On-site generation emissions')}
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#2A581B] tabular-nums">
              0 <span className="text-[13px] font-medium text-[#556250]">tCO₂</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#556250]">
              {t(
                'Không tính vào Scope 2; đã tách riêng phần bán lên lưới.',
                'Excluded from Scope 2; grid export separated.'
              )}
            </p>
          </div>

          <div className="border border-[#E8C87E] bg-[#FEF6E4] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#945804]">
              {t('Tham chiếu: Tránh phát thải lưới', 'Reference: Avoided grid emissions')}
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#945804] tabular-nums">
              {formatNum(dossier.on_site_renewable.tham_chieu_phat_thai_luoi_tranh_duoc_tco2, 3, lang)}{' '}
              <span className="text-[13px] font-medium">tCO₂</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#5C3B09]">
              {translateOnSiteNote(dossier.on_site_renewable.ghi_chu, lang)}
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#CFDABC]">
          <h3 className="text-[15px] font-bold text-[#1D251A]">
            {t('Danh mục 6 giấy tờ hồ sơ I-REC', 'I-REC Documentation Checklist (6 Files)')}
          </h3>
          <p className="text-[12px] text-[#556250]">
            {t(
              'Hồ sơ chuẩn bị sẵn để nộp qua đơn vị đăng ký I-REC — hệ thống không cấp chứng chỉ.',
              'Pre-filled package for submission via an I-REC registrant — RECxchange is not an issuer.'
            )}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] border-collapse">
            <thead>
              <tr className="bg-[#2A581B] text-white text-[11px] uppercase">
                <th className="py-2.5 px-3 text-center w-12">#</th>
                <th className="py-2.5 px-3 text-left">{t('Giấy tờ I-REC', 'Document')}</th>
                <th className="py-2.5 px-3 text-left">{t('Chu kỳ', 'Cycle')}</th>
                <th className="py-2.5 px-3 text-left">{t('Thông tin điền sẵn', 'Prepared details')}</th>
                <th className="py-2.5 px-3 text-left">{t('Trạng thái', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECD9]">
              {dossier.irec_checklist.map((item) => {
                const tc = translateChecklistItem(item, lang);
                return (
                  <tr key={item.stt} className="hover:bg-[#FAFBF5]">
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-[#2A581B]">
                      {item.stt}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#1D251A]">{tc.giay_to}</td>
                    <td className="py-2.5 px-3 text-[#556250] whitespace-nowrap">{tc.chu_ky}</td>
                    <td className="py-2.5 px-3 text-[#354430]">{tc.chi_tiet}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {item.trang_thai === 'san_sang' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-[#EEF4E4] text-[#2A581B] border border-[#B8D496] rounded-[3px]">
                          <CheckCircle2 className="w-3 h-3" /> {t('Sẵn sàng', 'Ready')}
                        </span>
                      )}
                      {item.trang_thai === 'cho_ben_thu_ba' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-[#FEF6E4] text-[#945804] border border-[#E5C17A] rounded-[3px]">
                          {t('Chờ bên thứ ba', 'Pending 3rd party')}
                        </span>
                      )}
                      {item.trang_thai === 'can_kiem_tra' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-[#FDF0EF] text-[#A8271E] border border-[#E4A19C] rounded-[3px]">
                          {t('Đang khóa', 'Locked')}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3.5">
          <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center gap-2">
            <LinkIcon className="w-4 h-4 text-[#2A581B]" />
            <h3 className="text-[14.5px] font-bold text-[#1D251A]">
              {t('Đường dẫn kiểm toán chỉ đọc', 'Read-only audit links')}
            </h3>
          </div>

          {!isAuditor && (
            <form onSubmit={handleCreateLink} noValidate className="flex flex-col sm:flex-row gap-2">
              <input
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                className="flex-1 px-3 py-1.5 text-[12.5px] border border-[#CFDABC] rounded-[4px] bg-[#FAFBF5]"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-3.5 py-1.5 bg-[#2A581B] hover:bg-[#1F4413] text-white text-[12px] font-semibold rounded-[4px] cursor-pointer shrink-0"
              >
                {t('Tạo đường dẫn', 'Create link')}
              </button>
            </form>
          )}

          <div className="space-y-2">
            {dashboard.audit_links.map((link) => (
              <div
                key={link.token}
                className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#1D251A]">{link.label}</div>
                  <div className="font-mono text-[11px] text-[#2A581B] truncate">
                    /audit/{link.token}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyLink(link.token)}
                    className="px-2.5 py-1 text-[11.5px] font-medium bg-white hover:bg-[#EEF4E4] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> {t('Sao chép', 'Copy')}
                  </button>
                  <a
                    href={`/audit/${link.token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 text-[11.5px] font-semibold bg-[#E59A1A] text-[#1D251A] rounded-[4px] inline-flex items-center gap-1"
                  >
                    {t('Mở trang', 'Open')} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3">
          <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center justify-between">
            <h3 className="text-[14.5px] font-bold text-[#1D251A] inline-flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#2A581B]" />
              {t('Nhật ký truy cập & xuất hồ sơ', 'Access & export log')}
            </h3>
            <span className="text-[11px] text-[#556250] font-mono">UTC+7</span>
          </div>
          <div className="space-y-2 max-h-[220px] overflow-y-auto text-[12px] pr-1">
            {dashboard.access_audit_logs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-2 border-b border-[#EEF4E4] pb-1.5"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[#1D251A]">{log.actor_name}</span>{' '}
                  <span className="text-[#556250]">· {log.target}</span>
                </div>
                <span className="font-mono text-[10.5px] text-[#556250] shrink-0">
                  {formatDateTimeVn(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewOpen(false);
          }}
        >
          <div className="bg-white border border-[#CFDABC] rounded-[6px] max-w-5xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div
              className={`px-3 sm:px-5 py-2.5 sm:py-3 text-white flex flex-wrap items-center justify-between gap-2 ${
                isBlocked ? 'bg-[#A8271E]' : 'bg-[#265018]'
              }`}
            >
              <div className="text-[13px] sm:text-[14px] font-bold leading-snug min-w-0 flex-1">
                {isBlocked
                  ? t(
                      `BẢN XEM TRƯỚC KHÔNG HỢP LỆ — Hồ sơ ${dossier.site.ma_he}`,
                      `INVALID DRAFT PREVIEW — Dossier ${dossier.site.ma_he}`
                    )
                  : t(
                      `Xem trước Bản in PDF — Hồ sơ ${dossier.site.ma_he}`,
                      `PDF Print Preview — Dossier ${dossier.site.ma_he}`
                    )}
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => void handleExportPdf()}
                  className={`px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-[12px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isBlocked
                      ? 'bg-white/20 text-white/75 cursor-not-allowed'
                      : 'bg-[#E59A1A] text-[#1D251A] cursor-pointer'
                  }`}
                >
                  {isBlocked ? (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {isBlocked ? t('Đã khóa in', 'Print locked') : t('In / Lưu PDF', 'Print / Save PDF')}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label={t('Đóng bản xem trước (Esc)', 'Close preview (Esc)')}
                  className="p-1.5 text-white/85 hover:text-white rounded-[4px] hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 text-[12.5px]">
              {isBlocked && (
                <div className="bg-[#FDF0EF] border-2 border-[#C8372D] rounded-[4px] p-3.5 space-y-2 text-[#A8271E]">
                  <div className="text-[14px] font-extrabold tracking-wide uppercase">
                    {t(
                      `✕ KHÔNG HỢP LỆ — CHƯA ĐẠT ĐỦ 4 ĐIỀU KIỆN (${passedCount}/${gates.length})`,
                      `✕ INVALID — READINESS CHECKS FAILED (${passedCount}/${gates.length})`
                    )}
                  </div>
                  <div className="text-[12px]">{translateBlockReason(dossier.block_reason, lang)}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11.5px]">
                    {gates.map((g) => {
                      const tg = translateGate(g, lang);
                      return (
                        <div
                          key={g.id}
                          className={`px-2.5 py-1.5 rounded-[3px] border ${
                            g.passed
                              ? 'bg-[#EEF4E4] border-[#B8D496] text-[#2A581B]'
                              : 'bg-white border-[#E4A19C] text-[#A8271E] font-semibold'
                          }`}
                        >
                          {g.passed ? t('✓ Đạt: ', '✓ Pass: ') : t('✕ Trượt: ', '✕ Fail: ')}
                          {tg.label} — {tg.detail}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b-2 border-[#2A581B] pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/greenfarm-logo.jpg"
                    alt="GreenFarm"
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#CFDABC] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[17px] sm:text-[18px] font-bold text-[#2A581B]">
                      REC<span className="text-[#E59A1A]">x</span>change
                    </div>
                    <div className="text-[10.5px] sm:text-[11px] text-[#556250] leading-snug">
                      {t(
                        'HỒ SƠ BẰNG CHỨNG ĐIỆN SẠCH TỰ DÙNG (KHÔNG PHẢI CHỨNG CHỈ I-REC)',
                        'CLEAN ELECTRICITY EVIDENCE DOSSIER (NOT AN I-REC CERTIFICATE)'
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-left sm:text-right text-[11.5px] shrink-0">
                  <div className="font-bold">
                    {translateSiteName(dossier.site.ten_nha_may, lang)} ·{' '}
                    {formatNum(dossier.site.cong_suat_kwp, 0, lang)} kWp
                  </div>
                  <div className="text-[#556250]">
                    {t('Công tơ EVN:', 'EVN Meter:')} {dossier.site.so_hieu_cong_to}
                  </div>
                  <div className="text-[#556250] font-mono text-[10.5px]">
                    {t('Xuất lúc:', 'Generated:')} {formatDateTimeVn(dossier.generated_at)} UTC+7
                  </div>
                </div>
              </div>

              <div className="bg-[#EEF4E4] border-l-4 border-[#2A581B] p-3 text-[12px] space-y-0.5">
                <div>
                  <strong>{t('Mức dữ liệu:', 'Data granularity:')}</strong>{' '}
                  {translateDataLevel(dossier.metadata_disclosure.muc_du_lieu, lang)}
                </div>
                <div>
                  <strong>{t('Xác minh:', 'Verification:')}</strong>{' '}
                  {translateVerificationLevel(dossier.metadata_disclosure.muc_xac_minh, lang)}
                </div>
                <div>
                  <strong>{t('Phạm vi:', 'Scope:')}</strong>{' '}
                  {t(
                    'Hồ sơ đo đếm và đối chiếu sản lượng — không phải chứng chỉ.',
                    'Metering & reconciliation evidence — not a certificate.'
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">
                    {t('Tự dùng hợp lệ', 'Eligible self-use')}
                  </div>
                  <div className="font-bold text-[15px] text-[#2A581B] tabular-nums">
                    {formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1, lang)} kWh
                  </div>
                  <div className="text-[10px] text-[#556250]">
                    ({dossier.summary.so_gio_hop_le}/{dossier.summary.tong_so_gio}{' '}
                    {t('giờ đạt', 'hours')})
                  </div>
                </div>
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">
                    {t('Mua lưới (Scope 2)', 'Grid import (Scope 2)')}
                  </div>
                  <div className="font-bold text-[15px] text-[#1D251A] tabular-nums">
                    {formatNum(dossier.scope2.dien_mua_luoi_kwh, 1, lang)} kWh
                  </div>
                </div>
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">
                    {t('Scope 2 Vị trí', 'Scope 2 Location')}
                  </div>
                  <div className="font-bold text-[15px] text-[#1D251A] tabular-nums">
                    {formatNum(dossier.scope2.location_based_tco2, 3, lang)} tCO₂
                  </div>
                </div>
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">
                    {t('Scope 2 Thị trường', 'Scope 2 Market (Official)')}
                  </div>
                  <div className="font-bold text-[15px] text-[#2A581B] tabular-nums">
                    {formatNum(
                      dossier.scope2.official_market_based_tco2 ??
                        dossier.scope2.location_based_tco2,
                      3,
                      lang
                    )}{' '}
                    tCO₂
                  </div>
                  {dossier.scope2.irec_la_gia_dinh_tinh_thu && (
                    <div className="text-[9.5px] text-[#945804] font-semibold">
                      {t('Không tính giả định I-REC', 'Excludes unverified I-REC')}
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full min-w-[680px] text-[11.5px] border-collapse">
                  <thead>
                    <tr className="bg-[#2A581B] text-white whitespace-nowrap">
                      <th className="p-2 text-left">{t('Ngày', 'Date')}</th>
                      <th className="p-2 text-left">{t('Giờ', 'Hour')}</th>
                      <th className="p-2 text-right">{t('Tổng phát', 'Gen')}</th>
                      <th className="p-2 text-right">{t('Bán lưới', 'Export')}</th>
                      <th className="p-2 text-right">{t('Tự dùng', 'Self-use')}</th>
                      <th className="p-2 text-right">{t('Mua lưới', 'Import')}</th>
                      <th className="p-2 text-left">{t('Trạng thái', 'Status')}</th>
                      <th className="p-2 text-left">{t('Hồ sơ', 'Dossier')}</th>
                      <th className="p-2 text-left">SHA-256</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5ECD9]">
                    {dossier.hourly_records.map((r) => {
                      const st = recordStatusDisplay(r, lang);
                      const included =
                        r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh';
                      return (
                        <tr key={r.id} className={included ? '' : 'bg-[#FEFBF2]'}>
                          <td className="p-1.5 font-mono whitespace-nowrap">
                            {formatDateVn(r.bat_dau)}
                          </td>
                          <td className="p-1.5 font-mono whitespace-nowrap">
                            {formatHourRange(r.bat_dau, r.ket_thuc)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums">
                            {formatNum(r.tong_phat_kwh, 1, lang)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums">
                            {formatNum(r.ban_luoi_kwh, 1, lang)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums font-bold text-[#2A581B]">
                            {formatNum(r.tu_dung_kwh, 1, lang)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums">
                            {formatNum(r.mua_luoi_kwh, 1, lang)}
                          </td>
                          <td className="p-1.5">
                            <span
                              className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] border whitespace-nowrap ${st.badgeClass}`}
                            >
                              {st.label}
                            </span>
                            {(r.adjustment_reason || r.evidence_note) && (
                              <div className="mt-1 text-[10px] text-[#455540] leading-snug max-w-[220px]">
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
                          <td className="p-1.5 whitespace-nowrap font-semibold text-[10.5px]">
                            {included ? (
                              <span className="text-[#2A581B]">{t('Tính vào', 'Included')}</span>
                            ) : (
                              <span className="text-[#A8271E]">{t('Loại trừ', 'Excluded')}</span>
                            )}
                          </td>
                          <td className="p-1.5 font-mono text-[10.5px]">
                            {r.record_hash.slice(0, 14)}…
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3.5 text-[11px] space-y-1">
                <div className="font-bold text-[#1D251A]">
                  {t('Xác minh toàn vẹn & Đường dẫn kiểm toán', 'Integrity & Audit Reference')}
                </div>
                <div>
                  <strong>{t('Chuỗi SHA-256:', 'SHA-256 chain:')}</strong>{' '}
                  {dossier.integrity.chain_valid ? t('HỢP LỆ', 'VALID') : t('LỖI', 'INVALID')} (
                  {dossier.integrity.total_chain_records} {t('bản ghi', 'records')}) ·{' '}
                  {t('Điều kiện:', 'Checks:')} {passedCount}/{gates.length}.
                </div>
                <div className="font-mono break-all">
                  <strong>Head Hash:</strong> {dossier.integrity.head_hash || 'N/A'}
                </div>
                <div className="font-mono break-all">
                  <strong>{t('Đường dẫn chỉ đọc:', 'Read-only link:')}</strong> {auditUrlPreview}
                </div>
                <div className="text-[#556250]">
                  {t('Nhấn', 'Press')}{' '}
                  <kbd className="px-1 py-0.5 bg-white border rounded">Esc</kbd>{' '}
                  {t('hoặc bấm ra ngoài để đóng.', 'or click outside to close.')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
