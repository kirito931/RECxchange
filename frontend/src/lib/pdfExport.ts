import type { DossierReport } from '../types/recx';
import {
  formatDateTimeVn,
  formatDateVn,
  formatHourRange,
  formatNum,
  recordStatusDisplay,
} from './format';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openPrintableDossierPdf(dossier: DossierReport) {
  if (dossier.export_blocked || !dossier.integrity.chain_valid) {
    alert(
      dossier.block_reason ||
        'KHÔNG THỂ XUẤT PDF: Hồ sơ chưa đạt đủ 4 điều kiện cổng kiểm tra. Vui lòng kiểm tra mục Nhật ký chống sửa hoặc Đối chiếu nguồn.'
    );
    return;
  }

  const win = window.open('', '_blank', 'width=1060,height=860');
  if (!win) {
    alert('Trình duyệt đang chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up hoặc dùng nút "Xem bản in PDF".');
    return;
  }

  const auditUrl = dossier.integrity.audit_link_token
    ? `${window.location.origin}/audit/${dossier.integrity.audit_link_token}`
    : 'Chưa tạo đường dẫn chỉ đọc';

  const generatedVn = formatDateTimeVn(dossier.generated_at);
  const officialRetiredMwh = dossier.scope2.irec_la_gia_dinh_tinh_thu
    ? 0
    : dossier.scope2.irec_da_huy_mwh;
  const officialMarketTco2 =
    dossier.scope2.official_market_based_tco2 ??
    (dossier.scope2.irec_la_gia_dinh_tinh_thu
      ? dossier.scope2.location_based_tco2
      : dossier.scope2.market_based_tco2);

  const gatesHtml = dossier.readiness_gates
    .map(
      (g) => `
      <tr>
        <td><strong>${g.passed ? '✓ ĐẠT' : '✕ CHƯA ĐẠT'}</strong></td>
        <td>${escapeHtml(g.label)}</td>
        <td>${escapeHtml(g.detail)}</td>
      </tr>`
    )
    .join('');

  const rowsHtml = dossier.hourly_records
    .map((r) => {
      const included = r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh';
      const st = recordStatusDisplay(r);
      return `
      <tr class="${included ? '' : 'excluded'}">
        <td>${escapeHtml(formatDateVn(r.bat_dau))}</td>
        <td>${escapeHtml(formatHourRange(r.bat_dau, r.ket_thuc))}</td>
        <td class="num">${escapeHtml(formatNum(r.tong_phat_kwh, 1))}</td>
        <td class="num">${escapeHtml(formatNum(r.ban_luoi_kwh, 1))}</td>
        <td class="num">${escapeHtml(formatNum(r.giam_sat_ban_luoi_kwh, 1))}</td>
        <td class="num bold">${escapeHtml(formatNum(r.tu_dung_kwh, 1))}</td>
        <td class="num">${escapeHtml(formatNum(r.mua_luoi_kwh, 1))}</td>
        <td>${escapeHtml(st.label)}</td>
        <td><strong>${included ? 'Đưa vào hồ sơ' : 'Loại trừ'}</strong></td>
        <td class="mono">${escapeHtml(r.record_hash.slice(0, 12))}…</td>
      </tr>`;
    })
    .join('');

  const checklistHtml = dossier.irec_checklist
    .map(
      (c) => `
      <tr>
        <td class="num">${escapeHtml(c.stt)}</td>
        <td><strong>${escapeHtml(c.giay_to)}</strong></td>
        <td>${escapeHtml(c.chu_ky)}</td>
        <td>${escapeHtml(c.chi_tiet)}</td>
      </tr>`
    )
    .join('');

  const irecOfficialNote =
    officialRetiredMwh > 0
      ? `Đã khấu trừ ${formatNum(officialRetiredMwh, 3)} MWh I-REC (Mã chứng chỉ: ${dossier.scope2.irec_ma_chung_chi} · Chứng từ: ${dossier.scope2.irec_chung_minh})`
      : dossier.scope2.irec_la_gia_dinh_tinh_thu
        ? 'Không đưa giả định I-REC chưa có chứng từ vào bản in chính thức (giữ bằng số Theo vị trí)'
        : 'Chưa áp dụng chứng chỉ I-REC đã hủy cho phần điện mua lưới';

  win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Hồ sơ Điện sạch RECxchange — ${escapeHtml(dossier.site.ma_he)}</title>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Lexend:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Lexend', sans-serif; color: #1D251A; margin: 26px; font-size: 11.5px; line-height: 1.5; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #2A581B; padding-bottom: 12px; margin-bottom: 14px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 50px; height: 50px; border-radius: 50%; border: 1px solid #CFDABC; }
    .brand h1 { margin: 0; font-size: 21px; color: #2A581B; }
    .brand h1 span { color: #E59A1A; }
    .sub { color: #556250; font-size: 10.5px; }
    .disclosure { background: #EEF4E4; border-left: 4px solid #2A581B; padding: 10px 14px; margin-bottom: 14px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
    .kpi { border: 1px solid #CFDABC; padding: 10px; background: #FAFBF5; }
    .kpi .lbl { font-size: 9.5px; text-transform: uppercase; color: #556250; }
    .kpi .val { font-size: 16px; font-weight: 700; color: #2A581B; margin-top: 2px; font-variant-numeric: tabular-nums; }
    h2 { font-size: 13px; color: #2A581B; border-bottom: 1px solid #CFDABC; padding-bottom: 4px; margin: 16px 0 8px; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; }
    th, td { border: 1px solid #CFDABC; padding: 5px 7px; text-align: left; }
    th { background: #2A581B; color: #ffffff; font-weight: 600; }
    tr.excluded { background: #FEF6E4; color: #7A4B06; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .mono { font-family: 'JetBrains Mono', monospace; font-size: 9.5px; word-break: break-all; }
    .quote { border: 1px solid #E59A1A; background: #FEF6E4; padding: 10px 12px; margin-top: 10px; }
    .meta-box { background: #FAFBF5; border: 1px solid #CFDABC; padding: 10px 12px; margin-top: 14px; font-size: 10.5px; }
    @media print { .print-btn { display: none; } body { margin: 12px; } }
  </style>
</head>
<body>
  <div style="text-align:right;margin-bottom:8px;" class="print-btn">
    <button onclick="window.print()" style="background:#2A581B;color:#fff;border:none;padding:8px 16px;font-family:Lexend,sans-serif;font-weight:600;cursor:pointer;border-radius:4px;">In / Lưu file PDF</button>
  </div>
  <div class="top">
    <div class="brand">
      <img src="${window.location.origin}/greenfarm-logo.jpg" alt="GreenFarm" />
      <div>
        <h1>REC<span>x</span>change</h1>
        <div class="sub">HỒ SƠ BẰNG CHỨNG ĐIỆN SẠCH TỰ DÙNG — KHÔNG PHẢI CHỨNG CHỈ I-REC</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div><strong>${escapeHtml(dossier.site.ten_nha_may)}</strong> · ${escapeHtml(formatNum(dossier.site.cong_suat_kwp, 0))} kWp · Kỳ ${escapeHtml(dossier.selected_period_label)}</div>
      <div class="sub">Mã hệ: ${escapeHtml(dossier.site.ma_he)} | Công tơ EVN: ${escapeHtml(dossier.site.so_hieu_cong_to)} | Biên bản EVN: ${escapeHtml(dossier.monthly_bill.so_bien_ban_evn || '—')}</div>
      <div class="sub">Thời điểm xuất: ${escapeHtml(generatedVn)} (UTC+7)</div>
    </div>
  </div>

  <div class="disclosure">
    <div><strong>Mức dữ liệu:</strong> ${escapeHtml(dossier.metadata_disclosure.muc_du_lieu)}</div>
    <div><strong>Mức xác minh:</strong> ${escapeHtml(dossier.metadata_disclosure.muc_xac_minh)}</div>
    <div><strong>Nguyên tắc chống tính hai lần:</strong> ${escapeHtml(dossier.metadata_disclosure.nguyen_tac_chong_tinh_hai_lan)}</div>
  </div>

  <div class="grid">
    <div class="kpi"><div class="lbl">Tự dùng đủ điều kiện (ngoài Scope 2)</div><div class="val">${escapeHtml(formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1))} kWh</div></div>
    <div class="kpi"><div class="lbl">Điện mua lưới (tính Scope 2)</div><div class="val">${escapeHtml(formatNum(dossier.scope2.dien_mua_luoi_kwh, 1))} kWh</div></div>
    <div class="kpi"><div class="lbl">Scope 2 · Theo vị trí</div><div class="val">${escapeHtml(formatNum(dossier.scope2.location_based_tco2, 3))} tCO₂</div></div>
    <div class="kpi"><div class="lbl">Scope 2 · Theo thị trường (Chính thức)</div><div class="val">${escapeHtml(formatNum(officialMarketTco2, 3))} tCO₂</div></div>
  </div>

  <h2>1. Kết quả Cổng kiểm tra 4 điều kiện (Đạt 4/4)</h2>
  <table>
    <thead><tr><th style="width:90px;">Kết quả</th><th>Điều kiện kiểm tra</th><th>Chi tiết đối chiếu</th></tr></thead>
    <tbody>${gatesHtml}</tbody>
  </table>

  <h2>2. Báo cáo Scope 2 (GHG Protocol — Chỉ tính trên điện mua lưới, hệ số ${escapeHtml(formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3))} tCO₂/MWh)</h2>
  <table>
    <thead><tr><th>Hạng mục</th><th class="num">Sản lượng (MWh)</th><th class="num">Phát thải (tCO₂)</th><th>Ghi chú chuẩn GHG Protocol</th></tr></thead>
    <tbody>
      <tr><td>Scope 2 · Theo vị trí (Location-based)</td><td class="num">${escapeHtml(formatNum(dossier.scope2.dien_mua_luoi_mwh, 3))}</td><td class="num bold">${escapeHtml(formatNum(dossier.scope2.location_based_tco2, 3))}</td><td>Tính trên toàn bộ điện mua từ lưới quốc gia</td></tr>
      <tr><td>Scope 2 · Theo thị trường (Market-based chính thức)</td><td class="num">${escapeHtml(formatNum(Math.max(0, dossier.scope2.dien_mua_luoi_mwh - officialRetiredMwh), 3))}</td><td class="num bold">${escapeHtml(formatNum(officialMarketTco2, 3))}</td><td>${escapeHtml(irecOfficialNote)}</td></tr>
      <tr><td><strong>Trình bày riêng:</strong> Điện mặt trời tự dùng tại chỗ</td><td class="num">${escapeHtml(formatNum(dossier.on_site_renewable.tu_dung_hop_le_mwh, 3))}</td><td class="num bold">0</td><td>Tự động/ký số: ${escapeHtml(formatNum(dossier.on_site_renewable.tu_dung_tu_thiet_bi_kwh, 1))} kWh${dossier.on_site_renewable.so_gio_nhap_tay > 0 ? ` · Nhập tay thay thế (không chữ ký TB): ${escapeHtml(formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1))} kWh (${escapeHtml(dossier.on_site_renewable.so_gio_nhap_tay)} giờ · ${escapeHtml(formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1))}%)${dossier.on_site_renewable.canh_bao_ty_le_nhap_tay ? ' [CẢNH BÁO TỶ LỆ NHẬP TAY ≥ 10%]' : ''}` : ''} · Tham chiếu tránh phát thải lưới: ${escapeHtml(formatNum(dossier.on_site_renewable.tham_chieu_phat_thai_luoi_tranh_duoc_tco2, 3))} tCO₂</td></tr>
    </tbody>
  </table>

  <div class="quote">
    <strong>Mẫu tuyên bố phù hợp:</strong><br/>
    "${escapeHtml(dossier.metadata_disclosure.tuyen_bo_de_xuat)}"
  </div>

  <h2>3. Danh mục 6 giấy tờ Hồ sơ I-REC chuẩn hóa</h2>
  <table>
    <thead><tr><th class="num">#</th><th>Giấy tờ theo yêu cầu I-REC</th><th>Chu kỳ</th><th>Thông tin RECxchange điền sẵn</th></tr></thead>
    <tbody>${checklistHtml}</tbody>
  </table>

  <h2>4. Bảng sản lượng đối chiếu theo giờ (Ghi rõ trạng thái đưa vào hồ sơ / loại trừ)</h2>
  <table>
    <thead>
      <tr>
        <th>Ngày</th><th>Khung giờ</th><th class="num">Tổng phát</th><th class="num">Bán lưới EVN</th>
        <th class="num">IoT kiểm tra</th><th class="num">Tự dùng (kWh)</th><th class="num">Mua lưới</th>
        <th>Trạng thái</th><th>Hồ sơ</th><th>SHA-256</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="meta-box">
    <div><strong>Kết quả kiểm tra chuỗi SHA-256:</strong> ĐẠT TOÀN VẸN (${escapeHtml(dossier.integrity.total_chain_records)} bản ghi) · <strong>Thời điểm xuất:</strong> ${escapeHtml(generatedVn)} (UTC+7)</div>
    <div><strong>Mã băm đầu chuỗi (Head Hash):</strong> <span class="mono">${escapeHtml(dossier.integrity.head_hash ?? 'N/A')}</span></div>
    <div><strong>Đường dẫn kiểm toán chỉ đọc (Read-only):</strong> <span class="mono">${escapeHtml(auditUrl)}</span></div>
  </div>
</body>
</html>`);
  win.document.close();
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
