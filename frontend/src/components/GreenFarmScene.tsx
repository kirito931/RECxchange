import { useEffect, useRef } from 'react';

/**
 * Nền nông trại GreenFarm lấy cảm hứng trực tiếp từ logo đội GreenFarm:
 * - Góc phải trên: Mặt trời với các tia sáng chuyển động & dao động chiều dài bằng hàm toán học (sin/cos)
 * - Đồi bên trái: 3 cối xoay gió xoay chậm rãi quanh đúng tâm trục (không rung lệch)
 * - Đồi bên phải: Nhà kính nông nghiệp + nhà nông trại gắn pin mặt trời giữa hàng cây xanh
 * - Tiền cảnh: Các luống đồi xanh uốn lượn & tán lá đặc trưng của logo GreenFarm
 */
export function GreenFarmScene() {
  const sunCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Vẽ & chuyển động mặt trời + tia sáng bằng toán học (lượng giác sin/cos) ở góc phải trên
  useEffect(() => {
    const canvas = sunCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || 440;
      const height = canvas.clientHeight || 440;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Tâm mặt trời nằm gọn ở góc phải trên
      const cx = width * 0.72;
      const cy = height * 0.28;
      const t = prefersReduced ? 0 : (now - startTime) * 0.001; // giây

      // 1. Quầng sáng tỏa mềm (radial glow) hơi thở nhịp sin
      const glowPulse = 1 + 0.045 * Math.sin(t * 1.4);
      const outerGlow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 185 * glowPulse);
      outerGlow.addColorStop(0, 'rgba(255, 224, 118, 0.78)');
      outerGlow.addColorStop(0.32, 'rgba(246, 186, 62, 0.34)');
      outerGlow.addColorStop(0.68, 'rgba(229, 154, 26, 0.10)');
      outerGlow.addColorStop(1, 'rgba(229, 154, 26, 0)');
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, 185 * glowPulse, 0, Math.PI * 2);
      ctx.fill();

      // 2. Các chùm sáng hình quạt rộng xoay rất chậm (toán học lượng giác)
      const beamCount = 12;
      for (let i = 0; i < beamCount; i++) {
        const baseAngle = (i * Math.PI * 2) / beamCount + t * 0.14;
        const halfSpread = 0.065 + 0.018 * Math.sin(t * 1.6 + i * 1.1);
        const reach = 148 + 26 * Math.sin(t * 1.9 + i * 0.85);
        const alpha = 0.09 + 0.06 * Math.cos(t * 1.3 - i * 0.7);

        const grad = ctx.createRadialGradient(cx, cy, 36, cx, cy, reach);
        grad.addColorStop(0, `rgba(255, 210, 88, ${alpha * 1.8})`);
        grad.addColorStop(1, 'rgba(255, 210, 88, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, reach, baseAngle - halfSpread, baseAngle + halfSpread);
        ctx.closePath();
        ctx.fill();
      }

      // 3. 24 tia nắng sắc nét xoay đều & dao động chiều dài theo sóng sin điều hòa
      const rayCount = 24;
      const coreR = 40;
      for (let i = 0; i < rayCount; i++) {
        const isMajor = i % 2 === 0;
        const theta = (i * Math.PI * 2) / rayCount + t * (isMajor ? 0.22 : -0.11);
        const innerR = coreR + 8 + (isMajor ? 2 : 5) * Math.sin(t * 2.1 + i * 0.8);
        const rayLen = isMajor
          ? 42 + 16 * Math.sin(t * 2.3 + i * 0.65)
          : 22 + 9 * Math.cos(t * 2.7 - i * 0.9);
        const outerR = innerR + rayLen;

        const x1 = cx + Math.cos(theta) * innerR;
        const y1 = cy + Math.sin(theta) * innerR;
        const x2 = cx + Math.cos(theta) * outerR;
        const y2 = cy + Math.sin(theta) * outerR;

        const rayGrad = ctx.createLinearGradient(x1, y1, x2, y2);
        const alpha = isMajor
          ? 0.58 + 0.28 * Math.sin(t * 2.0 + i * 0.7)
          : 0.35 + 0.22 * Math.cos(t * 2.4 + i);
        rayGrad.addColorStop(0, `rgba(245, 173, 36, ${alpha})`);
        rayGrad.addColorStop(1, 'rgba(255, 226, 130, 0)');

        ctx.strokeStyle = rayGrad;
        ctx.lineWidth = isMajor ? 3.2 : 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // 4. Vòng hào quang nét đứt mảnh quay chậm quanh mặt trời
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 0.16);
      ctx.setLineDash([5, 9]);
      ctx.strokeStyle = 'rgba(235, 162, 28, 0.32)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 62 + 2.5 * Math.sin(t * 1.5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 5. Đĩa mặt trời vàng ấm nổi bật
      const sunDisk = ctx.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, coreR);
      sunDisk.addColorStop(0, '#FFF6C4');
      sunDisk.addColorStop(0.55, '#FAD15B');
      sunDisk.addColorStop(1, '#E99B1C');
      ctx.fillStyle = sunDisk;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Cánh quạt 3 lá cân đối quanh đúng gốc (0, 0) để xoay mượt không lệch tâm
  const renderTurbineBlades = (scale: number, spinClass: string) => (
    <g transform={`scale(${scale})`}>
      <g className={spinClass} style={{ transformOrigin: '0px 0px' }}>
        {[0, 120, 240].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <path
              d="M -2.6 0 C -3.8 -22, -2.5 -52, 0 -74 C 2.2 -52, 3.2 -20, 2.2 0 Z"
              fill="#FFFFFF"
              stroke="#2A581B"
              strokeOpacity="0.22"
              strokeWidth="1"
            />
          </g>
        ))}
      </g>
      <circle cx="0" cy="0" r="5.5" fill="#F9FAF4" stroke="#2A581B" strokeOpacity="0.35" strokeWidth="1.5" />
      <circle cx="0" cy="0" r="2.2" fill="#68A82E" />
    </g>
  );

  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
      {/* Bầu trời sáng sớm ấm áp mang đúng bảng màu kem - xanh lá của logo GreenFarm */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #FBFDF4 0%, #EFF7E2 38%, #DFF0C8 68%, #C4E19F 100%)',
        }}
      />

      {/* Mặt trời toán học ở góc phải trên */}
      <canvas
        ref={sunCanvasRef}
        className="absolute top-0 right-0 w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] lg:w-[500px] lg:h-[500px]"
      />

      {/* Phong cảnh nông trại xanh GreenFarm toàn màn hình (SVG sắc nét mọi độ phân giải) */}
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 w-full h-full object-cover"
        preserveAspectRatio="xMidYMax slice"
      >
        <defs>
          <linearGradient id="gfHillFar" x1="720" y1="470" x2="720" y2="760" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#B8DB89" />
            <stop offset="100%" stopColor="#8BC253" />
          </linearGradient>
          <linearGradient id="gfHillMid" x1="720" y1="530" x2="720" y2="850" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#84BE47" />
            <stop offset="100%" stopColor="#4F8F28" />
          </linearGradient>
          <linearGradient id="gfHillFront" x1="420" y1="620" x2="1120" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#68A82E" />
            <stop offset="60%" stopColor="#3B7820" />
            <stop offset="100%" stopColor="#265018" />
          </linearGradient>
          <linearGradient id="gfGlass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#CBE8C0" stopOpacity="0.72" />
          </linearGradient>
        </defs>

        {/* Mây trắng trôi chậm trên bầu trời */}
        <g className="recx-cloud-drift-1" opacity="0.72">
          <path
            d="M150 185 C150 165, 175 152, 200 158 C212 136, 250 134, 266 154 C288 152, 306 168, 304 185 Z"
            fill="#FFFFFF"
          />
          <path
            d="M840 142 C840 128, 858 118, 876 122 C886 106, 916 104, 928 120 C945 118, 960 130, 958 142 Z"
            fill="#FFFFFF"
            opacity="0.8"
          />
        </g>
        <g className="recx-cloud-drift-2" opacity="0.62">
          <path
            d="M420 232 C420 216, 442 206, 464 210 C475 192, 508 190, 522 208 C540 206, 555 218, 553 232 Z"
            fill="#FFFFFF"
          />
        </g>

        {/* Rặng núi & đồi xa dịu mắt */}
        <path
          d="M0 615 Q 240 500, 520 580 T 1060 545 T 1440 595 L 1440 900 L 0 900 Z"
          fill="url(#gfHillFar)"
        />

        {/* Cụm cây xanh rìa đồi trái & phải */}
        <g fill="#5B9B32" opacity="0.88">
          <circle cx="72" cy="595" r="46" />
          <circle cx="122" cy="608" r="38" />
          <circle cx="168" cy="622" r="30" />
          <circle cx="1310" cy="590" r="44" />
          <circle cx="1366" cy="575" r="52" />
          <circle cx="1418" cy="596" r="42" />
        </g>
        <g fill="#3E7C22" opacity="0.85">
          <circle cx="46" cy="618" r="36" />
          <circle cx="96" cy="628" r="32" />
          <circle cx="1340" cy="612" r="38" />
          <circle cx="1396" cy="616" r="40" />
        </g>

        {/* 3 CỐI XOAY GIÓ BÊN ĐỒI TRÁI — XOAY CHẬM RÃI NHỊP NHÀNG */}
        {/* Cối xoay gió #1 (lớn, tiền cảnh trái) */}
        <g>
          <path d="M234 648 L240 432 L246 432 L252 648 Z" fill="#F7FAF2" stroke="#366E21" strokeOpacity="0.25" strokeWidth="1.2" />
          <g transform="translate(243, 432)">{renderTurbineBlades(1.08, 'recx-turbine-slow-1')}</g>
        </g>

        {/* Cối xoay gió #2 (trung, chếch phải hơn một chút) */}
        <g>
          <path d="M352 628 L356.5 478 L361.5 478 L366 628 Z" fill="#F4F8EE" stroke="#366E21" strokeOpacity="0.22" strokeWidth="1" />
          <g transform="translate(359, 478)">{renderTurbineBlades(0.8, 'recx-turbine-slow-2')}</g>
        </g>

        {/* Cối xoay gió #3 (nhỏ, xa trên đồi) */}
        <g opacity="0.88">
          <path d="M138 618 L141.5 508 L145.5 508 L149 618 Z" fill="#F2F7EC" stroke="#366E21" strokeOpacity="0.2" strokeWidth="1" />
          <g transform="translate(143.5, 508)">{renderTurbineBlades(0.62, 'recx-turbine-slow-3')}</g>
        </g>

        {/* Đồi giữa màu xanh mượt */}
        <path
          d="M0 660 C 290 575, 590 615, 860 665 C 1100 710, 1280 615, 1440 645 L 1440 900 L 0 900 Z"
          fill="url(#gfHillMid)"
        />

        {/* NHÀ KÍNH NÔNG NGHIỆP & NHÀ NÔNG TRẠI CÓ PIN MẶT TRỜI BÊN ĐỒI PHẢI (giống logo GreenFarm) */}
        <g transform="translate(1035, 540)">
          {/* Nhà kính nông nghiệp */}
          <path d="M10 112 L10 56 L58 26 L106 56 L106 112 Z" fill="url(#gfGlass)" stroke="#2A581B" strokeWidth="2.2" />
          <path d="M98 112 L98 56 L146 26 L194 56 L194 112 Z" fill="url(#gfGlass)" stroke="#2A581B" strokeWidth="2.2" />
          {/* Khung kính dọc & ngang */}
          <line x1="58" y1="26" x2="58" y2="112" stroke="#2A581B" strokeWidth="1.6" strokeOpacity="0.65" />
          <line x1="146" y1="26" x2="146" y2="112" stroke="#2A581B" strokeWidth="1.6" strokeOpacity="0.65" />
          <line x1="10" y1="56" x2="194" y2="56" stroke="#2A581B" strokeWidth="1.6" strokeOpacity="0.65" />
          <line x1="10" y1="84" x2="194" y2="84" stroke="#2A581B" strokeWidth="1.2" strokeOpacity="0.45" />
          <rect x="44" y="76" width="28" height="36" fill="#3B7A24" fillOpacity="0.48" rx="2" />
          <rect x="132" y="76" width="28" height="36" fill="#3B7A24" fillOpacity="0.48" rx="2" />

          {/* Nhà nông trại xanh bên cạnh + dàn pin áp mái */}
          <g transform="translate(182, -16)">
            <rect x="18" y="54" width="126" height="74" fill="#F9FAF0" stroke="#2A581B" strokeWidth="2.4" rx="2" />
            <polygon points="4,56 81,6 158,56" fill="#2A581B" />
            <polygon points="16,54 81,14 146,54" fill="#3B7820" />
            {/* Tấm pin mặt trời trên mái nhà nông trại */}
            <polygon points="88,24 134,50 112,50 76,30" fill="#1F4E78" stroke="#AED5F2" strokeWidth="1.1" />
            <line x1="94" y1="34" x2="120" y2="34" stroke="#AED5F2" strokeWidth="0.8" strokeOpacity="0.7" />
            {/* Cửa sổ & cửa chính */}
            <rect x="67" y="64" width="28" height="22" fill="#E3F2D6" stroke="#2A581B" strokeWidth="1.8" rx="1.5" />
            <line x1="81" y1="64" x2="81" y2="86" stroke="#2A581B" strokeWidth="1.4" />
            <line x1="67" y1="75" x2="95" y2="75" stroke="#2A581B" strokeWidth="1.4" />
            <rect x="65" y="94" width="32" height="34" fill="#2A581B" rx="2" />
          </g>
        </g>

        {/* ĐỒI RUỘNG TIỀN CẢNH VỚI CÁC LUỐNG CÂY UỐN LƯỢN ĐẶC TRƯNG LOGO GREENFARM */}
        <path
          d="M0 710 C 310 645, 620 690, 930 755 C 1150 800, 1320 725, 1440 705 L 1440 900 L 0 900 Z"
          fill="url(#gfHillFront)"
        />
        {/* Các đường luống ruộng xanh sáng uốn cong */}
        <path
          d="M0 742 C 300 688, 595 730, 880 818"
          stroke="#9ED65C"
          strokeWidth="12"
          strokeOpacity="0.45"
          strokeLinecap="round"
        />
        <path
          d="M0 786 C 270 738, 520 778, 760 878"
          stroke="#88C645"
          strokeWidth="14"
          strokeOpacity="0.38"
          strokeLinecap="round"
        />
        <path
          d="M740 790 C 980 742, 1210 738, 1440 760"
          stroke="#A6DB67"
          strokeWidth="10"
          strokeOpacity="0.4"
          strokeLinecap="round"
        />
        <path
          d="M840 842 C 1060 792, 1260 788, 1440 812"
          stroke="#88C645"
          strokeWidth="12"
          strokeOpacity="0.34"
          strokeLinecap="round"
        />

        {/* Tán lá xanh đậm ôm nhẹ 2 góc dưới (đồng điệu viền lá của logo GreenFarm) */}
        <g opacity="0.92">
          <path d="M-10 905 C 25 810, 115 785, 165 815 C 130 865, 85 900, -10 905 Z" fill="#1F4713" />
          <path d="M48 905 C 95 835, 185 832, 232 868 C 180 898, 122 908, 48 905 Z" fill="#2E631C" />
          <path d="M1450 905 C 1410 808, 1320 782, 1270 816 C 1308 866, 1356 900, 1450 905 Z" fill="#1F4713" />
          <path d="M1392 905 C 1344 838, 1255 836, 1208 872 C 1260 900, 1322 908, 1392 905 Z" fill="#2E631C" />
        </g>
      </svg>
    </div>
  );
}
