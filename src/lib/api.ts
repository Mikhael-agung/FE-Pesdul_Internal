import axios from 'axios';
import type { StaffRole } from './types';

export const TOKEN_KEY = 'pesduls_staff_token';
export const ROLE_KEY = 'pesduls_staff_role';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api/v1',
  headers: { Accept: 'application/json' },
  timeout: 15_000,
});

export const homeFor = (role: StaffRole | null) =>
  role === 'kasir' ? '/kasir' : role === 'dapur' ? '/dapur' : role === 'admin' ? '/admin' : '/pin';

api.interceptors.request.use((c) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});

api.interceptors.response.use(
  (r) => r,
  (e) => {
    const url = String(e.config?.url ?? '');
    const status = e.response?.status;
    const code = e.response?.data?.code;
    if (status === 401 && !url.startsWith('/internal/auth/pin')) {
      const authorizationHeader = e.config?.headers?.Authorization;
      const tokenSentByFailedRequest = authorizationHeader ? String(authorizationHeader).replace(/^Bearer\s+/i,'') : null;
      if (tokenSentByFailedRequest  === localStorage.getItem(TOKEN_KEY)) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(ROLE_KEY);
        window.location.href = '/pin';
      }
    } else if (status === 403 && code === 'ROLE_FORBIDDEN') {
      window.location.href = homeFor(localStorage.getItem(ROLE_KEY) as StaffRole | null);
    }
    return Promise.reject(e);
  },
);

export type ApiError = {
  message: string;
  code?: string;
  errors?: Record<string, string[]>;
  retryAfter?: number;
};

export function parseError(error: unknown): ApiError {
  if (axios.isAxiosError(error) && error.response?.data?.message) {
    const d = error.response.data as ApiError & { retry_after?: number };
    const header = Number(error.response.headers?.['retry-after']);
    return { ...d, retryAfter: header || d.retry_after };
  }
  return { message: 'Tidak bisa terhubung ke server.' };
}

/** Pesan ramah per kode error bisnis; jatuh ke pesan server bila tidak dikenal. */
const CODE_MESSAGE: Record<string, string> = {
  QR_INVALID: 'QR sudah tidak berlaku atau tidak dikenal.',
  QR_ALREADY_SCANNED: 'Pesanan ini sudah pernah discan.',
  ORDER_UNPAID: 'Pesanan belum dibayar.',
  ORDER_EXPIRED: 'Pesanan sudah kedaluwarsa.',
  NOT_FOUND: 'Pesanan tidak ditemukan.',
  INVALID_STATUS_TRANSITION: 'Status pesanan sudah berubah. Perbarui daftar.',
  CATEGORY_NOT_EMPTY: 'Kategori masih berisi menu, tidak bisa dihapus.',
  STOCK_BELOW_SOLD: 'Stok tidak boleh kurang dari jumlah yang sudah terjual.',
};

export const friendlyError = (e: unknown) => {
  const p = parseError(e);
  return (p.code && CODE_MESSAGE[p.code]) || p.message;
};
