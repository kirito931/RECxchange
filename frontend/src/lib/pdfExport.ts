import type { DossierReport } from '../types/recx';
import {
  formatDateTimeVn,
  formatDateVn,
  formatHourRange,
  formatNum,
  recordStatusDisplay,
} from './format';
import {
  buildLocalizedStatement,
  translateBlockReason,
  translateChecklistItem,
  translateDataLevel,
  translateDoubleCountNote,
  translateGate,
  translateSiteName,
  translateVerificationLevel,
  type Lang,
} from './i18n';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openPrintableDossierPdf(dossier: DossierReport, lang: Lang = 'vi') {
  const isEn = lang === 'en';
  if (dossier.export_blocked || !dossier.integrity.chain_valid) {
    alert(translateBlockReason(dossier.block_reason, lang));
    return;
  }

  const win = window.open('', '_blank', 'width=1060,height=860');
  if (!win) {
    alert(
      isEn
        ? 'Browser blocked the print pop-up. Please allow pop-ups or use "Preview PDF".'
        : 'Trình duyệt đang chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up hoặc dùng "Xem bản in PDF".'
    );
    return;
  }

  const auditUrl = dossier.integrity.audit_link_token
    ? `${window.location.origin}/audit/${dossier.integrity.audit_link_token}`
    : isEn
      ? 'No read-only link created'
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
    .map((g) => {
      const tg = translateGate(g, lang);
      return `
      <tr>
        <td><strong>${g.passed ? (isEn ? '✓ PASS' : '✓ ĐẠT') : isEn ? '✕ FAIL' : '✕ CHƯA ĐẠT'}</strong></td>
        <td>${escapeHtml(tg.label)}</td>
        <td>${escapeHtml(tg.detail)}</td>
      </tr>`;
    })
    .join('');

  const rowsHtml = dossier.hourly_records
    .map((r) => {
      const included = r.trang_thai === 'dat' || r.trang_thai === 'da_giai_trinh';
      const st = recordStatusDisplay(r, lang);
      const explainDetails =
        r.adjustment_reason || r.evidence_note
          ? `<div style="margin-top:3px;font-size:9.5px;color:#455540;">${
              r.adjustment_reason
                ? `<strong>${isEn ? 'Reason:' : 'Lý do:'}</strong> ${escapeHtml(r.adjustment_reason)}`
                : ''
            }${
              r.adjustment_reason && r.evidence_note ? ' · ' : ''
            }${
              r.evidence_note
                ? `<strong>${isEn ? 'Evidence:' : 'Bằng chứng:'}</strong> ${escapeHtml(r.evidence_note)}`
                : ''
            }</div>`
          : '';
      return `
      <tr class="${included ? '' : 'excluded'}">
        <td>${escapeHtml(formatDateVn(r.bat_dau))}</td>
        <td>${escapeHtml(formatHourRange(r.bat_dau, r.ket_thuc))}</td>
        <td class="num">${escapeHtml(formatNum(r.tong_phat_kwh, 1, lang))}</td>
        <td class="num">${escapeHtml(formatNum(r.ban_luoi_kwh, 1, lang))}</td>
        <td class="num">${escapeHtml(formatNum(r.giam_sat_ban_luoi_kwh, 1, lang))}</td>
        <td class="num bold">${escapeHtml(formatNum(r.tu_dung_kwh, 1, lang))}</td>
        <td class="num">${escapeHtml(formatNum(r.mua_luoi_kwh, 1, lang))}</td>
        <td>${escapeHtml(st.label)}${explainDetails}</td>
        <td><strong>${included ? (isEn ? 'Included' : 'Tính vào') : isEn ? 'Excluded' : 'Loại trừ'}</strong></td>
        <td class="mono">${escapeHtml(r.record_hash.slice(0, 12))}…</td>
      </tr>`;
    })
    .join('');

  const checklistHtml = dossier.irec_checklist
    .map((c) => {
      const tc = translateChecklistItem(c, lang);
      return `
      <tr>
        <td class="num">${escapeHtml(c.stt)}</td>
        <td><strong>${escapeHtml(tc.giay_to)}</strong></td>
        <td>${escapeHtml(tc.chu_ky)}</td>
        <td>${escapeHtml(tc.chi_tiet)}</td>
      </tr>`;
    })
    .join('');

  const irecOfficialNote =
    officialRetiredMwh > 0
      ? isEn
        ? `Deducted ${formatNum(officialRetiredMwh, 3, lang)} MWh retired I-REC (Cert: ${dossier.scope2.irec_ma_chung_chi} · Proof: ${dossier.scope2.irec_chung_minh})`
        : `Đã khấu trừ ${formatNum(officialRetiredMwh, 3, lang)} MWh I-REC (Mã chứng chỉ: ${dossier.scope2.irec_ma_chung_chi} · Chứng từ: ${dossier.scope2.irec_chung_minh})`
      : dossier.scope2.irec_la_gia_dinh_tinh_thu
        ? isEn
          ? 'Unverified I-REC estimate excluded from official report (matches location-based)'
          : 'Không đưa giả định I-REC chưa có chứng từ vào bản in chính thức (giữ bằng số Theo vị trí)'
        : isEn
          ? 'No retired I-REC applied to grid purchases'
          : 'Chưa áp dụng chứng chỉ I-REC đã hủy cho phần điện mua lưới';

  const manualInfo =
    dossier.on_site_renewable.so_gio_nhap_tay > 0
      ? isEn
        ? ` · Manual replacement (unsigned): ${formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1, lang)} kWh (${dossier.on_site_renewable.so_gio_nhap_tay}h · ${formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1, lang)}%)${dossier.on_site_renewable.canh_bao_ty_le_nhap_tay ? ' [MANUAL RATIO >= 10%]' : ''}`
        : ` · Nhập tay thay thế (không chữ ký TB): ${formatNum(dossier.on_site_renewable.tu_dung_nhap_tay_kwh, 1, lang)} kWh (${dossier.on_site_renewable.so_gio_nhap_tay} giờ · ${formatNum(dossier.on_site_renewable.ty_le_nhap_tay_pct ?? 0, 1, lang)}%)${dossier.on_site_renewable.canh_bao_ty_le_nhap_tay ? ' [TỶ LỆ NHẬP TAY ≥ 10%]' : ''}`
      : '';

  const siteName = translateSiteName(dossier.site.ten_nha_may, lang);
  const statement = buildLocalizedStatement(dossier, lang);

  win.document.write(`<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(isEn ? 'RECxchange Clean Electricity Dossier' : 'Hồ sơ Điện sạch RECxchange')} — ${escapeHtml(dossier.site.ma_he)}</title>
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
    <button onclick="window.print()" style="background:#2A581B;color:#fff;border:none;padding:8px 16px;font-family:Lexend,sans-serif;font-weight:600;cursor:pointer;border-radius:4px;">${isEn ? 'Print / Save PDF' : 'In / Lưu file PDF'}</button>
  </div>
  <div class="top">
    <div class="brand">
      <img src="${window.location.origin}/greenfarm-logo.jpg" alt="GreenFarm" />
      <div>
        <h1>REC<span>x</span>change</h1>
        <div class="sub">${isEn ? 'CLEAN ELECTRICITY EVIDENCE DOSSIER — NOT AN I-REC CERTIFICATE' : 'HỒ SƠ BẰNG CHỨNG ĐIỆN SẠCH TỰ DÙNG — KHÔNG PHẢI CHỨNG CHỈ I-REC'}</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div><strong>${escapeHtml(siteName)}</strong> · ${escapeHtml(formatNum(dossier.site.cong_suat_kwp, 0, lang))} kWp · ${isEn ? 'Period' : 'Kỳ'} ${escapeHtml(dossier.selected_period_label)}</div>
      <div class="sub">${isEn ? 'Site ID' : 'Mã hệ'}: ${escapeHtml(dossier.site.ma_he)} | ${isEn ? 'EVN Meter' : 'Công tơ EVN'}: ${escapeHtml(dossier.site.so_hieu_cong_to)} | ${isEn ? 'EVN Bill' : 'Biên bản EVN'}: ${escapeHtml(dossier.monthly_bill.so_bien_ban_evn || '—')}</div>
      <div class="sub">${isEn ? 'Generated' : 'Thời điểm xuất'}: ${escapeHtml(generatedVn)} (UTC+7)</div>
    </div>
  </div>

  <div class="disclosure">
    <div><strong>${isEn ? 'Data granularity:' : 'Mức dữ liệu:'}</strong> ${escapeHtml(translateDataLevel(dossier.metadata_disclosure.muc_du_lieu, lang))}</div>
    <div><strong>${isEn ? 'Verification:' : 'Xác minh:'}</strong> ${escapeHtml(translateVerificationLevel(dossier.metadata_disclosure.muc_xac_minh, lang))}</div>
    <div><strong>${isEn ? 'Double-counting control:' : 'Chống tính hai lần:'}</strong> ${escapeHtml(translateDoubleCountNote(dossier.metadata_disclosure.nguyen_tac_chong_tinh_hai_lan, lang))}</div>
  </div>

  <div class="grid">
    <div class="kpi"><div class="lbl">${isEn ? 'Eligible self-use (excl. Scope 2)' : 'Tự dùng đủ điều kiện (ngoài Scope 2)'}</div><div class="val">${escapeHtml(formatNum(dossier.on_site_renewable.tu_dung_hop_le_kwh, 1, lang))} kWh</div></div>
    <div class="kpi"><div class="lbl">${isEn ? 'Grid purchased (Scope 2)' : 'Điện mua lưới (Scope 2)'}</div><div class="val">${escapeHtml(formatNum(dossier.scope2.dien_mua_luoi_kwh, 1, lang))} kWh</div></div>
    <div class="kpi"><div class="lbl">${isEn ? 'Scope 2 · Location-based' : 'Scope 2 · Theo vị trí'}</div><div class="val">${escapeHtml(formatNum(dossier.scope2.location_based_tco2, 3, lang))} tCO₂</div></div>
    <div class="kpi"><div class="lbl">${isEn ? 'Scope 2 · Market-based (Official)' : 'Scope 2 · Theo thị trường (Chính thức)'}</div><div class="val">${escapeHtml(formatNum(officialMarketTco2, 3, lang))} tCO₂</div></div>
  </div>

  <h2>${isEn ? '1. 4-Gate Readiness Checks (4/4 Passed)' : '1. Cổng kiểm tra 4 điều kiện (4/4 đạt)'}</h2>
  <table>
    <thead><tr><th style="width:90px;">${isEn ? 'Result' : 'Kết quả'}</th><th>${isEn ? 'Check' : 'Điều kiện'}</th><th>${isEn ? 'Detail' : 'Chi tiết'}</th></tr></thead>
    <tbody>${gatesHtml}</tbody>
  </table>

  <h2>${isEn ? `2. Scope 2 Report (GHG Protocol — Grid power only, factor ${escapeHtml(formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3, lang))} tCO₂/MWh)` : `2. Báo cáo Scope 2 (GHG Protocol — Chỉ tính trên điện mua lưới, hệ số ${escapeHtml(formatNum(dossier.scope2.he_so_phat_thai_luoi_tco2_mwh, 3, lang))} tCO₂/MWh)`}</h2>
  <table>
    <thead><tr><th>${isEn ? 'Category' : 'Hạng mục'}</th><th class="num">${isEn ? 'Energy (MWh)' : 'Sản lượng (MWh)'}</th><th class="num">${isEn ? 'Emissions (tCO₂)' : 'Phát thải (tCO₂)'}</th><th>${isEn ? 'Notes' : 'Ghi chú'}</th></tr></thead>
    <tbody>
      <tr><td>${isEn ? 'Scope 2 · Location-based' : 'Scope 2 · Theo vị trí'}</td><td class="num">${escapeHtml(formatNum(dossier.scope2.dien_mua_luoi_mwh, 3, lang))}</td><td class="num bold">${escapeHtml(formatNum(dossier.scope2.location_based_tco2, 3, lang))}</td><td>${isEn ? 'Applied to all grid-purchased electricity' : 'Tính trên toàn bộ điện mua lưới'}</td></tr>
      <tr><td>${isEn ? 'Scope 2 · Market-based (Official)' : 'Scope 2 · Theo thị trường (Chính thức)'}</td><td class="num">${escapeHtml(formatNum(Math.max(0, dossier.scope2.dien_mua_luoi_mwh - officialRetiredMwh), 3, lang))}</td><td class="num bold">${escapeHtml(formatNum(officialMarketTco2, 3, lang))}</td><td>${escapeHtml(irecOfficialNote)}</td></tr>
      <tr><td><strong>${isEn ? 'Reported separately:' : 'Trình bày riêng:'}</strong> ${isEn ? 'On-site solar self-consumption' : 'Điện mặt trời tự dùng tại chỗ'}</td><td class="num">${escapeHtml(formatNum(dossier.on_site_renewable.tu_dung_hop_le_mwh, 3, lang))}</td><td class="num bold">0</td><td>${isEn ? 'Automated:' : 'Tự động:'} ${escapeHtml(formatNum(dossier.on_site_renewable.tu_dung_tu_thiet_bi_kwh, 1, lang))} kWh${escapeHtml(manualInfo)} · ${isEn ? 'Reference avoided grid emissions:' : 'Tham chiếu tránh phát thải lưới:'} ${escapeHtml(formatNum(dossier.on_site_renewable.tham_chieu_phat_thai_luoi_tranh_duoc_tco2, 3, lang))} tCO₂</td></tr>
    </tbody>
  </table>

  <div class="quote">
    <strong>${isEn ? 'Suggested disclosure statement:' : 'Mẫu tuyên bố số liệu:'}</strong><br/>
    "${escapeHtml(statement)}"
  </div>

  <h2>${isEn ? '3. I-REC Documentation Checklist (6 Files)' : '3. Danh mục 6 giấy tờ hồ sơ I-REC'}</h2>
  <table>
    <thead><tr><th class="num">#</th><th>${isEn ? 'Document' : 'Giấy tờ'}</th><th>${isEn ? 'Cycle' : 'Chu kỳ'}</th><th>${isEn ? 'Prepared details' : 'Thông tin điền sẵn'}</th></tr></thead>
    <tbody>${checklistHtml}</tbody>
  </table>

  <h2>${isEn ? '4. Hourly Reconciled Output Table' : '4. Bảng sản lượng đối chiếu theo giờ'}</h2>
  <table>
    <thead>
      <tr>
        <th>${isEn ? 'Date' : 'Ngày'}</th><th>${isEn ? 'Hour' : 'Khung giờ'}</th><th class="num">${isEn ? 'Gen' : 'Tổng phát'}</th><th class="num">${isEn ? 'EVN Export' : 'Bán lưới EVN'}</th>
        <th class="num">${isEn ? 'IoT Check' : 'IoT kiểm tra'}</th><th class="num">${isEn ? 'Self-use (kWh)' : 'Tự dùng (kWh)'}</th><th class="num">${isEn ? 'Grid Import' : 'Mua lưới'}</th>
        <th>${isEn ? 'Status' : 'Trạng thái'}</th><th>${isEn ? 'Dossier' : 'Hồ sơ'}</th><th>SHA-256</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="meta-box">
    <div><strong>${isEn ? 'SHA-256 Hash Chain:' : 'Chuỗi SHA-256:'}</strong> ${isEn ? 'VALID' : 'HỢP LỆ'} (${escapeHtml(dossier.integrity.total_chain_records)} ${isEn ? 'records' : 'bản ghi'}) · <strong>${isEn ? 'Generated:' : 'Xuất lúc:'}</strong> ${escapeHtml(generatedVn)} (UTC+7)</div>
    <div><strong>Head Hash:</strong> <span class="mono">${escapeHtml(dossier.integrity.head_hash ?? 'N/A')}</span></div>
    <div><strong>${isEn ? 'Read-only Audit Link:' : 'Đường dẫn kiểm toán chỉ đọc:'}</strong> <span class="mono">${escapeHtml(auditUrl)}</span></div>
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
