import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { IssueReportModal } from '../components/IssueReportModal';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { api } from '../lib/api';
import {
  formatDateTimeVn,
  formatDateVn,
  formatHourRange,
  formatNum,
  recordStatusDisplay,
} from '../lib/format';
import {
  translateBlockReason,
  translateDataLevel,
  translateGate,
  translateSiteName,
  translateVerificationLevel,
  useI18n,
} from '../lib/i18n';
import { openPrintableDossierPdf } from '../lib/pdfExport';
import type {
  AuditLink,
  ChainVerificationResult,
  DossierReport,
  HashAnchor,
  IssueReportPrefill,
} from '../types/recx';

interface AuditReadOnlyPageProps {
  token: string;
}

export function AuditReadOnlyPage({ token }: AuditReadOnlyPageProps) {
  const { lang, t } = useI18n();
  const [data, setData] = useState<{
    audit_link: AuditLink;
    read_only: boolean;
    dossier: DossierReport;
    chain_integrity: ChainVerificationResult;
    hash_anchors: HashAnchor[];
    raw_rejected_count: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPrefill, setReportPrefill] = useState<IssueReportPrefill | null>(null);

  const loadAudit = useCallback(
    async (showNotice = false) => {
      setVerifying(true);
      try {
        const res = await api.getAuditView(token);
        setData(res);
        setError(null);
        if (showNotice) {
          setNotice(
            res.chain_integrity.valid
              ? t(
                  `Đã kiểm tra lại lúc ${formatDateTimeVn(res.chain_integrity.verified_at)}: chuỗi SHA-256 hợp lệ (${res.chain_integrity.total_checked} bản ghi).`,
                  `Re-verified at ${formatDateTimeVn(res.chain_integrity.verified_at)}: SHA-256 chain valid (${res.chain_integrity.total_checked} records).`
                )
              : t(
                  `Phát hiện lỗi chuỗi SHA-256 tại #${res.chain_integrity.broken_indices.join(', #')}.`,
                  `SHA-256 chain mismatch at #${res.chain_integrity.broken_indices.join(', #')}.`
                )
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t('Lỗi tải đường dẫn kiểm toán', 'Failed to load audit link')
        );
      } finally {
        setVerifying(false);
      }
    },
    [token, t]
  );

  useEffect(() => {
    void loadAudit(false);
  }, [loadAudit]);

  function openReport(prefill?: IssueReportPrefill) {
    setReportPrefill(prefill || null);
    setReportOpen(true);
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F9FAF4] flex items-center justify-center p-6 relative">
        <div className="absolute top-4 right-4">
          <LanguageSwitcher variant="default" />
        </div>
        <div className="max-w-md w-full bg-white border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-6 space-y-3">
          <h1 className="text-[16px] font-bold text-[#A8271E]">
            {t('Không thể mở đường dẫn kiểm toán', 'Unable to open audit link')}
          </h1>
          <p className="text-[13px] text-[#556250]">{error}</p>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2A581B] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />{' '}
            {t('Quay về trang chủ RECxchange', 'Back to RECxchange Home')}
          </a>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F9FAF4] flex items-center justify-center text-[13px] text-[#556250]">
        {t(
          'Đang tải cổng kiểm toán chỉ đọc & xác minh SHA-256...',
          'Loading read-only audit portal & verifying SHA-256 chain...'
        )}
      </div>
    );
  }

  const { dossier, chain_integrity, audit_link } = data;
  const isBlocked = dossier.export_blocked || !chain_integrity.valid;
  const gates = dossier.readiness_gates || [];
  const passedGates = gates.filter((g) => g.passed).length;

  return (
    <div className="min-h-screen bg-[#F9FAF4] overflow-x-clip">
      <div className="bg-[#265018] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#1B3C10]">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/greenfarm-logo.jpg"
            alt="GreenFarm"
            className="w-9 h-9 rounded-full bg-white border border-[#8BB861] shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[16px] sm:text-[17px] font-bold truncate">
              REC<span className="text-[#F2A922]">x</span>change ·{' '}
              {t('Cổng Kiểm toán Chỉ đọc', 'Read-Only Audit Portal')}
            </div>
            <div className="text-[11px] text-[#B8D49E] truncate">{audit_link.label}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LanguageSwitcher variant="dark" compact />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-[#1B3A10] border border-[#4E803A] rounded-[3px]">
            <Lock className="w-3 h-3 text-[#F2A922]" /> {t('CHỈ ĐỌC', 'READ-ONLY')}
          </span>
          <button
            type="button"
            onClick={() => openReport({ category: 'ho_so', ref_type: 'dossier' })}
            className="px-3 py-1.5 text-[12px] font-semibold bg-[#356922] hover:bg-[#417E2B] text-white border border-[#5B9742] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#F2A922]" />
            {t('Báo vấn đề / Hỏi', 'Raise finding')}
          </button>
          <button
            type="button"
            disabled={isBlocked}
            onClick={() => openPrintableDossierPdf(dossier, lang)}
            className={`px-3 py-1.5 text-[12px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 ${
              isBlocked
                ? 'bg-[#C8372D] text-white opacity-70 cursor-not-allowed'
                : 'bg-[#E59A1A] text-[#1D251A] cursor-pointer'
            }`}
          >
            {isBlocked ? <Lock className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
            {t('Xuất PDF', 'Export PDF')}
          </button>
          {!isBlocked && (
            <button
              type="button"
              onClick={() => void api.downloadCsv(dossier.selected_period, token)}
              className="px-3 py-1.5 text-[12px] font-semibold bg-white text-[#2A581B] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> {t('Tải CSV', 'Download CSV')}
            </button>
          )}
        </div>
      </div>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {notice && (
          <div className="bg-[#EEF4E4] border border-[#B8D496] rounded-[4px] px-4 py-2.5 text-[12.5px] font-medium text-[#2A581B] flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[11px] font-bold opacity-70 hover:opacity-100 cursor-pointer"
            >
              {t('ĐÓNG', 'CLOSE')}
            </button>
          </div>
        )}

        <div className="bg-white border border-[#CFDABC] border-l-[4px] border-l-[#2A581B] rounded-[4px] p-4 text-[12.5px] space-y-1">
          <div>
            <strong>{t('Mức dữ liệu:', 'Data granularity:')}</strong>{' '}
            {translateDataLevel(dossier.metadata_disclosure.muc_du_lieu, lang)}
          </div>
          <div>
            <strong>{t('Xác minh:', 'Verification:')}</strong>{' '}
            {translateVerificationLevel(dossier.metadata_disclosure.muc_xac_minh, lang)}
          </div>
          <div>
            <strong>{t('Thời điểm kiểm tra:', 'Checked at:')}</strong>{' '}
            {formatDateTimeVn(dossier.generated_at)} UTC+7
          </div>
          <div className="text-[#945804] font-semibold">
            {t(
              'Hồ sơ đo đếm và đối chiếu sản lượng — không phải chứng chỉ I-REC.',
              'Metering and reconciliation evidence dossier — not an I-REC certificate.'
            )}
          </div>
        </div>

        <div
          className={`border rounded-[4px] p-4 space-y-3 ${
            !isBlocked
              ? 'bg-[#EEF4E4] border-[#B8D496] text-[#2A581B]'
              : 'bg-[#FDF0EF] border-[#E4A19C] text-[#A8271E]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {!isBlocked ? (
                <ShieldCheck className="w-5 h-5 shrink-0" />
              ) : (
                <ShieldAlert className="w-5 h-5 shrink-0" />
              )}
              <div className="text-[13px] font-semibold">
                {!isBlocked
                  ? t(
                      `Đủ điều kiện (${passedGates}/${gates.length || 4}) · Chuỗi SHA-256 hợp lệ (${chain_integrity.total_checked} bản ghi)`,
                      `Ready (${passedGates}/${gates.length || 4} checks) · SHA-256 chain valid (${chain_integrity.total_checked} records)`
                    )
                  : translateBlockReason(dossier.block_reason, lang)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={verifying}
                onClick={() => void loadAudit(true)}
                className="px-2.5 py-1 text-[11.5px] font-semibold bg-white hover:bg-[#FAFBF5] text-[#2A581B] border border-[#B8D496] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
                {t('Kiểm tra lại chuỗi', 'Re-verify chain')}
              </button>
              <div className="font-mono text-[11px] break-all">
                Head: {chain_integrity.head_hash?.slice(0, 20)}…
              </div>
            </div>
          </div>

          {gates.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11.5px]">
              {gates.map((g) => {
                const tg = translateGate(g, lang);
                return (
                  <div
                    key={g.id}
                    className="bg-white/90 border border-[#CFDABC] rounded-[4px] p-2.5 text-[#1D251A]"
                  >
                    <div className="flex items-center gap-1 font-bold">
                      {g.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2A581B] shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#C8372D] shrink-0" />
                      )}
                      <span className={g.passed ? 'text-[#2A581B]' : 'text-[#A8271E]'}>
                        {tg.label}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[#556250]">{tg.detail}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">
              {t('Cơ sở phát điện', 'Generation site')}
            </div>
            <div className="text-[16px] font-bold text-[#1D251A] mt-1">
              {translateSiteName(dossier.site.ten_nha_may, lang)}
            </div>
            <div className="text-[11.5px] text-[#556250]">
              {formatNum(dossier.site.cong_suat_kwp, 0, lang)} kWp ·{' '}
              {t('Công tơ', 'Meter')} {dossier.site.so_hieu_cong_to}
            </div>
          </div>
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">
              {t('Tự dùng tại chỗ (ngoài Scope 2)', 'On-site self-use (excl. Scope 2)')}
            </div>
            <div className="text-[22px] font-bold text-[#2A581B] tabular-nums mt-1">
              {isBlocked ? (
                <span className="text-[#A8271E]">—</span>
              ) : (
                `${formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1, lang)} kWh`
              )}
            </div>
            {isBlocked && (
              <div className="text-[11px] text-[#A8271E] mt-0.5">
                {t('Đang khóa (chưa đủ điều kiện)', 'Locked (checks failed)')}
              </div>
            )}
          </div>
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">
              {t('Scope 2 · Theo vị trí (mua lưới)', 'Scope 2 · Location-based (grid)')}
            </div>
            <div className="text-[22px] font-bold text-[#1D251A] tabular-nums mt-1">
              {isBlocked ? (
                <span className="text-[#A8271E]">—</span>
              ) : (
                `${formatNum(dossier.scope2.location_based_tco2, 3, lang)} tCO₂`
              )}
            </div>
            {isBlocked && (
              <div className="text-[11px] text-[#A8271E] mt-0.5">
                {t('Ẩn khi hồ sơ khóa', 'Hidden while locked')}
              </div>
            )}
          </div>
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">
              {t('Scope 2 · Theo thị trường (mua lưới)', 'Scope 2 · Market-based (grid)')}
            </div>
            <div className="text-[22px] font-bold text-[#2A581B] tabular-nums mt-1">
              {isBlocked ? (
                <span className="text-[#A8271E]">—</span>
              ) : (
                `${formatNum(dossier.scope2.official_market_based_tco2 ?? dossier.scope2.location_based_tco2, 3, lang)} tCO₂`
              )}
            </div>
            {isBlocked && (
              <div className="text-[11px] text-[#A8271E] mt-0.5">
                {t('Ẩn khi hồ sơ khóa', 'Hidden while locked')}
              </div>
            )}
          </div>
        </div>

        <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-[#CFDABC] text-[14px] font-bold text-[#1D251A]">
            {t(
              'Sản lượng theo giờ (chỉ đọc · kèm lý do giải trình & bằng chứng)',
              'Hourly output evidence (read-only · includes explanations & evidence)'
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border-collapse">
              <thead>
                <tr className="bg-[#2A581B] text-white text-[11px] uppercase">
                  <th className="py-2 px-3 text-left">{t('Ngày', 'Date')}</th>
                  <th className="py-2 px-3 text-left">{t('Khung giờ', 'Hour')}</th>
                  <th className="py-2 px-3 text-right">{t('Tổng phát (kWh)', 'Gen (kWh)')}</th>
                  <th className="py-2 px-3 text-right">{t('Bán lưới EVN', 'EVN Export')}</th>
                  <th className="py-2 px-3 text-right">{t('IoT kiểm tra', 'IoT Check')}</th>
                  <th className="py-2 px-3 text-right">{t('Tự dùng (kWh)', 'Self-use (kWh)')}</th>
                  <th className="py-2 px-3 text-left">{t('Trạng thái & giải trình', 'Status & explanation')}</th>
                  <th className="py-2 px-3 text-left">{t('Hồ sơ', 'Dossier')}</th>
                  <th className="py-2 px-3 text-left">SHA-256</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5ECD9]">
                {dossier.hourly_records.map((r) => {
                  const st = recordStatusDisplay(r, lang);
                  const included = r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh';
                  return (
                    <tr key={r.id} className={included ? '' : 'bg-[#FEFBF2]'}>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">
                        {formatDateVn(r.bat_dau)}
                      </td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">
                        {formatHourRange(r.bat_dau, r.ket_thuc)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNum(r.tong_phat_kwh, 1, lang)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNum(r.ban_luoi_kwh, 1, lang)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNum(r.giam_sat_ban_luoi_kwh, 1, lang)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-[#2A581B]">
                        {formatNum(r.tu_dung_kwh, 1, lang)}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-block text-[10.5px] font-semibold px-2 py-0.5 rounded-[3px] border whitespace-nowrap ${st.badgeClass}`}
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
                      <td className="py-2 px-3 whitespace-nowrap text-[11px] font-semibold">
                        {included ? (
                          <span className="text-[#2A581B]">{t('Tính vào', 'Included')}</span>
                        ) : (
                          <span className="text-[#A8271E]">{t('Loại trừ', 'Excluded')}</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10.5px] text-[#556250]">
                            {r.record_hash.slice(0, 14)}…
                          </span>
                          <button
                            type="button"
                            title={t('Báo vấn đề với mục này', 'Flag this record')}
                            onClick={() =>
                              openReport({
                                category: 'so_lieu',
                                severity: 'trung_binh',
                                ref_type: 'hourly_record',
                                ref_label: `#${r.chain_index} · ${formatDateVn(r.bat_dau)} ${formatHourRange(r.bat_dau, r.ket_thuc)}`,
                                ref_hash: r.record_hash,
                              })
                            }
                            className="p-1 text-[#945804] hover:bg-[#FEF6E4] rounded cursor-pointer"
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <IssueReportModal
        open={reportOpen}
        prefill={reportPrefill}
        auditToken={token}
        onClose={() => setReportOpen(false)}
        onSubmitted={(rep) =>
          setNotice(
            t(
              `Đã gửi câu hỏi kiểm toán #${rep.id} tới Quản trị và ghi vào nhật ký truy cập.`,
              `Audit finding #${rep.id} sent to Admin and logged in access audit trail.`
            )
          )
        }
      />
    </div>
  );
}
