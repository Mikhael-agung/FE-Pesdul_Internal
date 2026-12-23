import axios from 'axios';
import { waitLabel } from './format';
import { clearSession, homeFor, loginPath, readBranch, readStaff, saveStaff, TOKEN_KEY } from './session';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api/v1',
  headers: { Accept: 'application/json' },
  timeout: 15_000,
});

api.interceptors.request.use((c) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) c.headers.Authorization = `Bearer ${t}`;
  const branch = readBranch();
  if (branch) c.headers['X-Branch'] = branch;
  return c;
});

const LOGIN_URLS = ['/internal/auth/pin', '/internal/auth/login'];

api.interceptors.response.use(
  (r) => r,
  (e) => {
    const status = e.response?.status;
    const code = e.response?.data?.code;
    const isLogin = e.config?.method === 'post' && LOGIN_URLS.includes(e.config?.url);
    if (status === 401 && !isLogin) {
      const authorizationHeader = e.config?.headers?.Authorization;
      const tokenSentByFailedRequest = authorizationHeader ? String(authorizationHeader).replace(/^Bearer\s+/i, '') : null;
      if (tokenSentByFailedRequest === localStorage.getItem(TOKEN_KEY)) {
        clearSession();
        window.location.href = loginPath();
      }
    } else if (status === 403) {
      const staff = readStaff();
      if (code === 'PIN_CHANGE_REQUIRED' && staff) {
        saveStaff({ ...staff, must_change_pin: true });
        window.location.href = '/pin-baru';
      } else if (code === 'ROLE_FORBIDDEN') {
        window.location.href = staff ? homeFor(staff.role) : loginPath();
      }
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
  STOCK_BELOW_SOLD: 'Stok tidak boleh kurang dari jumlah terjual dan ditahan.',
  ORDER_NOT_EDITABLE: 'Isi pesanan ini sudah tidak bisa diganti.',
};

/** Alasan per isian bila ada, selain itu pesan umumnya. */
export const detailedError = (e: unknown) => Object.values(parseError(e).errors ?? {}).flat().join(' ') || friendlyError(e);

/** `messages` menimpa pesan bawaan, misalnya NOT_FOUND di halaman yang bukan tentang pesanan. */
export const friendlyError = (e: unknown, messages: Record<string, string> = {}) => {
  const p = parseError(e);
  if (p.code === 'TOO_MANY_ATTEMPTS') return `Terlalu banyak percobaan. Coba lagi dalam ${waitLabel(p.retryAfter ?? 60)}.`;
  return (p.code && (messages[p.code] ?? CODE_MESSAGE[p.code])) || p.message;
};
