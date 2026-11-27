import type {
  AntiTamper201010Result,
  AuditLink,
  ChainVerificationResult,
  DashboardPayload,
  DemoModeState,
  DossierReport,
  MonthlyBillSummary,
  UserRole,
} from '../types/recx';

const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const API = `${BASE}/api/v1`;

async function request<T>(
  path: string,
  role: UserRole,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-recx-role': role,
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Lỗi máy chủ (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  streamUrl: `${API}/stream`,
  exportCsvUrl: `${API}/dossier/export-csv`,

  getDashboard: (role: UserRole) => request<DashboardPayload>('/dashboard', role),

  getDossier: (role: UserRole, logExport = false, format = 'json', retiredIrecMwh = 0) => {
    const params = new URLSearchParams();
    if (logExport) {
      params.set('log_export', 'true');
      params.set('format', format);
    }
    if (retiredIrecMwh > 0) {
      params.set('retired_irec_mwh', String(retiredIrecMwh));
    }
    const qs = params.toString();
    return request<DossierReport>(`/dossier${qs ? `?${qs}` : ''}`, role);
  },

  updateDemoConfig: (role: UserRole, patch: Partial<Omit<DemoModeState, 'points'>>) =>
    request<DemoModeState>('/demo/config', role, {
      method: 'POST',
      body: JSON.stringify(patch),
    }),

  triggerDemoTick: (
    role: UserRole,
    scenario: 'normal' | 'bulb_on_100w' | 'bulb_on_200w' | 'over_export_flag' | 'forged_sig'
  ) =>
    request<unknown>('/demo/simulate-tick', role, {
      method: 'POST',
      body: JSON.stringify({ scenario }),
    }),

  updateThreshold: (role: UserRole, nguong_lech_pct: number) =>
    request('/site/threshold', role, {
      method: 'PATCH',
      body: JSON.stringify({ nguong_lech_pct }),
    }),

  importCsv: (role: UserRole, csv: string, muc_du_lieu: 'gio' | 'thang') =>
    request<{ imported: number }>('/reconciliation/import-csv', role, {
      method: 'POST',
      body: JSON.stringify({ csv, muc_du_lieu }),
    }),

  explainFlaggedRecord: (
    role: UserRole,
    ref_record_id: number,
    adjustment_reason: string,
    evidence_note: string
  ) =>
    request('/reconciliation/explain', role, {
      method: 'POST',
      body: JSON.stringify({ ref_record_id, adjustment_reason, evidence_note }),
    }),

  updateMonthlyBill: (
    role: UserRole,
    evn_ban_luoi_kwh: number,
    evn_mua_luoi_kwh: number,
    ky_chot: string
  ) =>
    request<MonthlyBillSummary>('/reconciliation/monthly-bill', role, {
      method: 'POST',
      body: JSON.stringify({ evn_ban_luoi_kwh, evn_mua_luoi_kwh, ky_chot }),
    }),

  verifyChain: (role: UserRole) => request<ChainVerificationResult>('/ledger/verify', role),

  simulateTamper: (role: UserRole, chain_index: number, delta_kwh = 25) =>
    request<{ verification: ChainVerificationResult }>('/ledger/simulate-tamper', role, {
      method: 'POST',
      body: JSON.stringify({ chain_index, delta_kwh }),
    }),

  restoreTamper: (role: UserRole) =>
    request<{ verification: ChainVerificationResult }>('/ledger/restore-tamper', role, {
      method: 'POST',
    }),

  dispatchAnchor: (role: UserRole, anchor_type: 'hourly_external' | 'daily_email') =>
    request('/ledger/anchor', role, {
      method: 'POST',
      body: JSON.stringify({ anchor_type }),
    }),

  run201010Test: (role: UserRole) =>
    request<AntiTamper201010Result>('/tests/anti-tamper-20-10-10', role, {
      method: 'POST',
    }),

  createAuditLink: (role: UserRole, label: string, expires_days = 30) =>
    request<AuditLink>('/audit-links', role, {
      method: 'POST',
      body: JSON.stringify({ label, expires_days }),
    }),

  getAuditView: async (token: string) => {
    const res = await fetch(`${API}/audit/${encodeURIComponent(token)}`);
    if (!res.ok) throw new Error('Đường dẫn kiểm toán không hợp lệ hoặc đã hết hạn.');
    return res.json() as Promise<{
      audit_link: AuditLink;
      read_only: boolean;
      dossier: DossierReport;
      chain_integrity: ChainVerificationResult;
      hash_anchors: DashboardPayload['hash_anchors'];
      raw_rejected_count: number;
    }>;
  },

  resetDemo: (role: UserRole) =>
    request<{ ok: boolean; supabase_reset: boolean; note: string }>('/admin/reset', role, {
      method: 'POST',
    }),
};
