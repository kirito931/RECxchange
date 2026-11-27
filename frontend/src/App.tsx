import { useCallback, useEffect, useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { Sidebar } from './components/Sidebar';
import { api } from './lib/api';
import { clearSession, loadSession, saveSession } from './lib/auth';
import { openPrintableDossierPdf } from './lib/pdfExport';
import { AuditReadOnlyPage } from './pages/AuditReadOnlyPage';
import { DossierReportPage } from './pages/DossierReportPage';
import { HourlyOutputPage } from './pages/HourlyOutputPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { TamperLogPage } from './pages/TamperLogPage';
import type { AuthSession, DashboardPayload, NavTab, UserRole } from './types/recx';

const VALID_ROLES: UserRole[] = ['nha_may', 'don_vi_dang_ky', 'kiem_toan_vien', 'quan_tri'];

function parseRoleQuery(): UserRole {
  const r = new URLSearchParams(window.location.search).get('role');
  return r && VALID_ROLES.includes(r as UserRole) ? (r as UserRole) : 'nha_may';
}

export default function App() {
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

  // 1. Cổng kiểm toán chỉ đọc (/audit/:token) — không yêu cầu đăng nhập
  const auditMatch = pathname.match(/^\/audit\/([^/]+)/);
  if (auditMatch) {
    return <AuditReadOnlyPage token={decodeURIComponent(auditMatch[1])} />;
  }

  // 2. Trang Đăng nhập (/login)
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

  // 3. Trang Dashboard (/dashboard) — bắt buộc đi qua Login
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
        onUpdateSession={(updated) => {
          saveSession(updated);
          setSession(updated);
        }}
        onLogout={() => {
          clearSession();
          setSession(null);
          navigate('/login?role=' + session.role);
        }}
      />
    );
  }

  // 4. Mặc định (/) -> Landing Page với phân luồng 4 vai trò -> Login -> Dashboard
  return (
    <LandingPage
      onGoToLogin={(role) => {
        const targetRole = role || 'nha_may';
        setPendingRole(targetRole);
        navigate(`/login?role=${targetRole}`);
      }}
    />
  );
}

interface MainPlatformAppProps {
  session: AuthSession;
  onUpdateSession: (s: AuthSession) => void;
  onLogout: () => void;
}

function MainPlatformApp({ session, onUpdateSession, onLogout }: MainPlatformAppProps) {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [role, setRole] = useState<UserRole>(session.role);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);

  const notify = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 5000);
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getDashboard(role);
      setDashboard(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ RECxchange API.');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocal) {
      setSseConnected(true);
      const timer = window.setInterval(() => {
        void fetchDashboard();
      }, 10000);
      return () => window.clearInterval(timer);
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
        // ignore ping
      }
    };
    return () => es.close();
  }, [fetchDashboard]);

  async function handleQuickExport() {
    if (dashboard && !dashboard.chain_integrity.valid) {
      notify(
        'Đang khóa xuất hồ sơ: phát hiện can thiệp dữ liệu trong chuỗi mã băm SHA-256!',
        'err'
      );
      return;
    }
    try {
      const dossier = await api.getDossier(role, true, 'pdf');
      openPrintableDossierPdf(dossier);
      void fetchDashboard();
      notify('Đã xuất Hồ sơ điện sạch (PDF sẵn sàng in & lưu).');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể xuất hồ sơ', 'err');
    }
  }

  return (
    <div className="min-h-screen flex bg-[#F9FAF4] text-[#1D251A]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        role={role}
        onChangeRole={(r) => {
          setRole(r);
          onUpdateSession({ ...session, role: r });
          notify(`Đã chuyển vai trò truy cập sang: ${r}`);
        }}
        dashboard={dashboard}
        session={session}
        onLogout={onLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {dashboard && (
          <HeaderBar
            dashboard={dashboard}
            role={role}
            sseConnected={sseConnected}
            onExportDossier={handleQuickExport}
            onRefresh={() => void fetchDashboard()}
            loading={loading}
          />
        )}

        {toast && (
          <div
            className={`no-print mx-6 mt-4 px-4 py-2.5 text-[12.5px] font-medium rounded-[4px] border flex items-center justify-between ${
              toast.tone === 'err'
                ? 'bg-[#FDF0EF] border-[#E4A19C] text-[#A8271E]'
                : 'bg-[#EEF4E4] border-[#B8D496] text-[#2A581B]'
            }`}
          >
            <span>{toast.msg}</span>
            <button
              onClick={() => setToast(null)}
              className="text-[11px] font-bold ml-4 cursor-pointer opacity-70 hover:opacity-100"
            >
              ĐÓNG
            </button>
          </div>
        )}

        <main className="flex-1 p-6">
          {error && !dashboard ? (
            <div className="bg-white border border-[#E4A19C] border-l-[4px] border-l-[#C8372D] rounded-[4px] p-6 max-w-xl">
              <h2 className="text-[15px] font-bold text-[#A8271E]">
                Chưa kết nối được với RECxchange Backend API
              </h2>
              <p className="mt-1.5 text-[13px] text-[#556250]">{error}</p>
              <button
                onClick={() => void fetchDashboard()}
                className="mt-3 px-4 py-2 text-[12.5px] font-semibold bg-[#2A581B] text-white rounded-[4px] cursor-pointer"
              >
                Thử kết nối lại
              </button>
            </div>
          ) : !dashboard ? (
            <div className="text-[13px] text-[#556250]">Đang tải dữ liệu hệ thống RECxchange...</div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewPage dashboard={dashboard} onNavigate={setActiveTab} />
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
                />
              )}
              {activeTab === 'tamper' && (
                <TamperLogPage
                  dashboard={dashboard}
                  role={role}
                  onRefresh={() => void fetchDashboard()}
                  onNotify={notify}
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
  );
}
