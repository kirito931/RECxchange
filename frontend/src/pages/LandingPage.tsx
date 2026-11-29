import {
  ArrowRight,
  Building2,
  Cpu,
  FileCheck2,
  GitCompareArrows,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useI18n } from '../lib/i18n';

interface LandingPageProps {
  onGoToLogin: () => void;
}

export function LandingPage({ onGoToLogin }: LandingPageProps) {
  const { lang, t } = useI18n();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
      <div className="fixed inset-0 z-0 pointer-events-none select-none will-change-transform">
        <img
          src="/hero-solar-factory.jpg"
          alt={t(
            'Hệ thống điện mặt trời áp mái nhà máy xuất khẩu',
            'Export factory rooftop solar installation'
          )}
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
                  {t('GreenFarm · Sáng tạo Xanh 2026', 'GreenFarm · Green Innovation 2026')}
                </div>
              </div>
            </button>

            <nav className="hidden lg:flex items-center gap-6 h-full text-[13px] font-medium text-[#22341D]">
              {[
                { id: 'architecture', label: t('4 lớp kiểm soát', '4 Control Layers') },
                { id: 'audiences', label: t('4 vai trò', '4 Roles') },
                { id: 'principles', label: t('Phạm vi', 'Scope') },
              ].map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => handleNavClick(e, item.id)}
                  className="group relative h-full inline-flex items-center px-1 hover:text-[#2A581B] transition-colors"
                >
                  <span>{item.label}</span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 h-[2.5px] rounded-full bg-[#7AB842] transition-all duration-200 ease-out origin-center scale-x-0 opacity-0 group-hover:scale-x-100 group-hover:opacity-100 ${
                      isScrolled ? 'bottom-[3px]' : 'bottom-0'
                    }`}
                  />
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <LanguageSwitcher variant={isScrolled ? 'glass' : 'default'} compact />
              <button
                type="button"
                onClick={onGoToLogin}
                className={`text-[13px] font-semibold text-[#1D251A] bg-[#E59A1A] hover:bg-[#C8820E] border border-[#C8820E]/70 inline-flex items-center gap-1.5 cursor-pointer transition-all duration-300 shrink-0 ${
                  isScrolled ? 'px-4 py-1.5 rounded-full shadow-xs' : 'px-3.5 sm:px-4 py-2 rounded-[6px]'
                }`}
              >
                {t('Đăng nhập', 'Sign in')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>
      </div>

      <main className="relative z-10 flex-1">
        <section className="pt-26 sm:pt-30 pb-14 sm:pb-18">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 xl:grid-cols-12 gap-8 xl:gap-10 items-center">
            <div className="xl:col-span-7 space-y-5 min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/85 backdrop-blur-sm border border-[#B8D496] rounded-full text-[11px] font-semibold text-[#2A581B] uppercase tracking-[0.05em] shadow-xs">
                {t(
                  'MRV Điện sạch · Áp mái 100 kWp – 1 MWp',
                  'Clean Power MRV · Rooftop 100 kWp – 1 MWp'
                )}
              </div>

              <h1 className="text-[32px] sm:text-[40px] xl:text-[46px] font-bold tracking-tight text-[#142211] leading-[1.14]">
                {lang === 'en' ? (
                  <>
                    Measure accurately, prove{' '}
                    <span className="text-[#2A581B]">every clean kWh.</span>
                  </>
                ) : (
                  <>
                    Đo đúng, chứng minh đủ cho{' '}
                    <span className="text-[#2A581B]">từng kWh điện sạch.</span>
                  </>
                )}
              </h1>

              <p className="text-[14.5px] sm:text-[15.5px] text-[#283823] leading-relaxed max-w-xl font-medium">
                {t(
                  'Đối chiếu 3 nguồn đo theo giờ · Lưu trữ chuỗi băm SHA-256 · Xuất hồ sơ I-REC và Scope 2 cho nhà máy xuất khẩu.',
                  'Hourly 3-source reconciliation · SHA-256 hash-chained ledger · Ready-to-audit I-REC and Scope 2 dossiers for export factories.'
                )}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="px-5 py-2.5 text-[13.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[8px] shadow-md shadow-[#2A581B]/25 inline-flex items-center gap-2 cursor-pointer transition-all"
                >
                  {t('Đăng nhập hệ thống', 'Open platform')}
                  <ArrowRight className="w-4 h-4 text-[#F2A922]" />
                </button>
                <a
                  href="#architecture"
                  onClick={(e) => handleNavClick(e, 'architecture')}
                  className="px-4 py-2.5 text-[13.5px] font-semibold bg-white/82 hover:bg-white text-[#2A581B] border border-white/80 backdrop-blur-sm rounded-[8px] inline-flex items-center gap-2 shadow-xs transition-colors"
                >
                  {t('Quy trình 4 lớp', '4-layer workflow')}
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 max-w-[600px]">
                <div className="bg-white/82 backdrop-blur-md border border-white/75 shadow-sm rounded-[8px] p-3.5">
                  <div className="text-[15.5px] sm:text-[16px] font-bold text-[#2A581B] tabular-nums whitespace-nowrap">
                    100 kWp – 1 MWp
                  </div>
                  <div className="text-[11px] text-[#455540] mt-0.5">
                    {t('Nhà máy xuất khẩu', 'Export factories')}
                  </div>
                </div>
                <div className="bg-white/82 backdrop-blur-md border border-white/75 shadow-sm rounded-[8px] p-3.5">
                  <div className="text-[15.5px] sm:text-[16px] font-bold text-[#2A581B] tabular-nums whitespace-nowrap">
                    {t('3 nguồn độc lập', '3 independent sources')}
                  </div>
                  <div className="text-[11px] text-[#455540] mt-0.5">Inverter · EVN · IoT</div>
                </div>
                <div className="bg-white/82 backdrop-blur-md border border-white/75 shadow-sm rounded-[8px] p-3.5">
                  <div className="text-[15.5px] sm:text-[16px] font-bold text-[#C8820E] tabular-nums whitespace-nowrap">
                    {lang === 'en' ? '0.681 tCO₂/MWh' : '0,681 tCO₂/MWh'}
                  </div>
                  <div className="text-[11px] text-[#455540] mt-0.5">
                    {t('Hệ số lưới VN 2024', 'VN Grid Factor 2024')}
                  </div>
                </div>
              </div>
            </div>

            <div className="xl:col-span-5 bg-[#1D4012]/90 backdrop-blur-md text-white border border-white/15 rounded-[12px] p-5 space-y-3.5 min-w-0 shadow-[0_18px_48px_rgba(18,42,11,0.28)]">
              <div className="flex items-center justify-between pb-1 gap-2">
                <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#F2A922]">
                  {t('Chuỗi kiểm chứng theo giờ', 'Hourly verification pipeline')}
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 bg-[#132C0B]/80 border border-white/15 rounded-[4px] text-[#C8DFB3] shrink-0">
                  TRL 4 · MRV
                </span>
              </div>

              <div className="space-y-2 text-[12.5px]">
                {[
                  {
                    num: '01',
                    title: t('Thu thập 3 nguồn độc lập', '3-source metering'),
                    desc: t(
                      'Inverter · Công tơ EVN · IoT ESP32-S3 ký ECDSA P-256.',
                      'Inverter · EVN utility meter · ESP32-S3 IoT with ECDSA P-256.'
                    ),
                  },
                  {
                    num: '02',
                    title: t('Đối chiếu 4 bước theo giờ', '4-step hourly reconciliation'),
                    desc: t(
                      'Tự dùng = Tổng phát − Bán lưới · Gắn cờ khi lệch > 5%.',
                      'Self-use = Generation − Export · Flags variance > 5%.'
                    ),
                  },
                  {
                    num: '03',
                    title: t('Lưu trữ nối chuỗi SHA-256', 'SHA-256 hash-chained ledger'),
                    desc: t(
                      'Chỉ ghi thêm (append-only) · Sửa 1 bản ghi sẽ khóa hồ sơ.',
                      'Append-only ledger · Any record edit automatically locks export.'
                    ),
                  },
                  {
                    num: '04',
                    title: t('Hồ sơ I-REC & Scope 2', 'I-REC & Scope 2 dossier'),
                    desc: t(
                      '6 giấy tờ I-REC · GHG Protocol · Link kiểm toán chỉ đọc.',
                      '6 I-REC forms · GHG Protocol · Read-only audit portal.'
                    ),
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

        <section id="architecture" className="py-10 sm:py-12">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <h2 className="text-[21px] sm:text-[24px] font-bold text-[#142211]">
              {t('4 lớp kiểm soát chất lượng dữ liệu', '4 data quality control layers')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  icon: Cpu,
                  title: t('IoT ký số tại điểm đo', 'Edge-signed IoT'),
                  desc: t(
                    'ESP32-S3 + RS485 ký ECDSA P-256, lắp độc lập sau công tơ EVN.',
                    'ESP32-S3 + RS485 signing ECDSA P-256 at the utility tie-in.'
                  ),
                },
                {
                  icon: GitCompareArrows,
                  title: t('Đối chiếu theo giờ', 'Hourly reconciliation'),
                  desc: t(
                    'Lệch IoT > 5% tự gắn cờ · Đối chiếu biên bản EVN < 2%.',
                    'Flags IoT variance > 5% · Matches EVN settlement within 2%.'
                  ),
                },
                {
                  icon: ShieldCheck,
                  title: t('Chuỗi băm SHA-256', 'SHA-256 hash chain'),
                  desc: t(
                    'Append-Only trên Supabase · Chốt mã băm ngoài hệ thống.',
                    'Append-only storage on Supabase · External periodic hash anchoring.'
                  ),
                },
                {
                  icon: FileCheck2,
                  title: t('Hồ sơ I-REC & Scope 2', 'I-REC & Scope 2 dossier'),
                  desc: t(
                    'Tách riêng điện mua lưới (Scope 2) và điện mặt trời tự dùng.',
                    'Separates grid-purchased power (Scope 2) from on-site solar.'
                  ),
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

        <section id="audiences" className="py-10 sm:py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[21px] sm:text-[24px] font-bold text-[#142211]">
                {t('Phân quyền 4 nhóm người dùng', 'Role-based access (4 roles)')}
              </h2>
              <button
                type="button"
                onClick={onGoToLogin}
                className="px-4 py-2 text-[13px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[8px] inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                {t('Đăng nhập theo vai trò', 'Sign in by role')}
                <ArrowRight className="w-3.5 h-3.5 text-[#F2A922]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  badge: '100 kWp – 1 MWp',
                  title: t('Nhà máy xuất khẩu', 'Export factory'),
                  desc: t(
                    'Theo dõi sản lượng, nạp CSV, giải trình lệch nguồn và xuất hồ sơ.',
                    'Track hourly output, import CSV, resolve discrepancies, and export dossiers.'
                  ),
                },
                {
                  badge: t('Đối tác I-REC', 'I-REC Partner'),
                  title: t('Đơn vị đăng ký', 'Registrant'),
                  desc: t(
                    'Rà soát 6 giấy tờ I-REC, kiểm tra SHA-256 và cấp link xác minh.',
                    'Review 6 I-REC forms, verify SHA-256 integrity, and issue audit links.'
                  ),
                },
                {
                  badge: t('Chỉ đọc', 'Read-only'),
                  title: t('Kiểm toán & Nhãn hàng', 'Auditor & Brand'),
                  desc: t(
                    'Chỉ xem dữ liệu, kiểm tra chuỗi băm và tải báo cáo Scope 2.',
                    'View-only access to verify hash chain and download Scope 2 reports.'
                  ),
                },
                {
                  badge: t('Kỹ thuật', 'Engineering'),
                  title: t('Quản trị hệ thống', 'System Admin'),
                  desc: t(
                    'Cấu hình ngưỡng lệch, quản trị IoT và chạy bài thử 20–10–10.',
                    'Configure thresholds, manage IoT gateways, and run 20–10–10 tests.'
                  ),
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
                {t('Phạm vi hệ thống', 'System scope')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[12px]">
                {[
                  t(
                    'Không cấp chứng chỉ — chỉ lập hồ sơ bằng chứng.',
                    'Evidence preparation only — does not act as a certificate registry.'
                  ),
                  t(
                    'Không tạo token, không giao dịch bản ghi.',
                    'No tokens and no record trading.'
                  ),
                  t(
                    'Chỉ tính điện tự dùng đã đối chiếu theo giờ.',
                    'Counts only verified hourly on-site self-consumption.'
                  ),
                  t(
                    'Số chính thức từ công tơ EVN; IoT dùng để kiểm tra.',
                    'EVN utility meter is official; IoT serves as independent cross-check.'
                  ),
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

      <footer className="relative z-10 bg-[#1B3C10]/92 backdrop-blur-md text-[#C5DBB0] py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-[12px]">
          <div className="flex items-center gap-2.5">
            <img
              src="/greenfarm-logo.jpg"
              alt="GreenFarm"
              className="w-7 h-7 rounded-full bg-white border border-[#8BB861] shrink-0"
            />
            <span>
              <strong className="text-white">RECxchange</strong> ·{' '}
              {t('Đội GreenFarm — Sáng tạo Xanh 2026', 'Team GreenFarm — Green Innovation 2026')}
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToLogin}
            className="text-[#F2A922] font-semibold hover:underline cursor-pointer"
          >
            {t('Đăng nhập hệ thống →', 'Open platform →')}
          </button>
        </div>
      </footer>
    </div>
  );
}
