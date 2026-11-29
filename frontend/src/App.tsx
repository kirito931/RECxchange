import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { IssueReportModal } from './components/IssueReportModal';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { Sidebar } from './components/Sidebar';
import { api } from './lib/api';
import { clearSession, loadSession } from './lib/auth';
import { translateBlockReason, useI18n } from './lib/i18n';
import { openPrintableDossierPdf } from './lib/pdfExport';
import { AuditReadOnlyPage } from './pages/AuditReadOnlyPage';
import { DossierReportPage } from './pages/DossierReportPage';
import { HourlyOutputPage } from './pages/HourlyOutputPage';
import { IssueInboxPage } from './pages/IssueInboxPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { TamperLogPage } from './pages/TamperLogPage';
import type {
  AuthSession,
  DashboardPayload,
  IssueReport,
  IssueReportPrefill,
  NavTab,
  UserRole,
} from './types/recx';

const VALID_ROLES: UserRole[] = ['nha_may', 'don_vi_dang_ky', 'kiem_toan_vien', 'quan_tri'];

function parseRoleQuery(): UserRole {
  const r = new URLSearchParams(window.location.search).get('role');
  return r && VALID_ROLES.includes(r as UserRole) ? (r as UserRole) : 'nha_may';
}

function safeDecodeUriSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default function App() {
  const { t } = useI18n();
  const [pathname, setPathname] = useState(window.location.pathname);
  const [pendingRole, setPendingRole] = useState<UserRole>(() => parseRoleQuery());
  const [session, setSession] = useState<AuthSession | null>(() => loadSession());

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setPathname(window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setPathname(window.location.pathname);
      setPendingRole(parseRoleQuery());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 1. Cổng kiểm toán chỉ đọc (/audit/:token) — bọc giải mã an toàn chống URIError khi chuỗi % hỏng
  const auditMatch = pathname.match(/^\/audit\/([^/]+)/);
  if (auditMatch) {
    return <AuditReadOnlyPage token={safeDecodeUriSegment(auditMatch[1])} />;
  }

  // 2. Trang Đăng nhập (/login) — chọn vai trò nằm hoàn toàn bên trong đây
  if (pathname === '/login') {
    return (
      <LoginPage
        initialRole={pendingRole}
        onBackToLanding={() => navigate('/')}
        onLoginSuccess={(newSession) => {
          setSession(newSession);
          navigate('/dashboard');
        }}
      />
    );
  }

  // 3. Trang Dashboard (/dashboard) — bắt buộc có phiên đã ký số
  if (pathname.startsWith('/dashboard')) {
    if (!session) {
      return (
        <LoginPage
          initialRole={pendingRole}
          onBackToLanding={() => navigate('/')}
          onLoginSuccess={(newSession) => {
            setSession(newSession);
            navigate('/dashboard');
          }}
        />
      );
    }

    return (
      <MainPlatformApp
        session={session}
        onLogout={() => {
          const prevRole = session.role;
          clearSession();
          setSession(null);
          setPendingRole(prevRole);
          navigate('/');
        }}
      />
    );
  }

  // 4. Trang chủ (/)
  if (pathname === '/' || pathname === '/index.html') {
    return <LandingPage onGoToLogin={() => navigate('/login')} />;
  }

  // 5. Đường dẫn không tồn tại -> trang 404 rõ ràng kèm nút quay về Trang chủ
  return (
    <div className="min-h-screen w-full bg-[#F9FAF4] text-[#1D251A] flex items-center justify-center p-6 relative">
      <div className="absolute top-4 right-4">
        <LanguageSwitcher variant="default" />
      </div>
      <div className="max-w-md w-full bg-white border border-[#CFDABC] border-t-[4px] border-t-[#2A581B] rounded-[10px] p-6 sm:p-7 shadow-sm space-y-4 text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#EEF4E4] border border-[#B8D496] font-mono text-[16px] font-bold text-[#2A581B] mx-auto">
          404
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[18px] font-bold text-[#142211]">
            {t('Không tìm thấy trang yêu cầu', 'Page not found')}
          </h1>
          <p className="text-[13px] text-[#556250] leading-relaxed">
            {t('Đường dẫn', 'Path')}{' '}
            <span className="font-mono text-[#2A581B] break-all">{pathname}</span>{' '}
            {t('không tồn tại trên hệ thống RECxchange.', 'does not exist on RECxchange.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 py-2 text-[13px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[6px] cursor-pointer"
          >
            {t('Về trang chủ', 'Go home')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-4 py-2 text-[13px] font-semibold bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border border-[#B8D496] rounded-[6px] cursor-pointer"
          >
            {t('Đăng nhập hệ thống', 'Sign in')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface MainPlatformAppProps {
  session: AuthSession;
  onLogout: () => void;
}

const SIDEBAR_MIN_W = 212;
const SIDEBAR_MAX_W = 340;
const SIDEBAR_DEFAULT_W = 256;

function MainPlatformApp({ session, onLogout }: MainPlatformAppProps) {
  const { lang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issuePrefill, setIssuePrefill] = useState<IssueReportPrefill | null>(null);
  const [focusedIssueId, setFocusedIssueId] = useState<number | null>(null);

  const openReportModal = useCallback((prefill?: IssueReportPrefill) => {
    setIssuePrefill(prefill || null);
    setIssueModalOpen(true);
  }, []);

  const handleOpenIssue = useCallback((id: number) => {
    setFocusedIssueId(id);
    setActiveTab('inbox');
  }, []);

  const handleIssueMutated = useCallback((updated: IssueReport) => {
    setDashboard((prev) => {
      if (!prev) return prev;
      const existing = prev.issue_reports || [];
      const hasItem = existing.some((i) => i.id === updated.id);
      const nextList = hasItem
        ? existing.map((i) => (i.id === updated.id ? updated : i))
        : [updated, ...existing];
      const sevRank = { cao: 0, trung_binh: 1, thap: 2 };
      const stRank = { moi: 0, dang_xu_ly: 1, da_xong: 2 };
      const sorted = [...nextList].sort((a, b) => {
        const openDiff = Number(a.status === 'da_xong') - Number(b.status === 'da_xong');
        if (openDiff !== 0) return openDiff;
        const sevDiff = (sevRank[a.severity] ?? 1) - (sevRank[b.severity] ?? 1);
        if (sevDiff !== 0) return sevDiff;
        const stDiff = (stRank[a.status] ?? 0) - (stRank[b.status] ?? 0);
        if (stDiff !== 0) return stDiff;
        return b.id - a.id;
      });
      return {
        ...prev,
        issue_reports: sorted,
        open_issues_count: sorted.filter((i) => i.status !== 'da_xong').length,
      };
    });
  }, []);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('recx_sidebar_width'));
      if (Number.isFinite(saved) && saved >= SIDEBAR_MIN_W && saved <= SIDEBAR_MAX_W) {
        return saved;
      }
    } catch {
      // ignore
    }
    return SIDEBAR_DEFAULT_W;
  });
  const [isResizing, setIsResizing] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const role: UserRole = session.role;

  // Tự động cuộn lên đầu khung nội dung khi người dùng chuyển tab trong Dashboard
  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  useEffect(() => {
    if (!isResizing) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (e: MouseEvent) => {
      const next = Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, Math.round(e.clientX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      setIsResizing(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizing]);

  useEffect(() => {
    try {
      window.localStorage.setItem('recx_sidebar_width', String(sidebarWidth));
    } catch {
      // ignore
    }
  }, [sidebarWidth]);

  const notify = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 5500);
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getDashboard();
      setDashboard(data);
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không kết nối được máy chủ RECxchange API.';
      if (msg.includes('Phiên đăng nhập')) {
        onLogout();
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [onLogout]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocal) {
      setSseConnected(true);
      return;
    }

    const es = new EventSource(api.streamUrl);
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        if (parsed?.type && parsed.type !== 'connected') {
          void fetchDashboard();
        }
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [fetchDashboard]);

  async function handleQuickExport() {
    if (dashboard && dashboard.export_blocked) {
      notify(translateBlockReason(dashboard.block_reason, lang), 'err');
      return;
    }
    try {
      const dossier = await api.getDossier(true, 'pdf');
      openPrintableDossierPdf(dossier, lang);
      void fetchDashboard();
      notify(t('Đã mở bản in PDF hồ sơ điện sạch.', 'Opened printable PDF dossier.'));
    } catch (err) {
      notify(
        err instanceof Error ? err.message : t('Không thể xuất hồ sơ', 'Unable to export dossier'),
        'err'
      );
    }
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full overflow-x-clip flex bg-[#F9FAF4] lg:bg-[#265018] text-[#1D251A]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        role={role}
        dashboard={dashboard}
        session={session}
        onLogout={onLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        widthPx={sidebarWidth}
      />

      {/* Đường kéo chỉnh độ rộng thanh bên mềm mại (nhấn đúp để về mặc định 256px) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Kéo để chỉnh độ rộng thanh bên"
        title="Kéo trái/phải để chỉnh độ rộng thanh bên · Nhấn đúp để đặt lại mặc định"
        onMouseDown={() => setIsResizing(true)}
        onDoubleClick={() => setSidebarWidth(SIDEBAR_DEFAULT_W)}
        className="no-print hidden lg:flex items-center justify-center w-2.5 -mx-1 z-30 cursor-col-resize group shrink-0"
      >
        <div
          className={`w-[3px] rounded-full transition-all duration-150 ${
            isResizing
              ? 'h-20 bg-[#F2A922]'
              : 'h-11 bg-[#88C74A]/35 group-hover:h-16 group-hover:bg-[#F2A922]/90'
          }`}
        />
      </div>

      {/* Khung làm việc chính bo góc nhẹ mềm mại, dùng chung nền ảnh Solar cố định đồng bộ Landing Page */}
      <div className="relative flex-1 min-w-0 flex flex-col lg:my-2 lg:mr-2 lg:h-[calc(100vh-16px)] lg:rounded-[14px] overflow-hidden lg:shadow-[-6px_0_24px_rgba(12,28,7,0.22)]">
        {/* Ảnh nền Solar cố định sau lớp phủ sáng dịu — cuộn lên xuống nội dung vẫn giữ nguyên 1 nền đồng bộ */}
        <div className="no-print absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src="/hero-solar-factory.jpg"
            alt=""
            className="w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(249,250,244,0.88) 0%, rgba(249,250,244,0.84) 52%, rgba(245,248,238,0.86) 100%)',
            }}
          />
        </div>

        {/* Lớp cuộn nội dung nổi lên trên nền Solar cố định */}
        <div
          ref={scrollContainerRef}
          className="relative z-10 flex-1 min-h-0 flex flex-col overflow-y-auto"
        >
        {dashboard && (
          <HeaderBar
            dashboard={dashboard}
            role={role}
            sseConnected={sseConnected}
            onExportDossier={handleQuickExport}
            onRefresh={() => void fetchDashboard()}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenReportModal={openReportModal}
            onOpenInbox={() => setActiveTab('inbox')}
            loading={loading}
          />
        )}

        <main className="flex-1 p-4 sm:p-6 min-w-0">
          {error && !dashboard ? (
            <div className="bg-white border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-6 max-w-xl">
              <h2 className="text-[15px] font-bold text-[#A8271E]">
                {t('Chưa kết nối được với RECxchange API', 'Cannot reach RECxchange API')}
              </h2>
              <p className="mt-1.5 text-[13px] text-[#556250]">{error}</p>
              <button
                type="button"
                onClick={() => void fetchDashboard()}
                className="mt-3 px-4 py-2 text-[12.5px] font-semibold bg-[#2A581B] text-white rounded-[4px] cursor-pointer"
              >
                {t('Thử kết nối lại', 'Retry')}
              </button>
            </div>
          ) : !dashboard ? (
            <div className="text-[13px] text-[#556250]">
              {t('Đang tải dữ liệu hệ thống...', 'Loading system data...')}
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewPage
                  dashboard={dashboard}
                  role={role}
                  onNavigate={setActiveTab}
                  onOpenIssue={handleOpenIssue}
                  onRefresh={() => void fetchDashboard()}
                  onNotify={notify}
                  onOpenReportModal={openReportModal}
                />
              )}
              {activeTab === 'inbox' && (
                <IssueInboxPage
                  dashboard={dashboard}
                  role={role}
                  focusedIssueId={focusedIssueId}
                  onClearFocus={() => setFocusedIssueId(null)}
                  onIssueMutated={handleIssueMutated}
                  onNavigate={setActiveTab}
                  onRefresh={() => void fetchDashboard()}
                  onNotify={notify}
                  onOpenReportModal={openReportModal}
                />
              )}
              {activeTab === 'hourly' && (
                <HourlyOutputPage
                  dashboard={dashboard}
                  role={role}
                  onRefresh={() => void fetchDashboard()}
                  onNotify={notify}
                />
              )}
              {activeTab === 'reconciliation' && (
                <ReconciliationPage
                  dashboard={dashboard}
                  role={role}
                  onRefresh={() => void fetchDashboard()}
                  onNotify={notify}
                  onOpenReportModal={openReportModal}
                />
              )}
              {activeTab === 'tamper' && (
                <TamperLogPage
                  dashboard={dashboard}
                  role={role}
                  onRefresh={() => void fetchDashboard()}
                  onNotify={notify}
                  onOpenReportModal={openReportModal}
                />
              )}
              {activeTab === 'dossier' && (
                <DossierReportPage
                  dashboard={dashboard}
                  role={role}
                  onRefresh={() => void fetchDashboard()}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-2rem)] max-w-xl pointer-events-none"
        >
          <div
            className={`pointer-events-auto px-4 py-3 text-[12.5px] font-medium rounded-[8px] border shadow-[0_12px_32px_rgba(16,32,12,0.18)] flex items-center justify-between gap-3 ${
              toast.tone === 'err'
                ? 'bg-[#FDF0EF] border-[#E4A19C] text-[#A8271E]'
                : 'bg-[#EEF4E4] border-[#8BB861] text-[#1D3E12]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.tone === 'err' ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-[#C8372D]" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#2A581B]" />
              )}
              <span className="leading-snug">{toast.msg}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-[11px] font-bold shrink-0 cursor-pointer opacity-70 hover:opacity-100"
            >
              {t('ĐÓNG', 'CLOSE')}
            </button>
          </div>
        </div>
      )}

      <IssueReportModal
        open={issueModalOpen}
        prefill={issuePrefill}
        onClose={() => setIssueModalOpen(false)}
        onSubmitted={(rep) => {
          handleIssueMutated(rep);
          void fetchDashboard();
          notify(
            t(
              `Đã gửi vấn đề #${rep.id} tới Quản trị.`,
              `Issue #${rep.id} sent to Admin.`
            )
          );
        }}
      />
    </div>
  );
}
