import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cpu,
  FileCheck2,
  GitCompareArrows,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { DEMO_ACCOUNTS } from '../lib/auth';
import type { UserRole } from '../types/recx';

interface LandingPageProps {
  onGoToLogin: (role?: UserRole) => void;
}

const ROLE_ORDER: UserRole[] = [
  'nha_may',
  'don_vi_dang_ky',
  'kiem_toan_vien',
  'quan_tri',
];

const ROLE_TITLES: Record<UserRole, { title: string; badge: string }> = {
  nha_may: { title: 'Nhà máy xuất khẩu', badge: '100 kWp – 1 MWp' },
  don_vi_dang_ky: { title: 'Đơn vị đăng ký I-REC', badge: 'Đối tác hồ sơ' },
  kiem_toan_vien: { title: 'Kiểm toán viên & Nhãn hàng', badge: 'Chỉ đọc (Read-only)' },
  quan_tri: { title: 'Quản trị hệ thống', badge: 'Demo & Cấu hình' },
};

export function LandingPage({ onGoToLogin }: LandingPageProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('nha_may');
  const currentRoleInfo = DEMO_ACCOUNTS[selectedRole];

  return (
    <div className="min-h-screen bg-[#F9FAF4] text-[#1D251A] flex flex-col">
      {/* Thanh điều hướng trên cùng */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <img
              src="/greenfarm-logo.jpg"
              alt="GreenFarm Logo"
              className="w-9 h-9 rounded-full object-cover border border-[#8BB861]"
            />
            <div className="text-left leading-tight">
              <div className="text-[19px] font-bold tracking-tight text-[#2A581B]">
                REC<span className="text-[#E59A1A]">x</span>change
              </div>
              <div className="text-[10px] uppercase tracking-[0.08em] text-[#556250] font-medium">
                Đội GreenFarm · Sáng tạo Xanh 2026
              </div>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium text-[#556250]">
            <a href="#role-routing" className="hover:text-[#2A581B] transition-colors">
              Phân luồng vai trò
            </a>
            <a href="#architecture" className="hover:text-[#2A581B] transition-colors">
              Kiến trúc 4 lớp
            </a>
            <a href="#principles" className="hover:text-[#2A581B] transition-colors">
              4 Nguyên tắc định vị
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onGoToLogin(selectedRole)}
              className="px-4 py-2 text-[13px] font-semibold text-[#2A581B] bg-[#EEF4E4] hover:bg-[#DFECCB] border border-[#B8D496] rounded-[4px] cursor-pointer transition-colors"
            >
              Đăng nhập
            </button>
            <a
              href="#role-routing"
              className="px-4 py-2 text-[13px] font-semibold text-[#1D251A] bg-[#E59A1A] hover:bg-[#C8820E] border border-[#C8820E] rounded-[4px] inline-flex items-center gap-1.5 transition-colors"
            >
              Chọn vai trò
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* PHẦN 1: HERO ĐỊNH VỊ SẢN PHẨM */}
      <section className="recx-grid-light border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-6 py-14 lg:py-18 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#EEF4E4] border border-[#B8D496] rounded-[3px] text-[11.5px] font-semibold text-[#2A581B] uppercase tracking-[0.05em]">
              Nền tảng MRV Điện sạch · Hệ áp mái 100 kWp – 1 MWp
            </div>

            <h1 className="text-[34px] sm:text-[42px] font-bold tracking-tight text-[#1D251A] leading-[1.15]">
              Đo đúng, chứng minh đủ cho{' '}
              <span className="text-[#2A581B]">từng kWh điện sạch.</span>
            </h1>

            <p className="text-[15px] text-[#455240] leading-relaxed max-w-2xl">
              <strong>RECxchange</strong> giúp nhà máy xuất khẩu (dệt may, da giày, gỗ – nội thất,
              điện tử) tự động thu thập số liệu từ 3 nguồn độc lập, tách bạch phần điện tự dùng theo
              giờ để chống tính hai lần, lưu trữ chống sửa bằng chuỗi mã băm SHA-256 và lập sẵn bộ hồ
              sơ cho I-REC &amp; Báo cáo phát thải Scope 2.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#role-routing"
                className="px-5 py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-2 transition-colors"
              >
                Chọn vai trò &amp; Đăng nhập
                <ArrowRight className="w-4 h-4 text-[#F2A922]" />
              </a>
              <button
                onClick={() => onGoToLogin('kiem_toan_vien')}
                className="px-4 py-2.5 text-[13.5px] font-semibold bg-white hover:bg-[#EEF4E4] text-[#2A581B] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Lock className="w-4 h-4" />
                Vào chế độ Kiểm toán viên (Chỉ đọc)
              </button>
            </div>

            {/* 3 chỉ số nổi bật sắc nét */}
            <div className="grid grid-cols-3 gap-3 pt-3 max-w-xl">
              <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3">
                <div className="text-[18px] font-bold text-[#2A581B] tabular-nums">100 kWp – 1 MWp</div>
                <div className="text-[11px] text-[#556250] mt-0.5">Phân khúc nhà máy xuất khẩu</div>
              </div>
              <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3">
                <div className="text-[18px] font-bold text-[#2A581B] tabular-nums">3 nguồn độc lập</div>
                <div className="text-[11px] text-[#556250] mt-0.5">Inverter · Công tơ EVN · IoT</div>
              </div>
              <div className="bg-white border border-[#CFDABC] rounded-[4px] p-3">
                <div className="text-[18px] font-bold text-[#C8820E] tabular-nums">0,681 tCO₂/MWh</div>
                <div className="text-[11px] text-[#556250] mt-0.5">Hệ số lưới VN (2024) · Scope 2</div>
              </div>
            </div>
          </div>

          {/* Bảng sơ đồ vận hành trực quan bên phải */}
          <div className="lg:col-span-5 bg-[#265018] text-white border border-[#1B3C10] rounded-[6px] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#3A6D26] pb-3">
              <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#F2A922]">
                Chuỗi kiểm chứng theo giờ
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 bg-[#1B3A10] border border-[#457832] rounded-[3px] text-[#C8DFB3]">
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
                  <div>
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

      {/* PHẦN 2: PHÂN LUỒNG 4 VAI TRÒ TƯƠNG TÁC (DROPDOWN + 4 THẺ CHỌN) */}
      <section id="role-routing" className="py-14 bg-white border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5ECD9] pb-5">
            <div className="space-y-1">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#2A581B]">
                Phân luồng truy cập theo đối tượng
              </div>
              <h2 className="text-[24px] font-bold text-[#1D251A]">
                Bạn đang truy cập RECxchange với vai trò nào?
              </h2>
              <p className="text-[13.5px] text-[#556250]">
                Chọn đúng vai trò của bạn để hệ thống điều hướng sang trang Đăng nhập với quyền hạn và dữ liệu phù hợp.
              </p>
            </div>

            {/* Dropdown chọn nhanh vai trò */}
            <div className="w-full sm:w-80">
              <label className="block text-[11.5px] font-semibold text-[#556250] mb-1">
                Chọn nhanh vai trò của bạn:
              </label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                className="w-full px-3 py-2.5 text-[13.5px] font-semibold bg-[#FAFBF5] text-[#1D251A] border-2 border-[#2A581B] rounded-[4px] focus:outline-none focus:border-[#E59A1A] cursor-pointer"
              >
                {ROLE_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_TITLES[r].title} ({ROLE_TITLES[r].badge})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 4 thẻ vai trò đồng bộ với Dropdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {ROLE_ORDER.map((r) => {
              const acc = DEMO_ACCOUNTS[r];
              const meta = ROLE_TITLES[r];
              const active = selectedRole === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRole(r)}
                  className={`text-left p-4 rounded-[4px] border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-[#EEF4E4] border-[#2A581B] border-t-[3px] border-t-[#E59A1A]'
                      : 'bg-[#FAFBF5] hover:bg-[#F3F7EC] border-[#CFDABC]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-mono font-semibold px-2 py-0.5 rounded-[2px] bg-white border border-[#CFDABC] text-[#2A581B]">
                        {meta.badge}
                      </span>
                      {active && <CheckCircle2 className="w-4 h-4 text-[#2A581B] shrink-0" />}
                    </div>
                    <h3 className="text-[15px] font-bold text-[#1D251A]">{meta.title}</h3>
                    <p className="text-[12px] text-[#556250] leading-relaxed">{acc.tagline}</p>
                  </div>

                  <ul className="space-y-1 border-t border-[#D8E2C8] pt-2.5 text-[11.5px] text-[#354430]">
                    {acc.permissions.map((perm, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-[#68A82E] font-bold mt-0.5">•</span>
                        <span>{perm}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {/* Thanh hành động điều hướng sang Login Page */}
          <div className="bg-[#265018] text-white rounded-[4px] p-5 flex flex-wrap items-center justify-between gap-4 border border-[#1B3C10]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[4px] bg-[#3A6D26] border border-[#568F3F] flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5 text-[#F2A922]" />
              </div>
              <div>
                <div className="text-[14.5px] font-bold">
                  Vai trò đang chọn: {ROLE_TITLES[selectedRole].title}
                </div>
                <div className="text-[12px] text-[#C8DFB3]">
                  {currentRoleInfo.organization} · Có sẵn tài khoản mẫu để trải nghiệm ngay tại trang Đăng nhập
                </div>
              </div>
            </div>

            <button
              onClick={() => onGoToLogin(selectedRole)}
              className="px-5 py-2.5 text-[13.5px] font-bold bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] rounded-[4px] inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              Tiếp tục sang trang Đăng nhập
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* PHẦN 3: KIẾN TRÚC 4 LỚP & 4 NGUYÊN TẮC ĐỊNH VỊ */}
      <section id="architecture" className="py-12 bg-[#F9FAF4] border-b border-[#CFDABC]">
        <div className="max-w-6xl mx-auto px-6 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
                  className="bg-white border border-[#CFDABC] rounded-[4px] p-4 space-y-2"
                >
                  <Icon className="w-5 h-5 text-[#2A581B]" />
                  <h3 className="text-[14px] font-bold text-[#1D251A]">{card.title}</h3>
                  <p className="text-[12px] text-[#556250] leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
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
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-[12px]">
          <div className="flex items-center gap-2.5">
            <img
              src="/greenfarm-logo.jpg"
              alt="GreenFarm"
              className="w-7 h-7 rounded-full bg-white border border-[#8BB861]"
            />
            <span>
              <strong className="text-white">RECxchange</strong> · Đội GreenFarm — Dự thi Sáng tạo Xanh 2026
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span>Đo đúng, chứng minh đủ cho từng kWh điện sạch.</span>
            <button
              onClick={() => onGoToLogin(selectedRole)}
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
