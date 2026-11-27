import {
  ArrowRight,
  Building2,
  Cpu,
  FileCheck2,
  GitCompareArrows,
  ShieldCheck,
} from 'lucide-react';

interface LandingPageProps {
  onGoToLogin: () => void;
}

export function LandingPage({ onGoToLogin }: LandingPageProps) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F9FAF4] text-[#1D251A] flex flex-col">
      {/* Header gọn gàng, 100% responsive trên Mobile, iPad và Desktop */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 cursor-pointer min-w-0"
          >
            <img
              src="/greenfarm-logo.jpg"
              alt="GreenFarm Logo"
              className="w-9 h-9 rounded-full object-cover border border-[#8BB861] shrink-0"
            />
            <div className="text-left leading-tight min-w-0">
              <div className="text-[18px] sm:text-[19px] font-bold tracking-tight text-[#2A581B]">
                REC<span className="text-[#E59A1A]">x</span>change
              </div>
              <div className="text-[10px] uppercase tracking-[0.06em] text-[#556250] font-medium truncate">
                Đội GreenFarm · Sáng tạo Xanh 2026
              </div>
            </div>
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-[#556250]">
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
            className="px-3.5 sm:px-4 py-2 text-[13px] font-semibold text-[#1D251A] bg-[#E59A1A] hover:bg-[#C8820E] border border-[#C8820E] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            Đăng nhập
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* PHẦN 1: HERO ĐỊNH VỊ (Responsive mượt trên Phone / iPad / Laptop) */}
      <section className="recx-grid-light border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 xl:py-18 grid grid-cols-1 xl:grid-cols-12 gap-8 xl:gap-10 items-center">
          <div className="xl:col-span-7 space-y-5 min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#EEF4E4] border border-[#B8D496] rounded-[3px] text-[11px] sm:text-[11.5px] font-semibold text-[#2A581B] uppercase tracking-[0.05em]">
              Nền tảng MRV Điện sạch · Hệ áp mái 100 kWp – 1 MWp
            </div>

            <h1 className="text-[30px] sm:text-[38px] xl:text-[42px] font-bold tracking-tight text-[#1D251A] leading-[1.16]">
              Đo đúng, chứng minh đủ cho{' '}
              <span className="text-[#2A581B]">từng kWh điện sạch.</span>
            </h1>

            <p className="text-[14px] sm:text-[15px] text-[#455240] leading-relaxed max-w-2xl">
              <strong>RECxchange</strong> giúp nhà máy xuất khẩu (dệt may, da giày, gỗ – nội thất,
              điện tử) tự động thu thập số liệu từ 3 nguồn độc lập, tách bạch phần điện tự dùng theo
              giờ để chống tính hai lần, lưu trữ chống sửa bằng chuỗi mã băm SHA-256 và lập sẵn bộ hồ
              sơ cho I-REC &amp; Báo cáo phát thải Scope 2.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onGoToLogin}
                className="px-5 py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                Đăng nhập hệ thống
                <ArrowRight className="w-4 h-4 text-[#F2A922]" />
              </button>
              <a
                href="#architecture"
                className="px-4 py-2.5 text-[13.5px] font-semibold bg-white hover:bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-2 transition-colors"
              >
                Xem quy trình 4 lớp
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 max-w-xl">
              <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3">
                <div className="text-[17px] font-bold text-[#2A581B] tabular-nums">100 kWp – 1 MWp</div>
                <div className="text-[11px] text-[#556250] mt-0.5">Phân khúc nhà máy xuất khẩu</div>
              </div>
              <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3">
                <div className="text-[17px] font-bold text-[#2A581B] tabular-nums">3 nguồn độc lập</div>
                <div className="text-[11px] text-[#556250] mt-0.5">Inverter · Công tơ EVN · IoT</div>
              </div>
              <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3">
                <div className="text-[17px] font-bold text-[#C8820E] tabular-nums">0,681 tCO₂/MWh</div>
                <div className="text-[11px] text-[#556250] mt-0.5">Hệ số lưới VN (2024) · Scope 2</div>
              </div>
            </div>
          </div>

          <div className="xl:col-span-5 bg-[#265018] text-white border border-[#1B3C10] rounded-[6px] p-5 space-y-4 min-w-0">
            <div className="flex items-center justify-between border-b border-[#3A6D26] pb-3 gap-2">
              <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#F2A922]">
                Chuỗi kiểm chứng theo giờ
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 bg-[#1B3A10] border border-[#457832] rounded-[3px] text-[#C8DFB3] shrink-0">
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
                  className="bg-[#1E4212] border border-[#376A24] rounded-[4px] p-3 flex items-start gap-3"
                >
                  <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-[#E59A1A] text-[#1D251A] rounded-[2px] shrink-0 mt-0.5">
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

      {/* PHẦN 2: KIẾN TRÚC 4 LỚP & ĐỐI TƯỢNG PHỤC VỤ (KHÔNG CÓ Ô CHỌN VAI TRÒ Ở ĐÂY) */}
      <section id="architecture" className="py-12 bg-white border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="space-y-1">
            <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#2A581B]">
              Kiến trúc nền tảng
            </div>
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#1D251A]">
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
                  className="bg-[#FAFBF5] border border-[#CFDABC] rounded-[4px] p-4 space-y-2"
                >
                  <Icon className="w-5 h-5 text-[#2A581B]" />
                  <h3 className="text-[14px] font-bold text-[#1D251A]">{card.title}</h3>
                  <p className="text-[12px] text-[#556250] leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PHẦN 3: 4 NHÓM NGƯỜI DÙNG & 4 NGUYÊN TẮC ĐỊNH VỊ */}
      <section id="audiences" className="py-12 bg-[#F9FAF4] border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#2A581B]">
                Phân quyền truy cập chặt chẽ
              </div>
              <h2 className="text-[22px] sm:text-[24px] font-bold text-[#1D251A]">
                Thiết kế chuyên biệt cho 4 nhóm người dùng trong chuỗi giá trị
              </h2>
            </div>
            <button
              type="button"
              onClick={onGoToLogin}
              className="px-4 py-2 text-[13px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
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
                className="bg-white border border-[#CFDABC] rounded-[4px] p-4 space-y-2"
              >
                <span className="inline-block text-[10.5px] font-mono font-semibold px-2 py-0.5 bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[2px]">
                  {item.badge}
                </span>
                <h3 className="text-[14.5px] font-bold text-[#1D251A]">{item.title}</h3>
                <p className="text-[12px] text-[#556250] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div
            id="principles"
            className="bg-white border border-[#CFDABC] border-l-[4px] border-l-[#2A581B] rounded-[4px] p-5"
          >
            <div className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.05em] text-[#2A581B] mb-3">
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
                  className="bg-[#EEF4E4] border border-[#CFDABC] rounded-[4px] p-3 text-[#263820] font-medium leading-snug"
                >
                  {p}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PHẦN 4: FOOTER */}
      <footer className="bg-[#204514] text-[#C5DBB0] py-6">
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
