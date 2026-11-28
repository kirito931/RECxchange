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
  const [dossier, setDossier] = useState<DossierReport | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('');

  // Tách trạng thái nhập nháp & trạng thái đã áp dụng để bấm Tab/nhập số không gây reload hay nhảy trang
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

  // Hỗ trợ đóng Modal Xem trước PDF bằng phím Escape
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
        'Đã áp dụng mức I-REC ở chế độ GIẢ ĐỊNH TÍNH THỬ (thiếu mã chứng chỉ hoặc chứng từ hủy I-REC).',
        'err'
      );
    } else {
      onNotify(`Đã cập nhật khấu trừ I-REC đã hủy: ${formatNum(num, 3)} MWh.`);
    }
  }

  async function handleExportPdf() {
    if (!dossier || dossier.export_blocked) {
      onNotify(
        dossier?.block_reason || 'Đang khóa xuất PDF vì chưa đạt đủ 4 điều kiện kiểm tra hồ sơ.',
        'err'
      );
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
      openPrintableDossierPdf(fresh);
      onRefresh();
      onNotify(`Đã mở bản in PDF Hồ sơ kỳ ${fresh.selected_period_label} (đã ghi nhật ký xuất file).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể xuất PDF', 'err');
    }
  }

  async function handleExportCsv() {
    if (!dossier || dossier.export_blocked) {
      onNotify(
        dossier?.block_reason || 'Đang khóa tải CSV vì chưa đạt đủ 4 điều kiện kiểm tra hồ sơ.',
        'err'
      );
      return;
    }
    try {
      await api.downloadCsv(dossier.selected_period);
      onRefresh();
      onNotify(`Đã tải tệp CSV hồ sơ kỳ ${dossier.selected_period_label} (kèm cột Tính vào hồ sơ).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải CSV', 'err');
    }
  }

  async function handleExportJson() {
    if (!dossier || dossier.export_blocked) {
      onNotify(
        dossier?.block_reason || 'Đang khóa xuất JSON vì chưa đạt đủ 4 điều kiện kiểm tra hồ sơ.',
        'err'
      );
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
      onNotify(`Đã tải gói hồ sơ JSON kỳ ${fresh.selected_period_label} kèm chuỗi mã băm SHA-256.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải JSON', 'err');
    }
  }

  async function handleCreateLink(e: React.FormEvent) {
    e.preventDefault();
    if (!linkLabel.trim()) {
      onNotify('Vui lòng nhập tên gợi nhớ cho đường dẫn chỉ đọc.', 'err');
      return;
    }
    setBusy(true);
    try {
      await api.createAuditLink(linkLabel.trim(), 30);
      onRefresh();
      onNotify('Đã tạo và lưu đường dẫn chỉ đọc (Read-only) mới.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không đủ quyền tạo đường dẫn', 'err');
    } finally {
      setBusy(false);
    }
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}/audit/${token}`;
    void navigator.clipboard.writeText(url);
    onNotify(`Đã sao chép đường dẫn chỉ đọc: ${url}`);
  }

  if (!dossier) {
    return (
      <div className="bg-white border border-[#CFDABC] rounded-[4px] p-8 text-center text-[13px] text-[#556250]">
        Đang tổng hợp bộ hồ sơ I-REC &amp; Báo cáo Scope 2...
      </div>
    );
  }

  const isBlocked = dossier.export_blocked;
  const isChainBroken = !dossier.integrity.chain_valid;
  const gates = dossier.readiness_gates || dashboard.readiness_gates || [];
  const passedCount = gates.filter((g) => g.passed).length;
  const auditUrlPreview = dossier.integrity.audit_link_token
    ? `${window.location.origin}/audit/${dossier.integrity.audit_link_token}`
    : 'Chưa tạo đường dẫn kiểm toán';
  const formatYm = (ym: string) => {
    const m = ym.match(/^(\d{4})-(\d{2})$/);
    return m ? `${m[2]}/${m[1]}` : ym;
  };

  return (
    <div className="space-y-5">
      {isBlocked && (
        <div className="bg-[#FDF0EF] border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-4 flex items-start gap-3 text-[#A8271E]">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-[13px] space-y-1">
            <div className="font-bold">
              HỒ SƠ BỊ KHÓA ({passedCount}/{gates.length || 4} ĐIỀU KIỆN ĐẠT) — KHÔNG THỂ XUẤT PDF /
              CSV / JSON
            </div>
            <p className="text-[12.5px]">
              {dossier.block_reason ||
                'Chưa đạt đủ 4 điều kiện cổng kiểm tra hồ sơ. Vui lòng xử lý các mục báo đỏ bên dưới.'}
            </p>
          </div>
        </div>
      )}

      {/* CỔNG KIỂM TRA 4 ĐIỀU KIỆN BẮT BUỘC */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECD9] pb-2.5">
          <div className="flex items-center gap-2">
            {isBlocked ? (
              <ShieldAlert className="w-4 h-4 text-[#C8372D]" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#2A581B]" />
            )}
            <h3 className="text-[14.5px] font-bold text-[#1D251A]">
              Cổng kiểm tra 4 điều kiện xuất hồ sơ — Kỳ {dossier.selected_period_label}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dossier.available_periods.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-[12px] text-[#556250]">
                <Calendar className="w-3.5 h-3.5 text-[#2A581B]" />
                <span>Kỳ báo cáo:</span>
                <select
                  value={dossier.selected_period}
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="px-2 py-1 bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] text-[12px] font-semibold text-[#1D251A]"
                >
                  {dossier.available_periods.map((ym) => (
                    <option key={ym} value={ym}>
                      Kỳ {formatYm(ym)}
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
                ? `Đang khóa xuất (${passedCount}/${gates.length} đạt)`
                : `Sẵn sàng xuất (${passedCount}/${gates.length} đạt)`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {gates.map((g) => (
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
                <span className={g.passed ? 'text-[#2A581B]' : 'text-[#A8271E]'}>{g.label}</span>
              </div>
              <p className="mt-1 text-[11.5px] text-[#4A5745] leading-relaxed">{g.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Khung công bố minh bạch + Thanh xuất file */}
      <section className="bg-white border border-[#CFDABC] border-l-[4px] border-l-[#2A581B] rounded-[4px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <h2 className="text-[16px] font-bold text-[#1D251A]">
              Bộ Hồ sơ Bằng chứng Điện sạch (Không phải chứng chỉ I-REC)
            </h2>
            <div className="text-[12.5px] text-[#354430]">
              <strong>Mức dữ liệu:</strong> {dossier.metadata_disclosure.muc_du_lieu}
              <span className="mx-2 text-[#B9C8A5]">|</span>
              <strong>Mức xác minh:</strong> {dossier.metadata_disclosure.muc_xac_minh}
            </div>
            <p className="text-[12px] text-[#556250]">
              {dossier.metadata_disclosure.nguyen_tac_chong_tinh_hai_lan}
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
              {isBlocked ? 'Xem bản nháp (KHÔNG HỢP LỆ)' : 'Xem bản in PDF'}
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
              Xuất PDF
            </button>

            {isBlocked ? (
              <span className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#F3ECEB] text-[#A8271E] border border-[#E4A19C] rounded-[4px] inline-flex items-center gap-1.5 cursor-not-allowed">
                <Lock className="w-4 h-4" /> CSV (Đã khóa)
              </span>
            ) : (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Tải CSV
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
              Tải JSON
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
              ? 'Cảnh báo tuyên bố bị đình chỉ'
              : 'Mẫu tuyên bố đề xuất cho nhãn hàng (cụ thể, có số liệu — tránh tuyên bố chung chung)'}
          </div>
          <p className="italic">"{dossier.metadata_disclosure.tuyen_bo_de_xuat}"</p>
        </div>
      </section>

      {/* PHẦN A: SCOPE 2 CHUẨN GHG PROTOCOL */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-4">
        <div className="border-b border-[#E5ECD9] pb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h3 className="text-[15px] font-bold text-[#1D251A]">
              Phần A · Báo cáo phát thải Scope 2 (Chỉ tính trên điện mua từ lưới — GHG Protocol)
            </h3>
            <p className="text-[12px] text-[#556250] mt-0.5">{dossier.scope2.chu_thich}</p>
          </div>

          <span className="font-mono text-[11.5px] font-semibold px-2.5 py-1.5 bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[3px] shrink-0">
            Hệ số lưới VN ({dossier.scope2.nam_tham_chieu_he_so}):{' '}
            {formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3)} tCO₂/MWh
          </span>
        </div>

        {/* Form nhập I-REC đã hủy có nút Áp dụng rõ ràng + mã chứng chỉ & bằng chứng */}
        {isAuditor ? (
          <div className="text-[12px] text-[#556250] bg-[#FAFBF5] border border-[#CFDABC] px-3 py-2 rounded-[4px] inline-flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#2A581B]" />
            I-REC đã hủy bù điện lưới:{' '}
            <strong>{formatNum(dossier.scope2.irec_da_huy_mwh, 3)} MWh</strong> (Chế độ Kiểm toán
            viên chỉ đọc)
          </div>
        ) : (
          <form
            onSubmit={handleApplyIrec}
            noValidate
            className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3.5 space-y-2.5 text-[12px]"
          >
            <div className="font-semibold text-[#1D251A]">
              Khấu trừ chứng chỉ I-REC đã hủy cho phần điện mua lưới (Market-based Scope 2)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-[11px] text-[#556250] mb-1">
                  Sản lượng I-REC đã hủy (MWh)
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
                  Mã chứng chỉ I-REC đã hủy (bắt buộc để tính chính thức)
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
                  Số chứng từ / tệp xác nhận hủy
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
                  Áp dụng
                </button>
              </div>
            </div>

            {dossier.scope2.irec_la_gia_dinh_tinh_thu && (
              <div className="bg-[#FEF6E4] border border-[#E5C17A] text-[#945804] px-3 py-2 rounded-[4px] flex items-start gap-2 text-[11.5px]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>GIẢ ĐỊNH TÍNH THỬ (chưa phải số chính thức):</strong> Bạn chưa cung cấp đủ
                  Mã chứng chỉ I-REC và Chứng từ hủy I-REC. Số Market-based bên dưới chỉ dùng để ước
                  tính tham khảo, không dùng thay cho số chính thức khi kiểm toán.
                </span>
              </div>
            )}

            {dossier.scope2.irec_bi_gioi_han_theo_dien_luoi && (
              <div className="bg-[#FEF6E4] border border-[#E5C17A] text-[#945804] px-3 py-2 rounded-[4px] text-[11.5px]">
                <strong>Lưu ý giới hạn theo điện mua lưới:</strong> Bạn đã nhập{' '}
                <strong>{formatNum(dossier.scope2.irec_da_huy_yeu_cau_mwh, 3)} MWh</strong>, vượt
                tổng điện mua lưới của kỳ là{' '}
                <strong>{formatNum(dossier.scope2.dien_mua_luoi_mwh, 3)} MWh</strong>. Hệ thống tự
                động giới hạn mức khấu trừ tối đa bằng{' '}
                <strong>{formatNum(dossier.scope2.irec_da_huy_mwh, 3)} MWh</strong>.
              </div>
            )}
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#556250]">
              Điện mua từ lưới quốc gia (Kỳ {dossier.selected_period_label})
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#1D251A] tabular-nums">
              {isChainBroken ? (
                <span className="text-[#A8271E]">—</span>
              ) : (
                <>
                  {formatNum(dossier.scope2.dien_mua_luoi_kwh, 1)}{' '}
                  <span className="text-[13px] font-medium text-[#556250]">kWh</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250] tabular-nums">
              {isChainBroken ? (
                'Đang khóa số liệu vì chuỗi mã băm phát hiện can thiệp.'
              ) : (
                <>
                  Tương đương <strong>{formatNum(dossier.scope2.dien_mua_luoi_mwh, 3)} MWh</strong>{' '}
                  từ công tơ EVN.
                </>
              )}
            </p>
          </div>

          <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#556250]">
              Scope 2 · Theo vị trí (Location-based)
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#1D251A] tabular-nums">
              {isChainBroken ? (
                <span className="text-[#A8271E]">—</span>
              ) : (
                <>
                  {formatNum(dossier.scope2.location_based_tco2, 3)}{' '}
                  <span className="text-[13px] font-medium text-[#556250]">tấn CO₂</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250] tabular-nums">
              {isChainBroken
                ? 'Không hiển thị số phát thải khi dữ liệu chưa toàn vẹn.'
                : `= ${formatNum(dossier.scope2.dien_mua_luoi_mwh, 3)} MWh × ${formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3)} tCO₂/MWh.`}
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
                Scope 2 · Theo thị trường (Market-based)
              </div>
              {dossier.scope2.irec_la_gia_dinh_tinh_thu && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 bg-[#E59A1A] text-[#1D251A] rounded-[2px] whitespace-nowrap">
                  GIẢ ĐỊNH TÍNH THỬ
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
                  {formatNum(dossier.scope2.market_based_tco2, 3)}{' '}
                  <span className="text-[13px] font-medium">tấn CO₂</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#32452A] tabular-nums">
              {isChainBroken ? (
                'Đang khóa số liệu vì chuỗi mã băm bị lỗi.'
              ) : (
                <>
                  Đã khấu trừ <strong>{formatNum(dossier.scope2.irec_da_huy_mwh, 3)} MWh</strong>{' '}
                  I-REC
                  {dossier.scope2.irec_ma_chung_chi
                    ? ` (${dossier.scope2.irec_ma_chung_chi})`
                    : dossier.scope2.irec_da_huy_mwh > 0
                      ? ' (chỉ tính thử, không đưa vào PDF/tuyên bố chính thức)'
                      : ' trên phần mua lưới.'}
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* PHẦN B: TÁCH RIÊNG ĐIỆN MẶT TRỜI TỰ PHÁT TỰ DÙNG */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3.5">
        <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center gap-2">
          <Sun className="w-4 h-4 text-[#E59A1A]" />
          <h3 className="text-[15px] font-bold text-[#1D251A]">
            Phần B · Điện mặt trời tự phát tự dùng tại chỗ (Trình bày riêng ngoài Scope 2)
          </h3>
        </div>

        {dossier.on_site_renewable.canh_bao_ty_le_nhap_tay && (
          <div className="bg-[#FEF6E4] border border-[#E5C17A] border-l-[4px] border-l-[#E59A1A] rounded-[4px] px-3.5 py-2.5 flex items-start gap-2 text-[12px] text-[#8A5004]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C8820E]" />
            <span>
              <strong>Lưu ý kiểm toán — Tỷ lệ số liệu nhập tay cao:</strong> Phần nhập tay thay thế
              không có chữ ký thiết bị chiếm{' '}
              <strong>{formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1)}%</strong>{' '}
              ({formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1)} kWh /{' '}
              {dossier.on_site_renewable.so_gio_nhap_tay} giờ), vượt ngưỡng khuyến nghị 10%. Đề nghị
              kiểm toán viên đối chiếu kỹ biên bản công tơ gốc cho các giờ này.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-[#B8D496] bg-[#EEF4E4] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#2A581B]">
              Điện mặt trời tự dùng hợp lệ
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#2A581B] tabular-nums">
              {formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1)}{' '}
              <span className="text-[13px] font-medium">kWh</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#32452A] tabular-nums">
              Tương đương{' '}
              <strong>{formatNum(dossier.on_site_renewable.tu_dung_hop_le_mwh, 3)} MWh</strong> ·
              Chiếm <strong>{formatNum(dossier.summary.ty_le_dien_sach_tu_dung_pct, 1)}%</strong>{' '}
              tổng điện tiêu thụ nhà máy.
            </p>
            {dossier.on_site_renewable.so_gio_nhap_tay > 0 && (
              <div className="mt-2 pt-2 border-t border-[#B8D496] text-[11px] text-[#8A5004] space-y-0.5 tabular-nums">
                <div>
                  • Nguồn tự động/ký số:{' '}
                  <strong>{formatNum(dossier.on_site_renewable.tu_dung_tu_thiet_bi_kwh, 1)} kWh</strong>
                </div>
                <div>
                  • Nhập tay thay thế (không chữ ký TB):{' '}
                  <strong>{formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1)} kWh</strong>{' '}
                  ({dossier.on_site_renewable.so_gio_nhap_tay} giờ ·{' '}
                  {formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1)}%)
                </div>
              </div>
            )}
          </div>

          <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#556250]">
              Phát thải từ điện tự phát tại chỗ
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#2A581B] tabular-nums">
              0 <span className="text-[13px] font-medium text-[#556250]">tấn CO₂</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#556250]">
              Không tính vào Scope 2 (điện mua lưới) và đã tách bỏ hoàn toàn phần bán lên lưới.
            </p>
          </div>

          <div className="border border-[#E8C87E] bg-[#FEF6E4] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#945804]">
              Tham chiếu: Phát thải lưới tránh được
            </div>
            <div className="mt-1.5 text-[24px] font-bold text-[#945804] tabular-nums">
              {formatNum(dossier.on_site_renewable.tham_chieu_phat_thai_luoi_tranh_duoc_tco2, 3)}{' '}
              <span className="text-[13px] font-medium">tấn CO₂</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#5C3B09]">{dossier.on_site_renewable.ghi_chu}</p>
          </div>
        </div>
      </section>

      {/* Danh mục 6 giấy tờ Hồ sơ I-REC */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#CFDABC]">
          <h3 className="text-[15px] font-bold text-[#1D251A]">
            Danh mục 6 giấy tờ Hồ sơ I-REC chuẩn hóa (RECxchange điền sẵn)
          </h3>
          <p className="text-[12px] text-[#556250]">
            RECxchange chuẩn bị sẵn bộ hồ sơ để nộp qua đơn vị đăng ký I-REC — không tự cấp hay xác
            nhận chứng chỉ.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] border-collapse">
            <thead>
              <tr className="bg-[#2A581B] text-white text-[11px] uppercase">
                <th className="py-2.5 px-3 text-center w-12">TT</th>
                <th className="py-2.5 px-3 text-left">Giấy tờ theo yêu cầu I-REC</th>
                <th className="py-2.5 px-3 text-left">Chu kỳ</th>
                <th className="py-2.5 px-3 text-left">Phần việc RECxchange chuẩn bị sẵn</th>
                <th className="py-2.5 px-3 text-left">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECD9]">
              {dossier.irec_checklist.map((item) => (
                <tr key={item.stt} className="hover:bg-[#FAFBF5]">
                  <td className="py-2.5 px-3 text-center font-mono font-bold text-[#2A581B]">
                    {item.stt}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-[#1D251A]">{item.giay_to}</td>
                  <td className="py-2.5 px-3 text-[#556250] whitespace-nowrap">{item.chu_ky}</td>
                  <td className="py-2.5 px-3 text-[#354430]">{item.chi_tiet}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {item.trang_thai === 'san_sang' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-[#EEF4E4] text-[#2A581B] border border-[#B8D496] rounded-[3px]">
                        <CheckCircle2 className="w-3 h-3" /> Sẵn sàng
                      </span>
                    )}
                    {item.trang_thai === 'cho_ben_thu_ba' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-[#FEF6E4] text-[#945804] border border-[#E5C17A] rounded-[3px]">
                        Chờ bên thứ ba
                      </span>
                    )}
                    {item.trang_thai === 'can_kiem_tra' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-[#FDF0EF] text-[#A8271E] border border-[#E4A19C] rounded-[3px]">
                        Cần kiểm tra (đang khóa)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Đường dẫn chỉ đọc & Nhật ký truy cập */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-3.5">
          <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center gap-2">
            <LinkIcon className="w-4 h-4 text-[#2A581B]" />
            <h3 className="text-[14.5px] font-bold text-[#1D251A]">
              Đường dẫn chỉ đọc (Read-only) cho Kiểm toán viên &amp; Nhãn hàng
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
                Tạo đường dẫn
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
                    <Copy className="w-3 h-3" /> Sao chép
                  </button>
                  <a
                    href={`/audit/${link.token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 text-[11.5px] font-semibold bg-[#E59A1A] text-[#1D251A] rounded-[4px] inline-flex items-center gap-1"
                  >
                    Mở trang <ExternalLink className="w-3 h-3" />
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
              Nhật ký truy cập &amp; xuất hồ sơ
            </h3>
            <span className="text-[11px] text-[#556250] font-mono">Giờ VN (UTC+7)</span>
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

      {/* MODAL XEM TRỰC TIẾP NỘI DUNG BẢN IN PDF (Cho xem cả khi bị khóa với dấu đóng KHÔNG HỢP LỆ; đóng bằng Escape hoặc click nền ngoài) */}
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
                  ? `BẢN XEM TRƯỚC KHÔNG HỢP LỆ — Hồ sơ ${dossier.site.ma_he}`
                  : `Xem trước Bản in PDF — Hồ sơ ${dossier.site.ma_he}`}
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
                  {isBlocked ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <Printer className="w-3.5 h-3.5 shrink-0" />}
                  {isBlocked ? 'Đã khóa in' : 'In / Lưu PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label="Đóng bản xem trước (Esc)"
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
                    ✕ KHÔNG HỢP LỆ — HỒ SƠ CHƯA ĐẠT ĐỦ 4 ĐIỀU KIỆN ({passedCount}/{gates.length})
                  </div>
                  <div className="text-[12px]">{dossier.block_reason}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11.5px]">
                    {gates.map((g) => (
                      <div
                        key={g.id}
                        className={`px-2.5 py-1.5 rounded-[3px] border ${
                          g.passed
                            ? 'bg-[#EEF4E4] border-[#B8D496] text-[#2A581B]'
                            : 'bg-white border-[#E4A19C] text-[#A8271E] font-semibold'
                        }`}
                      >
                        {g.passed ? '✓ Đạt: ' : '✕ Trượt: '}
                        {g.label} — {g.detail}
                      </div>
                    ))}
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
                      HỒ SƠ BẰNG CHỨNG ĐIỆN SẠCH TỰ DÙNG (KHÔNG PHẢI CHỨNG CHỈ I-REC)
                    </div>
                  </div>
                </div>
                <div className="text-left sm:text-right text-[11.5px] shrink-0">
                  <div className="font-bold">
                    {dossier.site.ten_nha_may} · {formatNum(dossier.site.cong_suat_kwp, 0)} kWp
                  </div>
                  <div className="text-[#556250]">Công tơ EVN: {dossier.site.so_hieu_cong_to}</div>
                  <div className="text-[#556250] font-mono text-[10.5px]">
                    Xuất lúc: {formatDateTimeVn(dossier.generated_at)} UTC+7
                  </div>
                </div>
              </div>

              <div className="bg-[#EEF4E4] border-l-4 border-[#2A581B] p-3 text-[12px] space-y-0.5">
                <div>
                  <strong>Mức dữ liệu:</strong> {dossier.metadata_disclosure.muc_du_lieu}
                </div>
                <div>
                  <strong>Mức xác minh:</strong> {dossier.metadata_disclosure.muc_xac_minh}
                </div>
                <div>
                  <strong>Định vị:</strong> Hồ sơ bằng chứng sản lượng điện sạch — không phải chứng
                  chỉ.
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">Tự dùng hợp lệ</div>
                  <div className="font-bold text-[15px] text-[#2A581B] tabular-nums">
                    {formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1)} kWh
                  </div>
                  <div className="text-[10px] text-[#556250]">
                    ({dossier.summary.so_gio_hop_le}/{dossier.summary.tong_so_gio} giờ đạt)
                  </div>
                </div>
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">Mua lưới (Scope 2)</div>
                  <div className="font-bold text-[15px] text-[#1D251A] tabular-nums">
                    {formatNum(dossier.scope2.dien_mua_luoi_kwh, 1)} kWh
                  </div>
                </div>
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">Scope 2 Vị trí</div>
                  <div className="font-bold text-[15px] text-[#1D251A] tabular-nums">
                    {formatNum(dossier.scope2.location_based_tco2, 3)} tCO₂
                  </div>
                </div>
                <div className="border border-[#CFDABC] p-2.5 bg-[#FAFBF5]">
                  <div className="text-[10.5px] uppercase text-[#556250]">
                    Scope 2 Thị trường (Chính thức)
                  </div>
                  <div className="font-bold text-[15px] text-[#2A581B] tabular-nums">
                    {formatNum(
                      dossier.scope2.official_market_based_tco2 ??
                        dossier.scope2.location_based_tco2,
                      3
                    )}{' '}
                    tCO₂
                  </div>
                  {dossier.scope2.irec_la_gia_dinh_tinh_thu && (
                    <div className="text-[9.5px] text-[#945804] font-semibold">
                      Không tính giả định I-REC chưa có chứng từ
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full min-w-[680px] text-[11.5px] border-collapse">
                  <thead>
                    <tr className="bg-[#2A581B] text-white whitespace-nowrap">
                      <th className="p-2 text-left">Ngày</th>
                      <th className="p-2 text-left">Giờ</th>
                      <th className="p-2 text-right">Tổng phát</th>
                      <th className="p-2 text-right">Bán lưới</th>
                      <th className="p-2 text-right">Tự dùng</th>
                      <th className="p-2 text-right">Mua lưới</th>
                      <th className="p-2 text-left">Trạng thái</th>
                      <th className="p-2 text-left">Hồ sơ</th>
                      <th className="p-2 text-left">SHA-256</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5ECD9]">
                    {dossier.hourly_records.map((r) => {
                      const st = recordStatusDisplay(r);
                      const included =
                        r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh';
                      return (
                        <tr key={r.id} className={included ? '' : 'bg-[#FEFBF2]'}>
                          <td className="p-1.5 font-mono whitespace-nowrap">{formatDateVn(r.bat_dau)}</td>
                          <td className="p-1.5 font-mono whitespace-nowrap">
                            {formatHourRange(r.bat_dau, r.ket_thuc)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums">
                            {formatNum(r.tong_phat_kwh, 1)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums">
                            {formatNum(r.ban_luoi_kwh, 1)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums font-bold text-[#2A581B]">
                            {formatNum(r.tu_dung_kwh, 1)}
                          </td>
                          <td className="p-1.5 text-right tabular-nums">
                            {formatNum(r.mua_luoi_kwh, 1)}
                          </td>
                          <td className="p-1.5 whitespace-nowrap">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] border ${st.badgeClass}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="p-1.5 whitespace-nowrap font-semibold text-[10.5px]">
                            {included ? (
                              <span className="text-[#2A581B]">Tính vào</span>
                            ) : (
                              <span className="text-[#A8271E]">Loại trừ</span>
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

              {/* Thông tin kiểm toán bắt buộc trong bản in PDF */}
              <div className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-3.5 text-[11px] space-y-1">
                <div className="font-bold text-[#1D251A]">
                  Xác nhận toàn vẹn &amp; Đường dẫn kiểm toán độc lập
                </div>
                <div>
                  <strong>Kết quả kiểm tra:</strong> Chuỗi SHA-256{' '}
                  {dossier.integrity.chain_valid ? 'ĐẠT TOÀN VẸN' : 'LỖI'} (
                  {dossier.integrity.total_chain_records} bản ghi) · Cổng kiểm tra: {passedCount}/
                  {gates.length} điều kiện đạt.
                </div>
                <div className="font-mono break-all">
                  <strong>Mã băm đầu chuỗi (Head Hash 64 ký tự):</strong>{' '}
                  {dossier.integrity.head_hash || 'N/A'}
                </div>
                <div className="font-mono break-all">
                  <strong>Đường dẫn kiểm toán chỉ đọc:</strong> {auditUrlPreview}
                </div>
                <div className="text-[#556250]">
                  Mẹo: Nhấn phím <kbd className="px-1 py-0.5 bg-white border rounded">Esc</kbd> hoặc
                  bấm ra ngoài để đóng bản xem trước.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
