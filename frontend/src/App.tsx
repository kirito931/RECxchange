import { useCallback, useEffect, useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { Sidebar } from './components/Sidebar';
import { api } from './lib/api';
import { openPrintableDossierPdf } from './lib/pdfExport';
import { AuditReadOnlyPage } from './pages/AuditReadOnlyPage';
import { DossierReportPage } from './pages/DossierReportPage';
import { HourlyOutputPage } from './pages/HourlyOutputPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { TamperLogPage } from './pages/TamperLogPage';
import type { DashboardPayload, NavTab, UserRole } from './types/recx';

export default function App() {
  // Hỗ trợ tuyến đường dẫn chỉ đọc /audit/:token cho kiểm toán viên & nhãn hàng
  const auditMatch = window.location.pathname.match(/^\/audit\/([^/]+)/);
  if (auditMatch) {
    return <AuditReadOnlyPage token={decodeURIComponent(auditMatch[1])} />;
  }

  return <MainPlatformApp />;
}

function MainPlatformApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [role, setRole] = useState<UserRole>('nha_may');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);

  const notify = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getDashboard(role);
      setDashboard(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ Node.js API.');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  // Đăng ký kênh SSE realtime khi chạy local; nếu chạy trên Vercel Serverless sẽ tự polling mỗi 5 giây khi bật Demo Mode
  useEffect(() => {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocal) {
      setSseConnected(true);
      const timer = window.setInterval(() => {
        void fetchDashboard();
      }, 8000);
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
    try {
      const dossier = await api.getDossier(role, true, 'pdf');
      openPrintableDossierPdf(dossier);
      void fetchDashboard();
      notify('Đã xuất Hồ sơ điện sạch (PDF sẵn sàng in & lưu).');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi xuất hồ sơ', 'err');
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
          notify(`Đã chuyển vai trò xem sang: ${r}`);
        }}
        dashboard={dashboard}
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
              <p className="mt-2 text-[12px] font-mono bg-[#FAFBF5] p-2.5 border border-[#CFDABC] rounded-[4px]">
                Chạy lệnh: npm run dev (tại d:\RECxchange)
              </p>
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
