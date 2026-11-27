import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Link as LinkIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatNum, formatTimeShort } from '../lib/format';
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
  const [linkLabel, setLinkLabel] = useState('Đường dẫn kiểm toán chỉ đọc — Nhãn hàng / Kiểm toán viên');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.getDossier(role).then(setDossier).catch(() => {});
  }, [role, dashboard.all_chain_records.length, dashboard.monthly_bill.ngay_cap_nhat]);

  async function handleExportPdf() {
    const fresh = await api.getDossier(role, true, 'pdf');
    setDossier(fresh);
    openPrintableDossierPdf(fresh);
    onRefresh();
    onNotify('Đã mở bản in PDF Hồ sơ điện sạch (đã ghi nhật ký xuất file).');
  }

  async function handleExportJson() {
    const fresh = await api.getDossier(role, true, 'json');
    downloadJson(fresh, `RECxchange_${fresh.site.ma_he}_dossier.json`);
    onRefresh();
    onNotify('Đã tải gói hồ sơ JSON kèm chuỗi mã băm SHA-256.');
  }

  async function handleCreateLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createAuditLink(role, linkLabel, 30);
      onRefresh();
      onNotify('Đã tạo đường dẫn chỉ đọc (Read-only) mới cho kiểm toán viên.');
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
        Đang tổng hợp bộ hồ sơ I-REC & Báo cáo Scope 2...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Khung công bố minh bạch bắt buộc (Mức dữ liệu & Mức xác minh) + Thanh xuất file */}
      <section className="bg-white border border-[#CFDABC] border-l-[4px] border-l-[#2A581B] rounded-[4px] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <h2 className="text-[16px] font-bold text-[#1D251A]">
              Bộ Hồ sơ Điện sạch Tự dùng (Sẵn sàng cho I-REC & Báo cáo Scope 2)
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
              onClick={handleExportPdf}
              className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Xuất PDF hồ sơ
            </button>
            <a
              href={api.exportCsvUrl}
              className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Tải CSV theo giờ
            </a>
            <button
              onClick={handleExportJson}
              className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border border-[#B8D496] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileJson className="w-4 h-4" />
              Tải JSON kiểm toán
            </button>
          </div>
        </div>

        {/* Mẫu tuyên bố phù hợp (Slide B1b — tuân thủ Chỉ thị EU 2024/825) */}
        <div className="bg-[#FEF6E4] border border-[#E8C87E] rounded-[4px] p-3.5 text-[12.5px]">
          <div className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#945804] mb-1">
            Mẫu tuyên bố đề xuất cho nhãn hàng (cụ thể, có số liệu — tránh tuyên bố chung chung)
          </div>
          <p className="text-[#1D251A] italic">"{dossier.metadata_disclosure.tuyen_bo_de_xuat}"</p>
        </div>
      </section>

      {/* Báo cáo phát thải Scope 2 theo cả 2 cách tính (Hệ số lưới 0,681 tCO2/MWh) */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-5 space-y-4">
        <div className="border-b border-[#E5ECD9] pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#1D251A]">
              Báo cáo phát thải Scope 2 (GHG Protocol — Trình bày song song 2 phương pháp)
            </h3>
            <p className="text-[12px] text-[#556250]">{dossier.scope2.chu_thich}</p>
          </div>
          <span className="font-mono text-[12px] font-semibold px-2.5 py-1 bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[3px]">
            Hệ số lưới VN ({dossier.scope2.nam_tham_chieu_he_so}):{' '}
            {dossier.scope2.he_so_phat_thai_luoi_tco2_mwh} tCO₂/MWh
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#556250]">
              Theo vị trí (Location-based)
            </div>
            <div className="mt-1.5 text-[26px] font-bold text-[#1D251A] tabular-nums">
              {formatNum(dossier.scope2.location_based_tco2, 3)}{' '}
              <span className="text-[14px] font-medium text-[#556250]">tấn CO₂</span>
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#556250]">
              Tính trên toàn bộ {formatNum(dossier.summary.tong_tieu_thu_nha_may_kwh, 1)} kWh điện tiêu thụ nhà máy.
            </p>
          </div>

          <div className="border border-[#B8D496] bg-[#EEF4E4] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#2A581B]">
              Theo thị trường (Market-based)
            </div>
            <div className="mt-1.5 text-[26px] font-bold text-[#2A581B] tabular-nums">
              {formatNum(dossier.scope2.market_based_tco2, 3)}{' '}
              <span className="text-[14px] font-medium text-[#2A581B]">tấn CO₂</span>
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#32452A]">
              Phần tự dùng hợp lệ ({formatNum(dossier.summary.tu_dung_du_dieu_kien_kwh, 1)} kWh) tính phát thải = 0.
            </p>
          </div>

          <div className="border border-[#E8C87E] bg-[#FEF6E4] rounded-[4px] p-4">
            <div className="text-[11.5px] uppercase font-semibold text-[#945804]">
              Phát thải lưới tránh được
            </div>
            <div className="mt-1.5 text-[26px] font-bold text-[#945804] tabular-nums">
              −{formatNum(dossier.scope2.phat_thai_tranh_duoc_tco2, 3)}{' '}
              <span className="text-[14px] font-medium">tấn CO₂</span>
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#5C3B09]">
              Tỷ lệ điện mặt trời tự dùng: <strong>{formatNum(dossier.summary.ty_le_dien_sach_tu_dung_pct, 1)}%</strong> · Đã loại trừ {formatNum(dossier.summary.tu_dung_bi_loai_do_co_kwh, 1)} kWh ở giờ bị gắn cờ.
            </p>
          </div>
        </div>
      </section>

      {/* Danh mục 6 giấy tờ Hồ sơ I-REC (Slide B5) */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#CFDABC] flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-[#1D251A]">
              Danh mục 6 giấy tờ Hồ sơ I-REC chuẩn hóa (RECxchange điền sẵn)
            </h3>
            <p className="text-[12px] text-[#556250]">
              RECxchange chuẩn bị sẵn bộ hồ sơ để nộp qua đơn vị đăng ký I-REC — không tự cấp hay xác nhận chứng chỉ.
            </p>
          </div>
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
                        Cần kiểm tra chuỗi
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Đường dẫn chỉ đọc cho Kiểm toán viên & Nhãn hàng + Nhật ký truy cập */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-5 space-y-3.5">
          <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center gap-2">
            <LinkIcon className="w-4 h-4 text-[#2A581B]" />
            <h3 className="text-[14.5px] font-bold text-[#1D251A]">
              Đường dẫn chỉ đọc (Read-only) cho Kiểm toán viên & Nhãn hàng
            </h3>
          </div>

          {role !== 'kiem_toan_vien' && (
            <form onSubmit={handleCreateLink} className="flex gap-2">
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

        <section className="bg-white border border-[#CFDABC] rounded-[4px] p-5 space-y-3">
          <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center justify-between">
            <h3 className="text-[14.5px] font-bold text-[#1D251A] inline-flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#2A581B]" />
              Nhật ký truy cập & xuất hồ sơ
            </h3>
            <span className="text-[11px] text-[#556250] font-mono">Mọi thao tác đều được ghi vết</span>
          </div>
          <div className="space-y-2 max-h-[220px] overflow-y-auto text-[12px]">
            {dashboard.access_audit_logs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-2 border-b border-[#EEF4E4] pb-1.5"
              >
                <div>
                  <span className="font-semibold text-[#1D251A]">{log.actor_name}</span>{' '}
                  <span className="text-[#556250]">· {log.target}</span>
                </div>
                <span className="font-mono text-[10.5px] text-[#556250] shrink-0">
                  {formatTimeShort(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
