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

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F9FAF4] text-[#1D251A] flex flex-col">
      {/* Header nổi: trên cùng liền mạch không lộ line chia, khi cuộn xuống hóa thành pill nổi bo nhẹ & trong suốt */}
      <div
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ease-out ${
          isScrolled ? 'px-3 sm:px-6 pt-3' : 'px-0 pt-0'
        }`}
      >
        <header
          className={`mx-auto transition-all duration-300 ease-out ${
            isScrolled
              ? 'max-w-5xl rounded-2xl bg-white/72 backdrop-blur-md shadow-[0_10px_32px_rgba(29,56,19,0.12)] border border-white/70 ring-1 ring-[#2A581B]/10 px-4 sm:px-5 h-14'
              : 'max-w-full rounded-none bg-[#F9FAF4]/75 backdrop-blur-sm border-b border-transparent px-4 sm:px-6 h-16'
          }`}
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
                <div className="text-[10px] uppercase tracking-[0.06em] text-[#455240] font-medium truncate">
                  Đội GreenFarm · Sáng tạo Xanh 2026
                </div>
              </div>
            </button>

            <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-[#354430]">
              <a href="#architecture" className="hover:text-[#2A581B] transition-colors">
                Kiến trúc 4 lớp
              </a>
              <a href="#audiences" className="hover:text-[#2A581B] transition-colors">
                Đối tượng phục vụ
              </a>
              <a href="#principles" className="hover:text-[#2A581B] transition-colors">
                4 Nguyên tắc định vị
              </a>
            </nav>

            <button
              type="button"
              onClick={onGoToLogin}
              className={`text-[13px] font-semibold text-[#1D251A] bg-[#E59A1A] hover:bg-[#C8820E] border border-[#C8820E]/70 inline-flex items-center gap-1.5 cursor-pointer transition-all duration-300 shrink-0 ${
                isScrolled ? 'px-3.5 py-1.5 rounded-xl shadow-xs' : 'px-3.5 sm:px-4 py-2 rounded-[6px]'
              }`}
            >
              Đăng nhập
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>
      </div>

      {/* PHẦN 1: HERO VỚI ẢNH NỀN NHÀ MÁY ĐIỆN MẶT TRỜI ÁP MÁI NỔI BẬT (KHÔNG LỘ LINE CHIA) */}
      <section className="relative pt-24 sm:pt-28 pb-16 sm:pb-22 overflow-hidden">
        {/* Ảnh nền điện mặt trời áp mái + lớp phủ sáng êm giúp nổi bật pin mặt trời & rõ chữ */}
        <div className="absolute inset-0 pointer-events-none select-none">
          <img
            src="/hero-solar-factory.jpg"
            alt="Hệ thống điện mặt trời áp mái nhà máy xuất khẩu"
            className="w-full h-full object-cover object-center scale-[1.01]"
          />
          {/* Phủ sáng nhẹ bên trái cho chữ sắc nét, để thoáng bên phải & phần dưới cho dàn pin áp mái nổi bật */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(102deg, rgba(249,250,244,0.93) 0%, rgba(249,250,244,0.82) 44%, rgba(249,250,244,0.36) 76%, rgba(30,66,18,0.28) 100%)',
            }}
          />
          {/* Lớp chuyển mờ mượt xuống nền phần kế tiếp — xóa hoàn toàn ranh giới line chia cứng */}
          <div
            className="absolute inset-x-0 bottom-0 h-28"
            style={{
              background:
                'linear-gradient(to bottom, rgba(249,250,244,0) 0%, rgba(249,250,244,0.75) 65%, #F9FAF4 100%)',
            }}
          />
          {/* Dải sóng xanh đặc trưng GreenFarm lướt nhẹ dưới chân dàn pin mặt trời */}
          <svg
            viewBox="0 0 1440 120"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="absolute bottom-0 inset-x-0 w-full h-16 sm:h-24 opacity-55"
            preserveAspectRatio="none"
          >
            <path
              d="M0 78 C 320 18, 680 124, 1060 66 C 1240 38, 1360 44, 1440 58 L 1440 120 L 0 120 Z"
              fill="url(#heroWaveGrad)"
            />
            <defs>
              <linearGradient id="heroWaveGrad" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#68A82E" stopOpacity="0.48" />
                <stop offset="50%" stopColor="#9FD366" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#2A581B" stopOpacity="0.42" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 xl:grid-cols-12 gap-8 xl:gap-10 items-center">
          <div className="xl:col-span-7 space-y-5 min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/85 backdrop-blur-xs border border-[#B8D496] rounded-full text-[11px] sm:text-[11.5px] font-semibold text-[#2A581B] uppercase tracking-[0.05em] shadow-xs">
              Nền tảng MRV Điện sạch · Hệ áp mái 100 kWp – 1 MWp
            </div>

            <h1 className="text-[30px] sm:text-[38px] xl:text-[44px] font-bold tracking-tight text-[#162313] leading-[1.15]">
              Đo đúng, chứng minh đủ cho{' '}
              <span className="text-[#2A581B]">từng kWh điện sạch.</span>
            </h1>

            <p className="text-[14px] sm:text-[15.5px] text-[#2F3E2A] leading-relaxed max-w-2xl font-normal">
              <strong>RECxchange</strong> giúp nhà máy xuất khẩu (dệt may, da giày, gỗ – nội thất,
              điện tử) tự động thu thập số liệu từ 3 nguồn độc lập, tách bạch phần điện tự dùng theo
              giờ để chống tính hai lần, lưu trữ chống sửa bằng chuỗi mã băm SHA-256 và lập sẵn bộ
              hồ sơ cho I-REC &amp; Báo cáo phát thải Scope 2.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onGoToLogin}
                className="px-5 py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[6px] shadow-md shadow-[#2A581B]/20 inline-flex items-center gap-2 cursor-pointer transition-all"
              >
                Đăng nhập hệ thống
                <ArrowRight className="w-4 h-4 text-[#F2A922]" />
              </button>
              <a
                href="#architecture"
                className="px-4 py-2.5 text-[13.5px] font-semibold bg-white/85 hover:bg-white text-[#2A581B] border border-[#CFDABC] backdrop-blur-xs rounded-[6px] inline-flex items-center gap-2 transition-colors"
              >
                Xem quy trình 4 lớp
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 max-w-xl">
              <div className="bg-white/88 backdrop-blur-sm border border-white/80 shadow-sm rounded-[6px] p-3.5">
                <div className="text-[17px] font-bold text-[#2A581B] tabular-nums">100 kWp – 1 MWp</div>
                <div className="text-[11px] text-[#4A5945] mt-0.5">Phân khúc nhà máy xuất khẩu</div>
              </div>
              <div className="bg-white/88 backdrop-blur-sm border border-white/80 shadow-sm rounded-[6px] p-3.5">
                <div className="text-[17px] font-bold text-[#2A581B] tabular-nums">3 nguồn độc lập</div>
                <div className="text-[11px] text-[#4A5945] mt-0.5">Inverter · Công tơ EVN · IoT</div>
              </div>
              <div className="bg-white/88 backdrop-blur-sm border border-white/80 shadow-sm rounded-[6px] p-3.5">
                <div className="text-[17px] font-bold text-[#C8820E] tabular-nums">0,681 tCO₂/MWh</div>
                <div className="text-[11px] text-[#4A5945] mt-0.5">Hệ số lưới VN (2024) · Scope 2</div>
              </div>
            </div>
          </div>

          <div className="xl:col-span-5 bg-[#204614]/92 backdrop-blur-md text-white border border-white/15 rounded-[10px] p-5 space-y-4 min-w-0 shadow-[0_18px_48px_rgba(18,42,11,0.28)]">
            <div className="flex items-center justify-between pb-2 gap-2">
              <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#F2A922]">
                Chuỗi kiểm chứng theo giờ
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 bg-[#15310D]/80 border border-white/15 rounded-[4px] text-[#C8DFB3] shrink-0">
                TRL 4 · MRV
              </span>
            </div>

            <div className="space-y-2.5 text-[12.5px]">
              {[
                {
                  num: '01',
                  title: 'Thu thập 3 nguồn độc lập',
                  desc: 'API Inverter (Tổng phát) · Công tơ EVN kiểm định (Bán/Mua lưới) · Bộ giám sát IoT ESP32 ký số ECDSA P-256.',
                },
                {
                  num: '02',
                  title: 'Đối chiếu 4 bước tự động',
                  desc: 'Tự dùng = Tổng phát − Bán lưới. Lệch IoT vs Công tơ > 5% tự gắn cờ, không đưa vào hồ sơ khi chưa giải trình.',
                },
                {
                  num: '03',
                  title: 'Kho chống sửa Append-Only',
                  desc: 'Nối chuỗi SHA-256 trên Supabase PostgreSQL. Sửa lén 1 chữ số lập tức khóa xuất hồ sơ & báo đỏ.',
                },
                {
                  num: '04',
                  title: 'Hồ sơ I-REC & Báo cáo Scope 2',
                  desc: 'Xuất bộ 6 giấy tờ I-REC, Scope 2 chuẩn GHG Protocol & đường dẫn chỉ đọc cho kiểm toán viên.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="bg-[#18380F]/85 hover:bg-[#1C4212] transition-colors rounded-[6px] p-3 flex items-start gap-3"
                >
                  <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-[#E59A1A] text-[#1D251A] rounded-[3px] shrink-0 mt-0.5">
                    {step.num}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-white">{step.title}</div>
                    <div className="text-[11.5px] text-[#C2DAB0] mt-0.5 leading-snug">
                      {step.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PHẦN 2: KIẾN TRÚC 4 LỚP — KHÔNG CÓ LINE CHIA CỨNG GIỮA CÁC SECTION */}
      <section
        id="architecture"
        className="py-14 sm:py-16"
        style={{
          background: 'linear-gradient(180deg, #F9FAF4 0%, #FFFFFF 18%, #FFFFFF 82%, #F6F8F0 100%)',
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="space-y-1">
            <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#2A581B]">
              Kiến trúc nền tảng
            </div>
            <h2 className="text-[22px] sm:text-[26px] font-bold text-[#1D251A]">
              4 lớp kiểm soát chất lượng bằng chứng điện sạch
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: Cpu,
                title: 'Bộ giám sát IoT tại điểm đấu nối',
                desc: 'ESP32-S3 + công tơ 2 chiều RS485, ký số ECDSA P-256 tại thiết bị, lắp phía sau công tơ điện lực.',
              },
              {
                icon: GitCompareArrows,
                title: 'Đối chiếu đa nguồn theo giờ',
                desc: 'Gắn cờ khi lệch > 5% giữa IoT và công tơ; đối chiếu biên bản chốt chỉ số điện lực mục tiêu < 2%.',
              },
              {
                icon: ShieldCheck,
                title: 'Kho chống sửa SHA-256',
                desc: 'Chỉ ghi thêm (Append-Only), nối chuỗi mã băm, gửi xác nhận ra ngoài mỗi giờ & cuối ngày.',
              },
              {
                icon: FileCheck2,
                title: 'Sẵn sàng I-REC & Scope 2',
                desc: 'Tách riêng điện mua lưới (Scope 2) và điện mặt trời tự dùng tại chỗ đúng GHG Protocol.',
              },
            ].map((card, i) => {
              const Icon = card.icon;
              return (
                <div
                  key={i}
                  className="bg-[#FAFBF5] hover:bg-[#F3F7EB] transition-colors rounded-[8px] p-5 space-y-2.5 shadow-[0_2px_12px_rgba(42,88,27,0.05)]"
                >
                  <div className="w-9 h-9 rounded-[6px] bg-[#E8F1DC] flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#2A581B]" />
                  </div>
                  <h3 className="text-[14.5px] font-bold text-[#1D251A]">{card.title}</h3>
                  <p className="text-[12.5px] text-[#556250] leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PHẦN 3: 4 NHÓM NGƯỜI DÙNG & 4 NGUYÊN TẮC ĐỊNH VỊ (LIỀN MẠCH, KHÔNG LINE CHIA) */}
      <section
        id="audiences"
        className="py-14 sm:py-16"
        style={{
          background: 'linear-gradient(180deg, #F6F8F0 0%, #F9FAF4 100%)',
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#2A581B]">
                Phân quyền truy cập chặt chẽ
              </div>
              <h2 className="text-[22px] sm:text-[26px] font-bold text-[#1D251A]">
                Thiết kế chuyên biệt cho 4 nhóm người dùng trong chuỗi giá trị
              </h2>
            </div>
            <button
              type="button"
              onClick={onGoToLogin}
              className="px-4 py-2 text-[13px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              Đăng nhập theo vai trò
              <ArrowRight className="w-3.5 h-3.5 text-[#F2A922]" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                badge: '100 kWp – 1 MWp',
                title: 'Nhà máy xuất khẩu',
                desc: 'Theo dõi điện tự dùng theo giờ, nhập số liệu công tơ, giải trình giờ lệch nguồn & xuất bộ hồ sơ nhanh chóng.',
              },
              {
                badge: 'Đối tác I-REC',
                title: 'Đơn vị đăng ký I-REC',
                desc: 'Tiếp nhận bộ 6 giấy tờ chuẩn hóa, kiểm tra chuỗi mã băm SHA-256 & cấp đường dẫn cho bên xác minh.',
              },
              {
                badge: 'Chỉ đọc (Read-only)',
                title: 'Kiểm toán viên & Nhãn hàng',
                desc: 'Truy cập chỉ đọc, tự chạy kiểm tra toàn vẹn chuỗi mã băm và tải báo cáo Scope 2 mà không cần bảng tính gửi tay.',
              },
              {
                badge: 'Vận hành hệ thống',
                title: 'Quản trị RECxchange',
                desc: 'Cấu hình ngưỡng đối chiếu, quản trị thiết bị IoT và chạy bài thử kiểm chứng chống sửa 20–10–10.',
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="bg-white rounded-[8px] p-5 space-y-2.5 shadow-[0_4px_18px_rgba(42,88,27,0.06)]"
              >
                <span className="inline-block text-[10.5px] font-mono font-semibold px-2 py-0.5 bg-[#EEF4E4] text-[#2A581B] rounded-[4px]">
                  {item.badge}
                </span>
                <h3 className="text-[14.5px] font-bold text-[#1D251A]">{item.title}</h3>
                <p className="text-[12.5px] text-[#556250] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div
            id="principles"
            className="bg-white rounded-[10px] p-6 shadow-[0_4px_24px_rgba(42,88,27,0.07)] border-l-[4px] border-l-[#2A581B]"
          >
            <div className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.05em] text-[#2A581B] mb-3.5">
              <Building2 className="w-4 h-4" />
              Bốn nguyên tắc định vị bắt buộc của RECxchange
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[12.5px]">
              {[
                'Không cấp hay xác nhận chứng chỉ — chỉ chuẩn bị bộ hồ sơ bằng chứng.',
                'Không tạo token, không mua bán bản ghi — dùng CSDL chống sửa thông thường.',
                'Chỉ đưa phần điện tự dùng đã đối chiếu vào hồ sơ — chống tính hai lần.',
                'Số liệu chính thức luôn lấy từ công tơ đã kiểm định — IoT là nguồn kiểm tra.',
              ].map((p, idx) => (
                <div
                  key={idx}
                  className="bg-[#EEF4E4]/75 rounded-[6px] p-3.5 text-[#263820] font-medium leading-snug"
                >
                  {p}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PHẦN 4: FOOTER */}
      <footer className="bg-[#204514] text-[#C5DBB0] py-7 mt-auto">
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
          <div className="flex flex-wrap items-center gap-4">
            <span>Đo đúng, chứng minh đủ cho từng kWh điện sạch.</span>
            <button
              type="button"
              onClick={onGoToLogin}
              className="text-[#F2A922] font-semibold hover:underline cursor-pointer"
            >
              Đăng nhập hệ thống →
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
