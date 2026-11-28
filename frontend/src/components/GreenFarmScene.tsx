import { useEffect, useRef } from 'react';

interface TurbineSpec {
  nx: number;
  ny: number;
  radiusRatio: number;
  baseSpeed: number;
  phase: number;
  haze: number;
}

interface DriftingLeaf {
  // Góc tỏa từ thung lũng xa (x: 0.20..0.80) hướng về phía tiền cảnh
  originX: number;
  spreadX: number;
  startY: number;
  phase: number;
  speed: number;
  size: number;
  tumbleSpeed: number;
  tumblePhase: number;
  kind: 'leaf' | 'pollen';
  color: string;
}

interface DepthBreeze {
  originX: number;
  spreadX: number;
  phase: number;
  speed: number;
  alpha: number;
  sway: number;
}

// Tọa độ tâm trục chính xác đã đo trên ảnh 1376x768 (khớp từng pixel theo phép chiếu object-cover)
const TURBINES: TurbineSpec[] = [
  { nx: 0.1279, ny: 0.281, radiusRatio: 0.068, baseSpeed: 0.62, phase: 0.15, haze: 0.12 },
  { nx: 0.2558, ny: 0.3075, radiusRatio: 0.056, baseSpeed: 0.54, phase: 1.38, haze: 0.26 },
  { nx: 0.3372, ny: 0.3278, radiusRatio: 0.044, baseSpeed: 0.47, phase: 2.55, haze: 0.4 },
];

// Các luồng gió tỏa theo chiều sâu phối cảnh từ thung lũng xa tiến dần về phía người xem
const DEPTH_BREEZES: DepthBreeze[] = [
  { originX: 0.34, spreadX: -0.34, phase: 0.05, speed: 0.16, alpha: 0.17, sway: 14 },
  { originX: 0.44, spreadX: -0.18, phase: 0.38, speed: 0.18, alpha: 0.15, sway: 12 },
  { originX: 0.54, spreadX: 0.16, phase: 0.66, speed: 0.17, alpha: 0.16, sway: 13 },
  { originX: 0.64, spreadX: 0.32, phase: 0.22, speed: 0.15, alpha: 0.15, sway: 15 },
  { originX: 0.24, spreadX: -0.22, phase: 0.82, speed: 0.16, alpha: 0.14, sway: 11 },
];

// Lá cây & hạt phấn nắng bay nhẹ từ xa vô gần theo chiều gió (nhỏ mờ ở xa -> rõ dần khi tiến gần)
const LEAF_COLORS = ['#4A8724', '#65A32E', '#7AB838', '#3B721B', '#8BC646'];
const DRIFTING_ITEMS: DriftingLeaf[] = Array.from({ length: 24 }, (_, i) => {
  const isLeaf = i % 3 !== 0; // 16 lá xanh tự nhiên + 8 hạt phấn nắng nhẹ
  const seed = (i * 0.61803398875) % 1;
  const seed2 = ((i * 1.3247179572) % 1);
  return {
    originX: 0.18 + seed * 0.66,
    spreadX: (seed - 0.48) * 0.92 + (seed2 - 0.5) * 0.18,
    startY: 0.44 + (seed2 * 0.14),
    phase: (i / 24 + seed2 * 0.25) % 1,
    speed: isLeaf ? 0.085 + (i % 5) * 0.015 : 0.105 + (i % 4) * 0.018,
    size: isLeaf ? 4.2 + (i % 4) * 1.3 : 1.7 + (i % 3) * 0.6,
    tumbleSpeed: 1.4 + (i % 5) * 0.45,
    tumblePhase: i * 1.3,
    kind: isLeaf ? 'leaf' : 'pollen',
    color: LEAF_COLORS[i % LEAF_COLORS.length],
  };
});

// Ngọn cỏ tiền cảnh mềm mại dọc sát mép dưới (đung đưa đón luồng gió từ xa vô gần)
const FOREGROUND_GRASS = Array.from({ length: 58 }, (_, i) => {
  const f = i / 57;
  const jitter = Math.sin(i * 12.9898) * 0.5;
  return {
    nx: Math.min(0.995, Math.max(0.005, f + jitter * 0.012)),
    heightRatio: 0.032 + ((i * 7) % 5) * 0.011,
    leanBase: ((i % 7) - 3) * 0.06,
    phase: i * 0.42,
    shade: i % 3 === 0 ? '#245114' : i % 3 === 1 ? '#366E1E' : '#4C8B28',
  };
});

/**
 * Nền ảnh chụp thực tế nông trại sinh thái GreenFarm (giữ nguyên 100% độ sắc nét ảnh gốc):
 * - 3 cối xoay gió xoay mượt thuận chiều gió, phản ứng nhẹ theo từng đợt gió
 * - Gió thổi theo chiều sâu từ thung lũng xa vô gần: sóng ánh sáng lướt trên đồng cỏ, dải gió phối cảnh, lá cây bay nhẹ & ngọn cỏ tiền cảnh đung đưa theo hướng gió
 * - Tia nắng bình minh toán học (sin/cos) hòa trộn quang học đúng tâm mặt trời thật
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

      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(angle + (i * Math.PI * 2) / 3);

        const rootW = Math.max(1.1, radius * 0.036);
        const midW = Math.max(1.7, radius * 0.062);
        const tipW = Math.max(0.45, radius * 0.012);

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

        ctx.strokeStyle = `rgba(255, 246, 220, ${0.42 - haze * 0.22})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }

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

        // 1. Vẽ ảnh nền nông trại gốc 100% nguyên vẹn sắc nét (KHÔNG bóp méo hay cắt dải ảnh!)
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

        // Nhịp gió nhẹ thổi theo chiều sâu từ xa tiến về phía tiền cảnh
        const windGust = 0.68 + 0.24 * Math.sin(t * 0.5) + 0.12 * Math.sin(t * 1.1 + 1.2);

        // 2. Sóng ánh sáng gió lướt mềm từ thung lũng xa (y=0.48) tràn dần về phía tiền cảnh (y=1.0)
        if (!prefersReduced) {
          ctx.save();
          ctx.globalCompositeOperation = 'soft-light';
          for (let w = 0; w < 2; w++) {
            const p = (t * 0.14 + w * 0.5) % 1; // 0 (xa) -> 1 (gần)
            const depthP = p * p; // Gia tốc theo phối cảnh gần-xa
            const waveY = py(0.47 + depthP * 0.62);
            const bandH = drawH * (0.045 + depthP * 0.16);
            const fade = Math.sin(p * Math.PI);

            const sheen = ctx.createLinearGradient(0, waveY - bandH, 0, waveY + bandH);
            sheen.addColorStop(0, 'rgba(235, 255, 195, 0)');
            sheen.addColorStop(0.5, `rgba(242, 255, 200, ${0.22 * fade * windGust})`);
            sheen.addColorStop(1, 'rgba(235, 255, 195, 0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(0, Math.max(py(0.47), waveY - bandH), width, bandH * 2);
          }
          ctx.restore();
        }

        // 3. Vẽ 3 cánh tua-bin gió xoay chậm rãi, khớp hoàn toàn với cường độ gió
        TURBINES.forEach((tb, idx) => {
          if (!prefersReduced) {
            angles[idx] += tb.baseSpeed * (0.68 + 0.52 * windGust) * dt;
          }
          drawTurbine(px(tb.nx), py(tb.ny), tb.radiusRatio * drawH, angles[idx], tb.haze);
        });

        // 4. Các luồng gió mảnh tỏa theo phối cảnh từ xa vô gần
        if (!prefersReduced) {
          ctx.save();
          ctx.lineCap = 'round';
          for (const bz of DEPTH_BREEZES) {
            const pHead = (t * bz.speed + bz.phase) % 1;
            const pTail = Math.max(0, pHead - 0.24);
            const dTail = pTail * pTail;
            const dHead = pHead * pHead;

            const x1 = px(bz.originX + bz.spreadX * dTail);
            const y1 = py(0.46 + dTail * 0.58);
            const x2 = px(bz.originX + bz.spreadX * dHead);
            const y2 = py(0.46 + dHead * 0.58);

            const fade = Math.sin(pHead * Math.PI);
            const a = bz.alpha * fade * windGust;
            if (a <= 0.01) continue;

            const grad = ctx.createLinearGradient(x1, y1, x2, y2);
            grad.addColorStop(0, 'rgba(255, 252, 238, 0)');
            grad.addColorStop(0.55, `rgba(255, 252, 236, ${a})`);
            grad.addColorStop(1, 'rgba(255, 252, 238, 0)');

            ctx.strokeStyle = grad;
            ctx.lineWidth = 0.8 + dHead * 1.5;
            const ctrlX = (x1 + x2) * 0.5 + Math.sin(t * 1.8 + bz.phase * 6) * bz.sway * dHead;
            const ctrlY = (y1 + y2) * 0.5;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.quadraticCurveTo(ctrlX, ctrlY, x2, y2);
            ctx.stroke();
          }
          ctx.restore();

          // 5. Lá cây & hạt phấn nắng bay nhẹ từ xa vô gần theo đúng hướng gió
          for (const item of DRIFTING_ITEMS) {
            const p = (t * item.speed + item.phase) % 1; // 0 = ở xa, 1 = sát tiền cảnh
            const depth = p * p; // Tiến nhanh & lớn dần theo phối cảnh camera
            const swayX = Math.sin(t * 2.1 + item.tumblePhase) * (6 + 24 * depth);
            const swayY = Math.cos(t * 1.7 + item.tumblePhase) * (3 + 10 * depth);

            const lx = px(item.originX + item.spreadX * depth) + swayX;
            const ly = py(item.startY + depth * (1.06 - item.startY)) + swayY;

            const scale = 0.28 + depth * 1.25;
            const alpha = Math.sin(p * Math.PI) * (item.kind === 'leaf' ? 0.72 : 0.65);
            if (alpha <= 0.02) continue;

            ctx.save();
            ctx.translate(lx, ly);
            if (item.kind === 'leaf') {
              ctx.rotate(
                Math.sin(t * item.tumbleSpeed + item.tumblePhase) * 0.9 +
                  item.spreadX * 0.7
              );
              const flip = 0.45 + 0.55 * Math.abs(Math.cos(t * item.tumbleSpeed * 0.8 + item.tumblePhase));
              ctx.scale(scale, scale * flip);
              ctx.globalAlpha = alpha;

              // Hình chiếc lá mảnh tự nhiên có gân sáng
              ctx.fillStyle = item.color;
              ctx.beginPath();
              ctx.moveTo(-item.size, 0);
              ctx.quadraticCurveTo(0, -item.size * 0.55, item.size, 0);
              ctx.quadraticCurveTo(0, item.size * 0.55, -item.size, 0);
              ctx.closePath();
              ctx.fill();

              ctx.strokeStyle = 'rgba(230, 250, 185, 0.55)';
              ctx.lineWidth = 0.6;
              ctx.beginPath();
              ctx.moveTo(-item.size * 0.75, 0);
              ctx.lineTo(item.size * 0.75, 0);
              ctx.stroke();
            } else {
              // Hạt phấn nắng lấp lánh nhẹ trong luồng gió
              const r = item.size * scale;
              ctx.globalAlpha = alpha * 0.85;
              const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
              pg.addColorStop(0, 'rgba(255, 248, 200, 0.95)');
              pg.addColorStop(1, 'rgba(255, 240, 165, 0)');
              ctx.fillStyle = pg;
              ctx.beginPath();
              ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // 6. Các ngọn cỏ tiền cảnh rất mảnh dọc mép dưới đung đưa rạp nhẹ khi từng đợt gió tiến tới
          ctx.save();
          const frontWave = 0.5 + 0.5 * Math.sin(t * 1.45);
          for (const g of FOREGROUND_GRASS) {
            const bx = g.nx * width;
            const by = height + 4;
            const h = height * g.heightRatio;
            // Ngọn cỏ hơi rạp xuống & lắc nhẹ về phía trước theo từng đợt gió từ xa vô gần
            const sway =
              (Math.sin(t * 2.0 + g.phase) * 0.5 + 0.5) * 9 * windGust * (0.6 + 0.4 * frontWave);
            const tipX = bx + g.leanBase * h + (g.nx - 0.5) * 14 * frontWave + sway * 0.45;
            const tipY = by - h * (1 - 0.14 * frontWave * windGust);

            ctx.strokeStyle = g.shade;
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 2.0;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.quadraticCurveTo(bx + (tipX - bx) * 0.35, by - h * 0.58, tipX, tipY);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 7. Tia nắng mặt trời toán học hòa trộn quang học (screen) đặt đúng tâm bình minh (67.5% x 29%)
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const sunX = px(0.675);
        const sunY = py(0.29);
        const pulse = 1 + 0.04 * Math.sin(t * 1.1);
        const glowR = Math.min(width, height) * 0.34 * pulse;

        const glow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, glowR);
        glow.addColorStop(0, 'rgba(255, 244, 195, 0.56)');
        glow.addColorStop(0.32, 'rgba(255, 212, 114, 0.26)');
        glow.addColorStop(0.68, 'rgba(240, 174, 52, 0.08)');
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
          const alpha = 0.085 + 0.05 * Math.cos(t * 1.1 - i * 0.75);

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

      // Phủ dịu cực nhẹ giúp hộp Đăng nhập kính mờ nổi bật và sắc nét
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.15,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      vignette.addColorStop(0, 'rgba(18, 40, 12, 0.15)');
      vignette.addColorStop(1, 'rgba(10, 24, 7, 0.28)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      ctx.restore();
      if (!prefersReduced && !document.hidden) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!prefersReduced && !rafId) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };

    img.onload = () => {
      if (prefersReduced || document.hidden) draw(performance.now());
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!document.hidden) {
      rafId = window.requestAnimationFrame(draw);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
      <img
        src="/login-greenfarm-bg.jpg"
        alt="Nông trại sinh thái xanh GreenFarm"
        className="w-full h-full object-cover object-center"
      />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
