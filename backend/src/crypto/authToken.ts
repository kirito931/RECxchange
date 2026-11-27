import crypto from 'node:crypto';
import { env } from '../config/env.js';
import type { UserRole } from '../types.js';

export interface AuthTokenPayload {
  email: string;
  full_name: string;
  organization: string;
  role: UserRole;
  auth_mode: 'supabase' | 'demo';
  exp: number;
}

export interface DemoAccountSpec {
  role: UserRole;
  email: string;
  password: string;
  full_name: string;
  organization: string;
}

export const DEMO_USERS: Record<UserRole, DemoAccountSpec> = {
  nha_may: {
    role: 'nha_may',
    email: 'nhamay@greenfarm.vn',
    password: 'recxchange2026',
    full_name: 'Nhân viên tuân thủ ESG',
    organization: 'Nhà máy mẫu A · 500 kWp (VSIP 1)',
  },
  don_vi_dang_ky: {
    role: 'don_vi_dang_ky',
    email: 'dangky@irec-partner.vn',
    password: 'recxchange2026',
    full_name: 'Chuyên viên Hồ sơ I-REC',
    organization: 'Đơn vị đăng ký I-REC đối tác',
  },
  kiem_toan_vien: {
    role: 'kiem_toan_vien',
    email: 'audit@demo-verify.vn',
    password: 'recxchange2026',
    full_name: 'Kiểm toán viên độc lập',
    organization: 'Đơn vị kiểm toán / Nhãn hàng (Chỉ đọc)',
  },
  quan_tri: {
    role: 'quan_tri',
    email: 'admin@recxchange.vn',
    password: 'recxchange2026',
    full_name: 'Quản trị viên hệ thống',
    organization: 'Ban kỹ thuật RECxchange · GreenFarm',
  },
};

function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    'recxchange-local-hmac-v2-secret-key'
  );
}

export function issueSessionToken(
  user: Omit<AuthTokenPayload, 'exp'>,
  ttlSeconds = 60 * 60 * 24 * 7
): string {
  const payload: AuthTokenPayload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): AuthTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getAuthSecret())
    .update(body)
    .digest('base64url');

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!parsed.role || !parsed.email || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
