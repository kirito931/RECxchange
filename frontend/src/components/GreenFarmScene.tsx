import { useEffect, useRef } from 'react';

/**
 * Nền trang Đăng nhập chân thực:
 * - Ảnh chụp thực tế nông trại sinh thái xanh Việt Nam (đồng lúa/rau xanh, nhà nông trại & nhà kính, tua-bin gió trên đồi xa)
 * - Góc phải trên: hiệu ứng tia nắng mặt trời tính toán bằng lượng giác (sin/cos) hòa trộn quang học (mix-blend-screen) cực kỳ tự nhiên
 */
export function GreenFarmScene() {
  const sunCanvasRef = useRef<HTMLCanvasElement | null>(null);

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
      const width = canvas.clientWidth || 520;
      const height = canvas.clientHeight || 520;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Tâm nguồn sáng mặt trời trùng khít với ánh bình minh thực trong ảnh nền (67.5% ngang, 29% dọc)
      const cx = width * 0.675;
      const cy = height * 0.29;
      const t = prefersReduced ? 0 : (now - startTime) * 0.001;

      // 1. Quầng sáng bình minh tỏa mềm theo nhịp thở sin(t)
      const pulse = 1 + 0.04 * Math.sin(t * 1.1);
      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 240 * pulse);
      glow.addColorStop(0, 'rgba(255, 242, 185, 0.72)');
      glow.addColorStop(0.28, 'rgba(255, 210, 110, 0.36)');
      glow.addColorStop(0.62, 'rgba(240, 174, 52, 0.12)');
      glow.addColorStop(1, 'rgba(240, 174, 52, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 240 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // 2. Các chùm tia nắng quang học mềm (god-rays) xoay rất chậm theo lượng giác cos/sin
      const beamCount = 14;
      for (let i = 0; i < beamCount; i++) {
        const angle = (i * Math.PI * 2) / beamCount + t * 0.075;
        const spread = 0.045 + 0.018 * Math.sin(t * 1.3 + i * 1.15);
        const reach = 210 + 48 * Math.sin(t * 1.45 + i * 0.9);
        const alpha = 0.11 + 0.07 * Math.cos(t * 1.1 - i * 0.75);

        const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, reach);
        grad.addColorStop(0, `rgba(255, 232, 155, ${alpha * 1.65})`);
        grad.addColorStop(0.55, `rgba(255, 206, 98, ${alpha * 0.55})`);
        grad.addColorStop(1, 'rgba(255, 206, 98, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, reach, angle - spread, angle + spread);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Các tia sáng mảnh lấp lánh nhẹ quanh tâm mặt trời
      const rayCount = 20;
      for (let i = 0; i < rayCount; i++) {
        const theta = (i * Math.PI * 2) / rayCount - t * 0.06;
        const r1 = 22 + 5 * Math.sin(t * 1.8 + i);
        const r2 = r1 + 65 + 28 * Math.cos(t * 1.6 + i * 0.85);
        const x1 = cx + Math.cos(theta) * r1;
        const y1 = cy + Math.sin(theta) * r1;
        const x2 = cx + Math.cos(theta) * r2;
        const y2 = cy + Math.sin(theta) * r2;

        const lg = ctx.createLinearGradient(x1, y1, x2, y2);
        const a = 0.22 + 0.16 * Math.sin(t * 1.7 + i * 0.6);
        lg.addColorStop(0, `rgba(255, 245, 200, ${a})`);
        lg.addColorStop(1, 'rgba(255, 245, 200, 0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = i % 2 === 0 ? 1.8 : 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      ctx.restore();
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
      {/* Ảnh chụp nông trại xanh sinh thái chân thực */}
      <img
        src="/login-greenfarm-bg.jpg"
        alt="Nông trại sinh thái xanh GreenFarm"
        className="w-full h-full object-cover object-center scale-[1.01]"
      />

      {/* Lớp phủ dịu rất nhẹ ở giữa để hộp Đăng nhập nổi bật mà vẫn thấy trọn cảnh nông trại thật */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(20, 44, 14, 0.28) 0%, rgba(16, 36, 11, 0.14) 55%, rgba(12, 28, 9, 0.34) 100%)',
        }}
      />

      {/* Tia nắng mặt trời toán học hòa trộn quang học (screen) đặt trùng đúng tâm bình minh trong ảnh */}
      <canvas
        ref={sunCanvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen opacity-85"
      />
    </div>
  );
}
