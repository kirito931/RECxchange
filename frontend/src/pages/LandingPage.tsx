import {
  ArrowRight,
  Building2,
  Cpu,
  FileCheck2,
  GitCompareArrows,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';

interface LandingPageProps {
  onGoToLogin: () => void;
}

export function LandingPage({ onGoToLogin }: LandingPageProps) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Dùng cuộn mượt gốc của trình duyệt (compositor thread, không xung đột rAF) — hết hoàn toàn khựng/lag ở khoảng cách gần
  function handleNavClick(e: React.MouseEvent<HTMLAnchorElement>, sectionId: string) {
    e.preventDefault();
    const el = document.getElementById(sectionId);
    if (!el) return;
    const headerOffset = 82;
    const targetY = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - headerOffset));
    window.scrollTo({ top: targetY, behavior: 'smooth' });
    window.history.replaceState(null, '', `#${sectionId}`);
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip relative text-[#1D251A] flex flex-col">
      {/* ẢNH NỀN SOLAR CỐ ĐỊNH TOÀN TRANG — ĐỒNG BỘ VỚI DASHBOARD */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none will-change-transform">
        <img
          src="/hero-solar-factory.jpg"
          alt="Hệ thống điện mặt trời áp mái nhà máy xuất khẩu"
          className="w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(108deg, rgba(249,250,244,0.88) 0%, rgba(249,250,244,0.74) 48%, rgba(249,250,244,0.46) 80%, rgba(30,66,18,0.28) 100%)',
          }}
        />
      </div>

      {/* Header: trên cùng hoàn toàn trong suốt hòa vào nền (không có đường line cắt ngang), cuộn xuống hóa Pill kính mờ */}
      <div
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ease-out ${
          isScrolled ? 'px-3 sm:px-6 pt-3' : 'px-0 pt-0'
        }`}
      >
        <header
          className={`mx-auto transition-all duration-300 ease-out ${
            isScrolled
              ? 'max-w-5xl rounded-full bg-white/42 backdrop-blur-xl backdrop-saturate-150 shadow-[0_10px_34px_rgba(24,52,15,0.14),inset_0_1px_0_rgba(255,255,255,0.75)] border border-white/60 px-4 sm:px-5 h-14'
              : 'max-w-full rounded-none bg-transparent border-transparent shadow-none px-4 sm:px-6 h-16'
          }`}
          style={
            !isScrolled
              ? {
                  background:
                    'linear-gradient(to bottom, rgba(249,250,244,0.52) 0%, rgba(249,250,244,0.16) 65%, rgba(249,250,244,0) 100%)',
                }
              : undefined
          }
        >
          <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex items-center gap-2.5 cursor-pointer min-w-0"
            >
              <img
                src="/greenfarm-logo.jpg"
                alt="GreenFarm Logo"
                className={`rounded-full object-cover border border-[#8BB861] shrink-0 transition-all duration-300 ${
                  isScrolled ? 'w-8 h-8' : 'w-9 h-9'
                }`}
              />
              <div className="text-left leading-tight min-w-0">
                <div
                  className={`font-bold tracking-tight text-[#2A581B] transition-all duration-300 ${
                    isScrolled ? 'text-[17px]' : 'text-[18px] sm:text-[19px]'
                  }`}
                >
                  REC<span className="text-[#E59A1A]">x</span>change
                </div>
                <div className="text-[10px] uppercase tracking-[0.06em] text-[#3B4B35] font-medium truncate">
                  GreenFarm · Sáng tạo Xanh 2026
                </div>
              </div>
            </button>

            <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-[#22341D]">
              <a
                href="#architecture"
                onClick={(e) => handleNavClick(e, 'architecture')}
                className="hover:text-[#2A581B] transition-colors"
              >
                4 lớp kiểm soát
              </a>
              <a
                href="#audiences"
                onClick={(e) => handleNavClick(e, 'audiences')}
                className="hover:text-[#2A581B] transition-colors"
              >
                4 vai trò
              </a>
              <a
                href="#principles"
                onClick={(e) => handleNavClick(e, 'principles')}
                className="hover:text-[#2A581B] transition-colors"
              >
                Định vị
              </a>
            </nav>

            <button
              type="button"
              onClick={onGoToLogin}
              className={`text-[13px] font-semibold text-[#1D251A] bg-[#E59A1A] hover:bg-[#C8820E] border border-[#C8820E]/70 inline-flex items-center gap-1.5 cursor-pointer transition-all duration-300 shrink-0 ${
                isScrolled ? 'px-4 py-1.5 rounded-full shadow-xs' : 'px-3.5 sm:px-4 py-2 rounded-[6px]'
              }`}
            >
              Đăng nhập
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>
      </div>

      {/* NỘI DUNG CHÍNH NỔI TRÊN NỀN SOLAR CỐ ĐỊNH — RÚT GỌN CÔ ĐỌNG, CHỈ GIỮ Ý CHÍNH */}
      <main className="relative z-10 flex-1">
        {/* HERO */}
        <section className="pt-26 sm:pt-30 pb-14 sm:pb-18">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 xl:grid-cols-12 gap-8 xl:gap-10 items-center">
            <div className="xl:col-span-7 space-y-5 min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/85 backdrop-blur-sm border border-[#B8D496] rounded-full text-[11px] font-semibold text-[#2A581B] uppercase tracking-[0.05em] shadow-xs">
                MRV Điện sạch · Áp mái 100 kWp – 1 MWp
              </div>

              <h1 className="text-[32px] sm:text-[40px] xl:text-[46px] font-bold tracking-tight text-[#142211] leading-[1.14]">
                Đo đúng, chứng minh đủ cho{' '}
                <span className="text-[#2A581B]">từng kWh điện sạch.</span>
              </h1>

              <p className="text-[14.5px] sm:text-[15.5px] text-[#283823] leading-relaxed max-w-xl font-medium">
                Thu thập 3 nguồn độc lập · Tách điện tự dùng theo giờ · Lưu trữ chống sửa SHA-256 ·
                Xuất sẵn hồ sơ I-REC &amp; Scope 2 cho nhà máy xuất khẩu.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="px-5 py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[8px] shadow-md shadow-[#2A581B]/25 inline-flex items-center gap-2 cursor-pointer transition-all"
                >
                  Đăng nhập hệ thống
                  <ArrowRight className="w-4 h-4 text-[#F2A922]" />
                </button>
                <a
                  href="#architecture"
                  onClick={(e) => handleNavClick(e, 'architecture')}
                  className="px-4 py-2.5 text-[13.5px] font-semibold bg-white/82 hover:bg-white text-[#2A581B] border border-white/80 backdrop-blur-sm rounded-[8px] inline-flex items-center gap-2 shadow-xs transition-colors"
                >
                  Quy trình 4 lớp
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 max-w-[600px]">
                <div className="bg-white/82 backdrop-blur-md border border-white/75 shadow-sm rounded-[8px] p-3.5">
                  <div className="text-[15.5px] sm:text-[16px] font-bold text-[#2A581B] tabular-nums whitespace-nowrap">
                    100 kWp – 1 MWp
                  </div>
                  <div className="text-[11px] text-[#455540] mt-0.5">Nhà máy xuất khẩu</div>
                </div>
                <div className="bg-white/82 backdrop-blur-md border border-white/75 shadow-sm rounded-[8px] p-3.5">
                  <div className="text-[15.5px] sm:text-[16px] font-bold text-[#2A581B] tabular-nums whitespace-nowrap">
                    3 nguồn độc lập
                  </div>
                  <div className="text-[11px] text-[#455540] mt-0.5">Inverter · EVN · IoT</div>
                </div>
                <div className="bg-white/82 backdrop-blur-md border border-white/75 shadow-sm rounded-[8px] p-3.5">
                  <div className="text-[15.5px] sm:text-[16px] font-bold text-[#C8820E] tabular-nums whitespace-nowrap">
                    0,681 tCO₂/MWh
                  </div>
                  <div className="text-[11px] text-[#455540] mt-0.5">Hệ số lưới VN 2024</div>
                </div>
              </div>
            </div>

            <div className="xl:col-span-5 bg-[#1D4012]/90 backdrop-blur-md text-white border border-white/15 rounded-[12px] p-5 space-y-3.5 min-w-0 shadow-[0_18px_48px_rgba(18,42,11,0.28)]">
              <div className="flex items-center justify-between pb-1 gap-2">
                <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#F2A922]">
                  Chuỗi kiểm chứng theo giờ
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 bg-[#132C0B]/80 border border-white/15 rounded-[4px] text-[#C8DFB3] shrink-0">
                  TRL 4 · MRV
                </span>
              </div>

              <div className="space-y-2 text-[12.5px]">
                {[
                  {
                    num: '01',
                    title: 'Thu thập 3 nguồn độc lập',
                    desc: 'Inverter · Công tơ EVN · IoT ESP32 ký số ECDSA P-256.',
                  },
                  {
                    num: '02',
                    title: 'Đối chiếu 4 bước tự động',
                    desc: 'Tự dùng = Tổng phát − Bán lưới · Tự gắn cờ khi lệch > 5%.',
                  },
                  {
                    num: '03',
                    title: 'Kho chống sửa SHA-256',
                    desc: 'Chỉ ghi thêm (Append-Only) · Sửa lén 1 số tự khóa hồ sơ.',
                  },
                  {
                    num: '04',
                    title: 'Hồ sơ I-REC & Scope 2',
                    desc: '6 giấy tờ I-REC · Chuẩn GHG Protocol · Link kiểm toán chỉ đọc.',
                  },
                ].map((step) => (
                  <div
                    key={step.num}
                    className="bg-[#16330D]/80 hover:bg-[#1C4212] transition-colors rounded-[7px] p-3 flex items-start gap-3"
                  >
                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-[#E59A1A] text-[#1D251A] rounded-[3px] shrink-0 mt-0.5">
                      {step.num}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-white">{step.title}</div>
                      <div className="text-[11.5px] text-[#C2DAB0] mt-0.5">{step.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* PHẦN 2: 4 LỚP KIỂM SOÁT — GỌN SẮC NÉT TRÊN NỀN SOLAR CỐ ĐỊNH */}
        <section id="architecture" className="py-10 sm:py-12">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <h2 className="text-[21px] sm:text-[24px] font-bold text-[#142211]">
              4 lớp kiểm soát chất lượng dữ liệu
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  icon: Cpu,
                  title: 'IoT ký số tại điểm đo',
                  desc: 'ESP32-S3 + RS485 ký ECDSA P-256, lắp độc lập sau công tơ EVN.',
                },
                {
                  icon: GitCompareArrows,
                  title: 'Đối chiếu theo giờ',
                  desc: 'Lệch IoT > 5% tự gắn cờ · Đối chiếu biên bản EVN < 2%.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Chuỗi băm SHA-256',
                  desc: 'Append-Only trên Supabase · Chốt mã băm ngoài hệ thống.',
                },
                {
                  icon: FileCheck2,
                  title: 'Hồ sơ I-REC & Scope 2',
                  desc: 'Tách riêng điện mua lưới (Scope 2) và điện mặt trời tự dùng.',
                },
              ].map((card, i) => {
                const Icon = card.icon;
                return (
                  <div
                    key={i}
                    className="bg-white/82 hover:bg-white/92 backdrop-blur-md transition-colors rounded-[10px] p-4.5 space-y-2 border border-white/70 shadow-[0_4px_18px_rgba(24,52,15,0.08)]"
                  >
                    <div className="w-8 h-8 rounded-[6px] bg-[#E8F1DC] flex items-center justify-center">
                      <Icon className="w-4.5 h-4.5 text-[#2A581B]" />
                    </div>
                    <h3 className="text-[14px] font-bold text-[#1D251A]">{card.title}</h3>
                    <p className="text-[12px] text-[#44543F] leading-relaxed">{card.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* PHẦN 3: 4 VAI TRÒ & 4 NGUYÊN TẮC ĐỊNH VỊ — TỐI GIẢN */}
        <section id="audiences" className="py-10 sm:py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[21px] sm:text-[24px] font-bold text-[#142211]">
                Phân quyền 4 nhóm người dùng
              </h2>
              <button
                type="button"
                onClick={onGoToLogin}
                className="px-4 py-2 text-[13px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[8px] inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                Đăng nhập theo vai trò
                <ArrowRight className="w-3.5 h-3.5 text-[#F2A922]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  badge: '100 kWp – 1 MWp',
                  title: 'Nhà máy xuất khẩu',
                  desc: 'Theo dõi sản lượng, nạp CSV, giải trình lệch nguồn & xuất hồ sơ.',
                },
                {
                  badge: 'Đối tác I-REC',
                  title: 'Đơn vị đăng ký',
                  desc: 'Rà soát 6 giấy tờ I-REC, kiểm tra SHA-256 & cấp link xác minh.',
                },
                {
                  badge: 'Read-only',
                  title: 'Kiểm toán & Nhãn hàng',
                  desc: 'Chỉ đọc tuyệt đối, kiểm chứng chuỗi băm & tải báo cáo Scope 2.',
                },
                {
                  badge: 'Kỹ thuật',
                  title: 'Quản trị hệ thống',
                  desc: 'Cấu hình ngưỡng, quản trị IoT & chạy bài thử chống sửa 20–10–10.',
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white/84 hover:bg-white/94 backdrop-blur-md transition-colors rounded-[10px] p-4.5 space-y-2 border border-white/75 shadow-[0_4px_18px_rgba(24,52,15,0.08)]"
                >
                  <span className="inline-block text-[10.5px] font-mono font-semibold px-2 py-0.5 bg-[#EEF4E4] text-[#2A581B] rounded-[4px]">
                    {item.badge}
                  </span>
                  <h3 className="text-[14px] font-bold text-[#1D251A]">{item.title}</h3>
                  <p className="text-[12px] text-[#44543F] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>

            <div
              id="principles"
              className="bg-white/86 backdrop-blur-md rounded-[12px] p-5 border border-white/80 border-l-[4px] border-l-[#2A581B] shadow-[0_6px_24px_rgba(24,52,15,0.10)]"
            >
              <div className="flex items-center gap-2 text-[12.5px] font-bold uppercase tracking-[0.05em] text-[#2A581B] mb-3">
                <Building2 className="w-4 h-4" />
                4 nguyên tắc định vị bắt buộc
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[12px]">
                {[
                  'Không cấp chứng chỉ — chỉ chuẩn bị hồ sơ bằng chứng.',
                  'Không tạo token, không mua bán bản ghi.',
                  'Chỉ tính điện tự dùng đã đối chiếu — chống tính hai lần.',
                  'Số chính thức từ công tơ EVN — IoT là nguồn kiểm tra.',
                ].map((p, idx) => (
                  <div
                    key={idx}
                    className="bg-[#EEF4E4]/85 rounded-[6px] p-3 text-[#22331C] font-medium leading-snug"
                  >
                    {p}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 bg-[#1B3C10]/92 backdrop-blur-md text-[#C5DBB0] py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-[12px]">
          <div className="flex items-center gap-2.5">
            <img
              src="/greenfarm-logo.jpg"
              alt="GreenFarm"
              className="w-7 h-7 rounded-full bg-white border border-[#8BB861] shrink-0"
            />
            <span>
              <strong className="text-white">RECxchange</strong> · Đội GreenFarm — Sáng tạo Xanh 2026
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToLogin}
            className="text-[#F2A922] font-semibold hover:underline cursor-pointer"
          >
            Đăng nhập hệ thống →
          </button>
        </div>
      </footer>
    </div>
  );
}
