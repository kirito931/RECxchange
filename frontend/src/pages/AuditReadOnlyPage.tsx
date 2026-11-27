import {
  ArrowLeft,
  FileSpreadsheet,
  FileText,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDateVn, formatHourRange, formatNum, statusMeta } from '../lib/format';
import { openPrintableDossierPdf } from '../lib/pdfExport';
import type { AuditLink, ChainVerificationResult, DossierReport, HashAnchor } from '../types/recx';

interface AuditReadOnlyPageProps {
  token: string;
}

export function AuditReadOnlyPage({ token }: AuditReadOnlyPageProps) {
  const [data, setData] = useState<{
    audit_link: AuditLink;
    read_only: boolean;
    dossier: DossierReport;
    chain_integrity: ChainVerificationResult;
    hash_anchors: HashAnchor[];
    raw_rejected_count: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .getAuditView(token)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Lỗi tải đường dẫn kiểm toán'));
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#F9FAF4] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-6 space-y-3">
          <h1 className="text-[16px] font-bold text-[#A8271E]">Không thể mở đường dẫn kiểm toán</h1>
          <p className="text-[13px] text-[#556250]">{error}</p>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2A581B] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay về trang chủ RECxchange
          </a>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F9FAF4] flex items-center justify-center text-[13px] text-[#556250]">
        Đang tải cổng kiểm toán chỉ đọc &amp; xác minh chuỗi mã băm SHA-256...
      </div>
    );
  }

  const { dossier, chain_integrity, audit_link } = data;
  const isBlocked = dossier.export_blocked || !chain_integrity.valid;

  return (
    <div className="min-h-screen bg-[#F9FAF4] overflow-x-hidden">
      <div className="bg-[#265018] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#1B3C10]">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/greenfarm-logo.jpg"
            alt="GreenFarm"
            className="w-9 h-9 rounded-full bg-white border border-[#8BB861] shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[16px] sm:text-[17px] font-bold truncate">
              REC<span className="text-[#F2A922]">x</span>change · Cổng Kiểm toán Chỉ đọc
            </div>
            <div className="text-[11px] text-[#B8D49E] truncate">{audit_link.label}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-[#1B3A10] border border-[#4E803A] rounded-[3px]">
            <Lock className="w-3 h-3 text-[#F2A922]" /> CHỈ ĐỌC (READ-ONLY)
          </span>
          <button
            type="button"
            disabled={isBlocked}
            onClick={() => openPrintableDossierPdf(dossier)}
            className={`px-3 py-1.5 text-[12px] font-semibold rounded-[4px] inline-flex items-center gap-1.5 ${
              isBlocked
                ? 'bg-[#C8372D] text-white opacity-70 cursor-not-allowed'
                : 'bg-[#E59A1A] text-[#1D251A] cursor-pointer'
            }`}
          >
            {isBlocked ? <Lock className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
            Xuất PDF
          </button>
          {!isBlocked && (
            <a
              href={api.getExportCsvUrl(token)}
              className="px-3 py-1.5 text-[12px] font-semibold bg-white text-[#2A581B] rounded-[4px] inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Tải CSV
            </a>
          )}
        </div>
      </div>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {/* Khung công bố bắt buộc: Mức dữ liệu, Mức xác minh & Không phải chứng chỉ */}
        <div className="bg-white border border-[#CFDABC] border-l-[4px] border-l-[#2A581B] rounded-[4px] p-4 text-[12.5px] space-y-1">
          <div>
            <strong>Mức dữ liệu:</strong> {dossier.metadata_disclosure.muc_du_lieu}
          </div>
          <div>
            <strong>Mức xác minh:</strong> {dossier.metadata_disclosure.muc_xac_minh}
          </div>
          <div className="text-[#945804] font-semibold">
            Lưu ý định vị: Đây là bộ hồ sơ bằng chứng đo lường &amp; đối chiếu sản lượng — KHÔNG phải
            chứng chỉ I-REC. RECxchange không tự cấp hay xác nhận chứng chỉ.
          </div>
        </div>

        <div
          className={`border rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3 ${
            chain_integrity.valid
              ? 'bg-[#EEF4E4] border-[#B8D496] text-[#2A581B]'
              : 'bg-[#FDF0EF] border-[#E4A19C] text-[#A8271E]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {chain_integrity.valid ? (
              <ShieldCheck className="w-5 h-5 shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 shrink-0" />
            )}
            <div className="text-[13px] font-semibold">
              {chain_integrity.valid
                ? `Xác minh chuỗi mã băm SHA-256: ĐẠT CHUẨN (${chain_integrity.total_checked} bản ghi liên kết liên tục)`
                : `CẢNH BÁO: Chuỗi mã băm phát hiện can thiệp tại bản ghi #${chain_integrity.broken_indices.join(', #')} — Đã khóa xuất hồ sơ`}
            </div>
          </div>
          <div className="font-mono text-[11px] break-all">
            Head Hash: {chain_integrity.head_hash?.slice(0, 24)}…
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">Cơ sở phát điện</div>
            <div className="text-[16px] font-bold text-[#1D251A] mt-1">{dossier.site.ten_nha_may}</div>
            <div className="text-[11.5px] text-[#556250]">
              {formatNum(dossier.site.cong_suat_kwp, 0)} kWp · Công tơ {dossier.site.so_hieu_cong_to}
            </div>
          </div>
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">Tự dùng tại chỗ (ngoài Scope 2)</div>
            <div className="text-[22px] font-bold text-[#2A581B] tabular-nums mt-1">
              {formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1)} kWh
            </div>
          </div>
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">Scope 2 · Theo vị trí (mua lưới)</div>
            <div className="text-[22px] font-bold text-[#1D251A] tabular-nums mt-1">
              {formatNum(dossier.scope2.location_based_tco2, 3)} tCO₂
            </div>
          </div>
          <div className="bg-white border border-[#CFDABC] rounded-[4px] p-4">
            <div className="text-[11px] uppercase text-[#556250]">Scope 2 · Theo thị trường (mua lưới)</div>
            <div className="text-[22px] font-bold text-[#2A581B] tabular-nums mt-1">
              {formatNum(dossier.scope2.market_based_tco2, 3)} tCO₂
            </div>
          </div>
        </div>

        <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-[#CFDABC] text-[14px] font-bold text-[#1D251A]">
            Bằng chứng sản lượng theo giờ (Chỉ đọc · Không bao gồm phần bán lên lưới trong hồ sơ)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border-collapse">
              <thead>
                <tr className="bg-[#2A581B] text-white text-[11px] uppercase">
                  <th className="py-2 px-3 text-left">Ngày</th>
                  <th className="py-2 px-3 text-left">Khung giờ</th>
                  <th className="py-2 px-3 text-right">Tổng phát (kWh)</th>
                  <th className="py-2 px-3 text-right">Bán lưới EVN</th>
                  <th className="py-2 px-3 text-right">IoT kiểm tra</th>
                  <th className="py-2 px-3 text-right">Tự dùng (kWh)</th>
                  <th className="py-2 px-3 text-left">Trạng thái</th>
                  <th className="py-2 px-3 text-left">SHA-256</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5ECD9]">
                {dossier.hourly_records.map((r) => {
                  const st = statusMeta(r.trang_thai);
                  return (
                    <tr key={r.id}>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">
                        {formatDateVn(r.bat_dau)}
                      </td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">
                        {formatHourRange(r.bat_dau, r.ket_thuc)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNum(r.tong_phat_kwh, 1)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNum(r.ban_luoi_kwh, 1)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNum(r.giam_sat_ban_luoi_kwh, 1)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-[#2A581B]">
                        {formatNum(r.tu_dung_kwh, 1)}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-[3px] border whitespace-nowrap ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-[10.5px] text-[#556250]">
                        {r.record_hash.slice(0, 16)}…
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
