import type {
  AntiTamper201010Result,
  AuditLink,
  ChainVerificationResult,
  DashboardPayload,
  DemoModeState,
  DossierReport,
  IssueCategory,
  IssueRefType,
  IssueReport,
  IssueSeverity,
  IssueStatus,
  MonthlyBillSummary,
} from '../types/recx';
import { getAuthToken } from './auth';

const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const API = `${BASE}/api/v1`;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

  downloadCsv: async (period?: string, auditToken?: string) => {
    const params = new URLSearchParams();
    if (period) params.set('period', period);
    if (auditToken) params.set('audit_token', auditToken);
    const qs = params.toString();
    const token = auditToken ? null : getAuthToken();
    const res = await fetch(`${API}/dossier/export-csv${qs ? `?${qs}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let msg = `Không thể tải CSV (${res.status})`;
      try {
        const body = await res.json();
        if (body?.error) msg = body.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RECxchange_BD-001_${period || 'ho_so'}_dien_sach.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  getDashboard: () => request<DashboardPayload>('/dashboard'),

  getDossier: (
    logExport = false,
    format = 'json',
    retiredIrecMwh = 0,
    irecCertCode = '',
    irecProof = '',
    period?: string
  ) => {
    const params = new URLSearchParams();
    if (period) params.set('period', period);
    if (logExport) {
      params.set('log_export', 'true');
      params.set('format', format);
    }
    if (retiredIrecMwh > 0) {
      params.set('retired_irec_mwh', String(retiredIrecMwh));
      if (irecCertCode.trim()) params.set('irec_cert_code', irecCertCode.trim());
      if (irecProof.trim()) params.set('irec_proof', irecProof.trim());
    }
    const qs = params.toString();
    return request<DossierReport>(`/dossier${qs ? `?${qs}` : ''}`);
  },

  updateDemoConfig: (patch: Partial<Omit<DemoModeState, 'points'>>) =>
    request<DemoModeState>('/demo/config', {
      method: 'POST',
      body: JSON.stringify(patch),
    }),

  triggerDemoTick: (
    scenario: 'normal' | 'bulb_on_100w' | 'bulb_on_200w' | 'over_export_flag' | 'forged_sig'
  ) =>
    request<{ accepted: boolean; log: { seq: number; reject_reason: string | null }; demo_point?: unknown }>(
      '/demo/simulate-tick',
      {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      }
    ),

  updateThreshold: (nguong_lech_pct: number) =>
    request('/site/threshold', {
      method: 'PATCH',
      body: JSON.stringify({ nguong_lech_pct }),
    }),

  importCsv: (csv: string, muc_du_lieu: 'gio' | 'thang') =>
    request<{
      imported: number;
      replaced?: number;
      skipped_duplicates: number;
      monthly_bill?: MonthlyBillSummary;
      message: string;
    }>('/reconciliation/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csv, muc_du_lieu }),
    }),

  explainFlaggedRecord: (
    ref_record_id: number,
    adjustment_reason: string,
    evidence_note: string
  ) =>
    request('/reconciliation/explain', {
      method: 'POST',
      body: JSON.stringify({ ref_record_id, adjustment_reason, evidence_note }),
    }),

  replaceFaultyRecord: (payload: {
    ref_record_id: number;
    tong_phat_kwh: number;
    ban_luoi_kwh: number;
    mua_luoi_kwh: number | null;
    giam_sat_ban_luoi_kwh: number;
    replacement_reason: string;
    evidence_note: string;
  }) =>
    request<{ record: unknown; monthly_bill?: MonthlyBillSummary }>('/reconciliation/replace', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMonthlyBill: (
    evn_ban_luoi_kwh: number,
    evn_mua_luoi_kwh: number,
    ky_chot: string,
    so_bien_ban_evn: string
  ) =>
    request<MonthlyBillSummary>('/reconciliation/monthly-bill', {
      method: 'POST',
      body: JSON.stringify({ evn_ban_luoi_kwh, evn_mua_luoi_kwh, ky_chot, so_bien_ban_evn }),
    }),

  verifyChain: () => request<ChainVerificationResult>('/ledger/verify'),

  simulateTamper: (chain_index: number, delta_kwh = 25) =>
    request<{ verification: ChainVerificationResult }>('/ledger/simulate-tamper', {
      method: 'POST',
      body: JSON.stringify({ chain_index, delta_kwh }),
    }),

  restoreTamper: () =>
    request<{ verification: ChainVerificationResult }>('/ledger/restore-tamper', {
      method: 'POST',
    }),

  dispatchAnchor: (anchor_type: 'hourly_external' | 'daily_email') =>
    request('/ledger/anchor', {
      method: 'POST',
      body: JSON.stringify({ anchor_type }),
    }),

  run201010Test: () =>
    request<AntiTamper201010Result>('/tests/anti-tamper-20-10-10', {
      method: 'POST',
    }),

  createAuditLink: (label: string, expires_days = 30) =>
    request<AuditLink>('/audit-links', {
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
      audit_issues?: IssueReport[];
    }>;
  },

  resetDemo: () =>
    request<{ ok: boolean; supabase_reset: boolean; note: string }>('/admin/reset', {
      method: 'POST',
    }),

  getIssues: () => request<{ issues: IssueReport[]; open_count: number }>('/issues'),

  createIssue: (payload: {
    category: IssueCategory;
    severity: IssueSeverity;
    description: string;
    ref_type?: IssueRefType;
    ref_label?: string | null;
    ref_hash?: string | null;
  }) =>
    request<IssueReport>('/issues', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateIssue: (id: number, patch: { status?: IssueStatus; admin_reply?: string }) =>
    request<IssueReport>(`/issues/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  replyIssue: (id: number, body: string) =>
    request<IssueReport>(`/issues/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),

  createAuditIssue: async (
    token: string,
    payload: {
      category: IssueCategory;
      severity: IssueSeverity;
      description: string;
      ref_type?: IssueRefType;
      ref_label?: string | null;
      ref_hash?: string | null;
      reporter_contact_name?: string;
      reporter_contact_email?: string;
    }
  ) => {
    const res = await fetch(`${API}/audit/${encodeURIComponent(token)}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let msg = `Lỗi gửi báo cáo (${res.status})`;
      try {
        const body = await res.json();
        if (body?.error) msg = body.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<IssueReport>;
  },

  replyAuditIssue: async (token: string, id: number, body: string, authorName?: string) => {
    const res = await fetch(`${API}/audit/${encodeURIComponent(token)}/issues/${id}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body,
        ...(authorName?.trim() ? { author_name: authorName.trim() } : {}),
      }),
    });
    if (!res.ok) {
      let msg = `Lỗi gửi phản hồi (${res.status})`;
      try {
        const errBody = await res.json();
        if (errBody?.error) msg = errBody.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<IssueReport>;
  },
};
