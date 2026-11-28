import { useEffect, useRef } from 'react';

interface TurbineSpec {
  nx: number;
  ny: number;
  radiusRatio: number;
  baseSpeed: number;
  phase: number;
  haze: number; // Mức mờ khí quyển theo độ xa (0 = gần, 1 = xa)
}

interface BreezeRibbon {
  yNorm: number;
  xPhase: number;
  speed: number;
  length: number;
  amp: number;
  freq: number;
  alpha: number;
  width: number;
}

// Tọa độ tâm trục chính xác đã đo trên ảnh 1376x768 (đồng bộ 100% ở mọi tỷ lệ màn hình nhờ phép chiếu object-cover)
const TURBINES: TurbineSpec[] = [
  { nx: 0.1279, ny: 0.281, radiusRatio: 0.068, baseSpeed: 0.62, phase: 0.15, haze: 0.12 },
  { nx: 0.2558, ny: 0.3075, radiusRatio: 0.056, baseSpeed: 0.54, phase: 1.38, haze: 0.26 },
  { nx: 0.3372, ny: 0.3278, radiusRatio: 0.044, baseSpeed: 0.47, phase: 2.55, haze: 0.4 },
];

// Các luồng gió nhẹ thanh mảnh lướt từ trái sang phải qua triền đồi & ruộng cỏ
const BREEZE_RIBBONS: BreezeRibbon[] = [
  { yNorm: 0.24, xPhase: 0.1, speed: 0.055, length: 0.22, amp: 8, freq: 2.1, alpha: 0.18, width: 1.4 },
  { yNorm: 0.37, xPhase: 0.52, speed: 0.048, length: 0.26, amp: 10, freq: 1.8, alpha: 0.16, width: 1.3 },
  { yNorm: 0.61, xPhase: 0.28, speed: 0.064, length: 0.24, amp: 7, freq: 2.4, alpha: 0.22, width: 1.6 },
  { yNorm: 0.74, xPhase: 0.74, speed: 0.072, length: 0.28, amp: 9, freq: 2.0, alpha: 0.24, width: 1.8 },
  { yNorm: 0.87, xPhase: 0.4, speed: 0.08, length: 0.3, amp: 11, freq: 1.7, alpha: 0.2, width: 1.9 },
];

/**
 * Nền ảnh chụp thực tế nông trại sinh thái GreenFarm kết hợp hoạt ảnh vật lý nhẹ trên 1 lớp Canvas:
 * - 3 cối xoay gió xoay mượt thuận chiều kim đồng hồ cùng chiều luồng gió thổi trái -> phải
 * - Đồng cỏ & ruộng bậc thang gợn sóng mềm mại + ánh nắng lướt theo từng đợt gió (không làm rung nhà gỗ/nhà kính)
 * - Tia nắng mặt trời bình minh tính bằng lượng giác (sin/cos) hòa trộn quang học (screen)
 */
export function GreenFarmScene() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const img = new Image();
    img.src = '/login-greenfarm-bg.jpg';

    let rafId = 0;
    let lastNow = performance.now();
    const startTime = lastNow;
    const angles = TURBINES.map((tb) => tb.phase);

    const drawTurbine = (
      cx: number,
      cy: number,
      radius: number,
      angle: number,
      haze: number
    ) => {
      ctx.save();
      ctx.translate(cx, cy);

      // 3 cánh quạt khí động học thuôn nhọn có ánh sáng bình minh hắt từ bên phải
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(angle + (i * Math.PI * 2) / 3);

        const rootW = Math.max(1.1, radius * 0.036);
        const midW = Math.max(1.7, radius * 0.062);
        const tipW = Math.max(0.45, radius * 0.012);

        // Thân cánh chính (pha sương nhẹ theo khoảng cách để ăn nhập 100% vào ảnh chụp thật)
        const bladeGrad = ctx.createLinearGradient(-midW, 0, midW, -radius);
        const lightShade = Math.round(236 - haze * 16);
        const darkShade = Math.round(138 + haze * 45);
        bladeGrad.addColorStop(0, `rgba(${darkShade}, ${darkShade + 6}, ${darkShade + 2}, ${0.95 - haze * 0.25})`);
        bladeGrad.addColorStop(0.45, `rgba(${lightShade}, ${lightShade - 2}, ${lightShade - 10}, ${0.94 - haze * 0.22})`);
        bladeGrad.addColorStop(1, `rgba(252, 244, 224, ${0.88 - haze * 0.28})`);

        ctx.fillStyle = bladeGrad;
        ctx.beginPath();
        ctx.moveTo(-rootW * 0.7, 0);
        ctx.bezierCurveTo(-midW * 1.1, -radius * 0.26, -midW * 0.65, -radius * 0.72, -tipW, -radius);
        ctx.lineTo(tipW, -radius);
        ctx.bezierCurveTo(midW * 0.45, -radius * 0.68, midW * 0.55, -radius * 0.24, rootW * 0.7, 0);
        ctx.closePath();
        ctx.fill();

        // Viền mép sáng nhẹ phía đón nắng
        ctx.strokeStyle = `rgba(255, 246, 220, ${0.42 - haze * 0.22})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }

      // Chóp trục (nosecone spinner) gắn gọn vào đầu cột tua-bin
      const hubR = Math.max(2.0, radius * 0.068);
      const hubGrad = ctx.createRadialGradient(hubR * 0.25, -hubR * 0.2, 0.3, 0, 0, hubR);
      hubGrad.addColorStop(0, `rgba(255, 250, 236, ${0.95 - haze * 0.2})`);
      hubGrad.addColorStop(1, `rgba(118, 126, 120, ${0.92 - haze * 0.25})`);
      ctx.fillStyle = hubGrad;
      ctx.beginPath();
      ctx.arc(0, 0, hubR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;
      const t = prefersReduced ? 0 : (now - startTime) * 0.001;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      if (img.complete && img.naturalWidth > 0) {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        const imgAspect = iw / ih;
        const viewAspect = width / height;

        // Tính chính xác khung hình object-fit: cover
        let drawW = width;
        let drawH = height;
        let offsetX = 0;
        let offsetY = 0;
        if (viewAspect > imgAspect) {
          drawW = width;
          drawH = width / imgAspect;
          offsetY = (height - drawH) / 2;
        } else {
          drawH = height;
          drawW = height * imgAspect;
          offsetX = (width - drawW) / 2;
        }

        const px = (nx: number) => offsetX + nx * drawW;
        const py = (ny: number) => offsetY + ny * drawH;

        // 1. Vẽ nền ảnh chụp nông trại gốc sắc nét
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

        // Cường độ gió tự nhiên biến thiên êm ái (đồng bộ cho cả đồng cỏ lẫn tốc độ quay tua-bin)
        const windGust =
          0.68 + 0.24 * Math.sin(t * 0.48) + 0.12 * Math.sin(t * 1.15 + 1.3);

        // 2. Hiệu ứng đồng cỏ & ruộng bậc thang gợn sóng mượt theo luồng gió trái -> phải
        // Vùng A: Thung lũng bậc thang bên trái (y: 0.52 -> 0.65, x: 0 -> 0.56 — tránh hoàn toàn nhà gỗ & nhà kính bên phải)
        if (!prefersReduced) {
          const leftSlices = 14;
          const leftY0 = 0.52;
          const leftY1 = 0.65;
          const leftXMax = 0.56;
          for (let i = 0; i < leftSlices; i++) {
            const f0 = i / leftSlices;
            const f1 = (i + 1) / leftSlices;
            const ny0 = leftY0 + (leftY1 - leftY0) * f0;
            const ny1 = leftY0 + (leftY1 - leftY0) * f1;
            const sy = ny0 * ih;
            const sh = (ny1 - ny0) * ih + 1;
            const dy = py(ny0);
            const dh = (ny1 - ny0) * drawH + 1;

            const env = Math.sin(f0 * Math.PI * 0.5); // Mềm dần từ đường chân đồi
            const shift =
              (2.2 * env * windGust) *
              Math.sin(t * 1.75 - ny0 * 24) +
              (0.9 * env) * Math.sin(t * 2.8 - ny0 * 38);

            ctx.drawImage(
              img,
              0,
              sy,
              iw * leftXMax,
              sh,
              offsetX + shift,
              dy,
              drawW * leftXMax,
              dh
            );
          }

          // Vùng B: Toàn bộ tiền cảnh đồng cỏ & ruộng rau bậc thang (y: 0.65 -> 1.00 — 100% cây cỏ)
          const frontSlices = 28;
          const frontY0 = 0.65;
          const frontY1 = 1.0;
          for (let i = 0; i < frontSlices; i++) {
            const f0 = i / frontSlices;
            const f1 = (i + 1) / frontSlices;
            const ny0 = frontY0 + (frontY1 - frontY0) * f0;
            const ny1 = frontY0 + (frontY1 - frontY0) * f1;
            const sy = ny0 * ih;
            const sh = (ny1 - ny0) * ih + 1;
            const dy = py(ny0);
            const dh = (ny1 - ny0) * drawH + 1;

            // Độ lắc tăng tự nhiên từ xa đến gần tiền cảnh
            const depthGain = 0.25 + 0.75 * f0;
            const shift =
              (4.2 * depthGain * windGust) *
              Math.sin(t * 1.9 - ny0 * 22) +
              (1.3 * depthGain) * Math.cos(t * 3.05 - ny0 * 34);

            // Mở rộng nhẹ 2 mép 10px để không lộ khoảng trống ở biên màn hình khi lắc ngang
            ctx.drawImage(
              img,
              0,
              sy,
              iw,
              sh,
              offsetX - 10 + shift,
              dy,
              drawW + 20,
              dh
            );
          }

          // Dải ánh sáng gió lướt mềm từ trái sang phải trên mặt lá cỏ (tạo cảm giác gió thổi rạp mặt lúa)
          ctx.save();
          ctx.globalCompositeOperation = 'soft-light';
          for (let w = 0; w < 2; w++) {
            const sweepPos = ((t * (0.11 + w * 0.03) + w * 0.5) % 1.45) - 0.22;
            const gx = offsetX + sweepPos * drawW;
            const bandW = drawW * 0.28;
            const sheen = ctx.createLinearGradient(gx - bandW, py(0.56), gx + bandW, py(0.98));
            sheen.addColorStop(0, 'rgba(225, 255, 185, 0)');
            sheen.addColorStop(0.5, `rgba(240, 255, 195, ${0.18 * windGust})`);
            sheen.addColorStop(1, 'rgba(225, 255, 185, 0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(0, py(0.55), width, height - py(0.55));
          }
          ctx.restore();
        }

        // 3. Vẽ 3 cánh tua-bin gió xoay thuận chiều kim đồng hồ cùng chiều gió (trái -> phải)
        TURBINES.forEach((tb, idx) => {
          if (!prefersReduced) {
            // Chiều dương (+) = thuận chiều kim đồng hồ (khớp hoàn toàn gió thổi từ trái sang phải)
            angles[idx] += tb.baseSpeed * (0.68 + 0.52 * windGust) * dt;
          }
          drawTurbine(px(tb.nx), py(tb.ny), tb.radiusRatio * drawH, angles[idx], tb.haze);
        });

        // 4. Vài sợi gió nhẹ thanh mảnh bay ngang từ trái sang phải (mờ nhẹ tinh tế, không rối mắt)
        if (!prefersReduced) {
          ctx.save();
          ctx.lineCap = 'round';
          for (const rb of BREEZE_RIBBONS) {
            const headNorm = ((t * rb.speed + rb.xPhase) % 1.45) - 0.22;
            const tailNorm = headNorm - rb.length;
            const x1 = px(tailNorm);
            const x2 = px(headNorm);
            const baseY = py(rb.yNorm);

            // Độ trong suốt mềm mại vào/ra ở 2 biên
            const edgeFade = Math.sin(Math.min(1, Math.max(0, (headNorm + 0.2) / 1.4)) * Math.PI);
            const a = rb.alpha * edgeFade * windGust;
            if (a <= 0.01) continue;

            const grad = ctx.createLinearGradient(x1, baseY, x2, baseY);
            grad.addColorStop(0, 'rgba(255, 252, 238, 0)');
            grad.addColorStop(0.45, `rgba(255, 252, 238, ${a})`);
            grad.addColorStop(0.8, `rgba(255, 246, 210, ${a * 0.75})`);
            grad.addColorStop(1, 'rgba(255, 252, 238, 0)');

            ctx.strokeStyle = grad;
            ctx.lineWidth = rb.width;
            ctx.beginPath();
            const steps = 18;
            for (let s = 0; s <= steps; s++) {
              const p = s / steps;
              const sx = x1 + (x2 - x1) * p;
              const sy =
                baseY +
                Math.sin(p * Math.PI * rb.freq - t * 2.2) * rb.amp * Math.sin(p * Math.PI);
              if (s === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        // 5. Tia nắng mặt trời toán học hòa trộn quang học (screen) đặt đúng tâm bình minh thật (67.5% x 29%)
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const sunX = px(0.675);
        const sunY = py(0.29);
        const pulse = 1 + 0.04 * Math.sin(t * 1.1);
        const glowR = Math.min(width, height) * 0.34 * pulse;

        const glow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, glowR);
        glow.addColorStop(0, 'rgba(255, 244, 195, 0.58)');
        glow.addColorStop(0.32, 'rgba(255, 212, 114, 0.28)');
        glow.addColorStop(0.68, 'rgba(240, 174, 52, 0.09)');
        glow.addColorStop(1, 'rgba(240, 174, 52, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, glowR, 0, Math.PI * 2);
        ctx.fill();

        const beamCount = 14;
        for (let i = 0; i < beamCount; i++) {
          const angle = (i * Math.PI * 2) / beamCount + t * 0.07;
          const spread = 0.042 + 0.016 * Math.sin(t * 1.3 + i * 1.15);
          const reach = glowR * (0.85 + 0.2 * Math.sin(t * 1.45 + i * 0.9));
          const alpha = 0.09 + 0.055 * Math.cos(t * 1.1 - i * 0.75);

          const bGrad = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, reach);
          bGrad.addColorStop(0, `rgba(255, 234, 160, ${alpha * 1.6})`);
          bGrad.addColorStop(0.55, `rgba(255, 206, 98, ${alpha * 0.5})`);
          bGrad.addColorStop(1, 'rgba(255, 206, 98, 0)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.moveTo(sunX, sunY);
          ctx.arc(sunX, sunY, reach, angle - spread, angle + spread);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Phủ dịu cực nhẹ giúp hộp Đăng nhập kính mờ luôn nổi bật và rõ chữ
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.15,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      vignette.addColorStop(0, 'rgba(18, 40, 12, 0.16)');
      vignette.addColorStop(1, 'rgba(10, 24, 7, 0.30)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      ctx.restore();
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    img.onload = () => {
      if (prefersReduced) draw(performance.now());
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
      {/* Ảnh tĩnh hiển thị tức thì trong lúc Canvas đang khởi tạo */}
      <img
        src="/login-greenfarm-bg.jpg"
        alt="Nông trại sinh thái xanh GreenFarm"
        className="w-full h-full object-cover object-center"
      />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
