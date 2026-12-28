import axios from 'axios';
import { reportFailure, reportSuccess } from './connection';
import { waitLabel } from './format';
import { englishFieldMessage, englishMessage } from './serverText';
import { clearSession, homeFor, loginPath, readBranch, readStaff, saveStaff, TOKEN_KEY } from './session';
import { isEnglish, text } from './language';

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    slowTimer?: ReturnType<typeof setTimeout>;
  }
}

/** Server yang diam saja sudah dihitung gagal di sini, tanpa menunggu batas waktu permintaannya. Jawaban yang terlambat tetap diterima. */
const SLOW_MS = 3_000;

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api/v1',
  headers: { Accept: 'application/json' },
  timeout: 15_000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const branch = readBranch();
  if (branch) config.headers['X-Branch'] = branch;
  config.slowTimer = setTimeout(reportFailure, SLOW_MS);
  return config;
});

const LOGIN_URLS = ['/internal/auth/pin', '/internal/auth/login'];

api.interceptors.response.use(
  (response) => {
    clearTimeout(response.config.slowTimer);
    reportSuccess();
    return response;
  },
  (error) => {
    clearTimeout(error.config?.slowTimer);
    const status = error.response?.status;
    const code = error.response?.data?.code;
    // Tanpa jawaban, atau 5xx tanpa kode dari BE, berarti servernya yang bermasalah.
    if (!axios.isCancel(error)) (!status || (status >= 500 && !code) ? reportFailure : reportSuccess)();
    const isLogin = error.config?.method === 'post' && LOGIN_URLS.includes(error.config?.url);
    if (status === 401 && !isLogin) {
      const authorizationHeader = error.config?.headers?.Authorization;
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
    return Promise.reject(error);
  },
);

export type ApiError = {
  message: string;
  code?: string;
  errors?: Record<string, string[]>;
  retryAfter?: number;
};

const inEnglish = (error: ApiError): ApiError => ({
  ...error,
  message: englishMessage(error.message, error.code),
  errors: error.errors && Object.fromEntries(Object.entries(error.errors).map(([field, messages]) => [field, messages.map(englishFieldMessage)])),
});

export function parseError(error: unknown): ApiError {
  if (axios.isAxiosError(error) && error.response?.data?.message) {
    const details = error.response.data as ApiError & { retry_after?: number };
    const header = Number(error.response.headers?.['retry-after']);
    const answer = { ...details, retryAfter: header || details.retry_after };
    return isEnglish() ? inEnglish(answer) : answer;
  }
  return { message: text.errors.noConnection };
}

/** Pesan ramah per kode error bisnis; jatuh ke pesan server bila tidak dikenal. */
const codeMessages = (): Record<string, string> => ({
  QR_INVALID: text.errors.qrInvalid,
  QR_ALREADY_SCANNED: text.errors.alreadyScanned,
  ORDER_UNPAID: text.errors.orderUnpaid,
  ORDER_EXPIRED: text.errors.orderExpired,
  NOT_FOUND: text.errors.orderNotFound,
  INVALID_STATUS_TRANSITION: text.errors.statusChanged,
  CATEGORY_NOT_EMPTY: text.errors.categoryNotEmpty,
  STOCK_BELOW_SOLD: text.errors.stockBelowSold,
  ORDER_NOT_EDITABLE: text.errors.orderNotEditable,
});

/** Permintaannya bisa saja sudah diproses server, hanya jawabannya yang tidak sampai. */
export const isUnanswered = (error: unknown) => axios.isAxiosError(error) && !error.response;

/** Alasan per isian bila ada, selain itu pesan umumnya. */
export const detailedError = (error: unknown) => Object.values(parseError(error).errors ?? {}).flat().join(' ') || friendlyError(error);

/** `messages` menimpa pesan bawaan, misalnya NOT_FOUND di halaman yang bukan tentang pesanan. */
export const friendlyError = (error: unknown, messages: Record<string, string> = {}) => {
  const parsedError = parseError(error);
  if (parsedError.code === 'TOO_MANY_ATTEMPTS') return text.errors.tooManyAttempts(waitLabel(parsedError.retryAfter ?? 60));
  return (parsedError.code && (messages[parsedError.code] ?? codeMessages()[parsedError.code])) || parsedError.message;
};
