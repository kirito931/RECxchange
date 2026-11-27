import type { DossierReport } from '../types/recx';
import { formatHourRange, formatNum } from './format';

export function openPrintableDossierPdf(dossier: DossierReport) {
  if (dossier.export_blocked || !dossier.integrity.chain_valid) {
    alert(
      'KHÔNG THỂ XUẤT PDF: Chuỗi mã băm SHA-256 phát hiện can thiệp dữ liệu. Vui lòng kiểm tra mục Nhật ký chống sửa.'
    );
    return;
  }

  const win = window.open('', '_blank', 'width=1024,height=840');
  if (!win) {
    alert('Trình duyệt đang chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up để xuất PDF.');
    return;
  }

  const rowsHtml = dossier.hourly_records
    .map(
      (r) => `
      <tr>
        <td>${formatHourRange(r.bat_dau, r.ket_thuc)}</td>
        <td class="num">${formatNum(r.tong_phat_kwh, 1)}</td>
        <td class="num">${formatNum(r.ban_luoi_kwh, 1)}</td>
        <td class="num">${formatNum(r.giam_sat_ban_luoi_kwh, 1)}</td>
        <td class="num bold">${formatNum(r.tu_dung_kwh, 1)}</td>
        <td class="num">${formatNum(r.mua_luoi_kwh, 1)}</td>
        <td>${r.trang_thai}</td>
        <td class="mono">${r.record_hash.slice(0, 14)}…</td>
      </tr>`
    )
    .join('');

  const checklistHtml = dossier.irec_checklist
    .map(
      (c) => `
      <tr>
        <td class="num">${c.stt}</td>
        <td><strong>${c.giay_to}</strong></td>
        <td>${c.chu_ky}</td>
        <td>${c.chi_tiet}</td>
      </tr>`
    )
    .join('');

  win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Hồ sơ Điện sạch RECxchange — ${dossier.site.ma_he}</title>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Lexend:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Lexend', sans-serif; color: #1D251A; margin: 28px; font-size: 12px; line-height: 1.5; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #2A581B; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 52px; height: 52px; border-radius: 50%; border: 1px solid #CFDABC; }
    .brand h1 { margin: 0; font-size: 22px; color: #2A581B; }
    .brand h1 span { color: #E59A1A; }
    .sub { color: #556250; font-size: 11px; }
    .disclosure { background: #EEF4E4; border-left: 4px solid #2A581B; padding: 10px 14px; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi { border: 1px solid #CFDABC; padding: 10px; background: #FAFBF5; }
    .kpi .lbl { font-size: 10px; text-transform: uppercase; color: #556250; letter-spacing: 0.04em; }
    .kpi .val { font-size: 17px; font-weight: 700; color: #2A581B; margin-top: 2px; font-variant-numeric: tabular-nums; }
    h2 { font-size: 13.5px; color: #2A581B; border-bottom: 1px solid #CFDABC; padding-bottom: 4px; margin: 18px 0 8px; text-transform: uppercase; letter-spacing: 0.03em; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11px; }
    th, td { border: 1px solid #CFDABC; padding: 6px 8px; text-align: left; }
    th { background: #2A581B; color: #ffffff; font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .mono { font-family: 'JetBrains Mono', monospace; font-size: 10px; }
    .quote { border: 1px solid #E59A1A; background: #FEF6E4; padding: 10px 12px; margin-top: 10px; }
    .footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #CFDABC; font-size: 10px; color: #556250; display: flex; justify-content: space-between; }
    @media print { .print-btn { display: none; } body { margin: 14px; } }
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
        <div class="sub">HỒ SƠ BẰNG CHỨNG ĐIỆN SẠCH TỰ DÙNG (I-REC & SCOPE 2)</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div><strong>${dossier.site.ten_nha_may}</strong> · ${formatNum(dossier.site.cong_suat_kwp, 0)} kWp</div>
      <div class="sub">Mã hệ: ${dossier.site.ma_he} | Công tơ EVN: ${dossier.site.so_hieu_cong_to}</div>
      <div class="sub">Xuất lúc: ${new Date(dossier.generated_at).toLocaleString('vi-VN')}</div>
    </div>
  </div>

  <div class="disclosure">
    <div><strong>Mức dữ liệu:</strong> ${dossier.metadata_disclosure.muc_du_lieu}</div>
    <div><strong>Mức xác minh:</strong> ${dossier.metadata_disclosure.muc_xac_minh}</div>
    <div><strong>Nguyên tắc chống tính hai lần:</strong> ${dossier.metadata_disclosure.nguyen_tac_chong_tinh_hai_lan}</div>
  </div>

  <div class="grid">
    <div class="kpi"><div class="lbl">Điện tự dùng (ngoài Scope 2)</div><div class="val">${formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1)} kWh</div></div>
    <div class="kpi"><div class="lbl">Điện mua lưới (tính Scope 2)</div><div class="val">${formatNum(dossier.scope2.dien_mua_luoi_kwh, 1)} kWh</div></div>
    <div class="kpi"><div class="lbl">Scope 2 · Theo vị trí</div><div class="val">${formatNum(dossier.scope2.location_based_tco2, 3)} tCO₂</div></div>
    <div class="kpi"><div class="lbl">Scope 2 · Theo thị trường</div><div class="val">${formatNum(dossier.scope2.market_based_tco2, 3)} tCO₂</div></div>
  </div>

  <h2>1. Báo cáo Scope 2 (GHG Protocol — Chỉ tính trên điện mua lưới, hệ số ${formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3)} tCO₂/MWh)</h2>
  <table>
    <thead><tr><th>Hạng mục</th><th class="num">Sản lượng (MWh)</th><th class="num">Phát thải (tCO₂)</th><th>Ghi chú chuẩn GHG Protocol</th></tr></thead>
    <tbody>
      <tr><td>Scope 2 · Theo vị trí (Location-based)</td><td class="num">${formatNum(dossier.scope2.dien_mua_luoi_mwh, 3)}</td><td class="num bold">${formatNum(dossier.scope2.location_based_tco2, 3)}</td><td>Tính trên toàn bộ điện mua từ lưới quốc gia</td></tr>
      <tr><td>Scope 2 · Theo thị trường (Market-based)</td><td class="num">${formatNum(Math.max(0, dossier.scope2.dien_mua_luoi_mwh - dossier.scope2.irec_da_huy_mwh), 3)}</td><td class="num bold">${formatNum(dossier.scope2.market_based_tco2, 3)}</td><td>Điện mua lưới sau khi trừ ${formatNum(dossier.scope2.irec_da_huy_mwh, 3)} MWh I-REC đã hủy</td></tr>
      <tr><td><strong>Trình bày riêng:</strong> Điện mặt trời tự phát tự dùng tại chỗ</td><td class="num">${formatNum(dossier.on_site_renewable.tu_dung_hop_le_mwh, 3)}</td><td class="num bold">0</td><td>Không nằm trong Scope 2 (tham chiếu phát thải lưới tránh được: ${formatNum(dossier.on_site_renewable.tham_chieu_phat_thai_luoi_tranh_duoc_tco2, 3)} tCO₂)</td></tr>
    </tbody>
  </table>

  <div class="quote">
    <strong>Mẫu tuyên bố phù hợp (Tránh tuyên bố chung chung):</strong><br/>
    "${dossier.metadata_disclosure.tuyen_bo_de_xuat}"
  </div>

  <h2>2. Danh mục 6 giấy tờ Hồ sơ I-REC chuẩn hóa</h2>
  <table>
    <thead><tr><th class="num">#</th><th>Giấy tờ theo yêu cầu I-REC</th><th>Chu kỳ</th><th>Thông tin RECxchange điền sẵn</th></tr></thead>
    <tbody>${checklistHtml}</tbody>
  </table>

  <h2>3. Bảng sản lượng đối chiếu theo giờ &amp; Mã băm SHA-256</h2>
  <table>
    <thead>
      <tr>
        <th>Khung giờ</th><th class="num">Tổng phát (kWh)</th><th class="num">Bán lưới EVN</th>
        <th class="num">IoT kiểm tra</th><th class="num">Tự dùng (kWh)</th><th class="num">Mua lưới</th>
        <th>Trạng thái</th><th>SHA-256 Hash</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="footer">
    <div>Toàn vẹn chuỗi SHA-256: <strong>ĐẠT CHUẨN</strong> (${dossier.integrity.total_chain_records} bản ghi) · Head Hash: <span class="mono">${dossier.integrity.head_hash ?? 'N/A'}</span></div>
    <div>RECxchange · GreenFarm (Sáng tạo Xanh 2026)</div>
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
