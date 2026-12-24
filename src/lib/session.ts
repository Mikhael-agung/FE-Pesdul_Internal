import type { Company, Employee, StaffRole } from './types';

export const TOKEN_KEY = 'pesduls_staff_token';
const STAFF_KEY = 'pesduls_staff';
const COMPANY_KEY = 'pesduls_company';
const LAST_ACTIVE_KEY = 'pesduls_last_active';
const IDLE_LOGOUT_KEY = 'pesduls_idle_logout';
const RECENT_KEY = 'pesduls_recent_companies';
const RECENT_MAX = 5;
const BRANCH_KEY = 'pesduls_branch';
/** Usaha utama. Perangkat baru membuka halaman login usaha ini. */
export const DEFAULT_COMPANY = 'pesdul';

const HOME: Record<StaffRole, string> = { kasir: '/kasir', dapur: '/dapur', admin: '/admin', super_admin: '/admin' };
export const homeFor = (role: StaffRole) => HOME[role];

/** null juga untuk sesi versi lama, yang hanya menyimpan role. */
export function readStaff(): Employee | null {
  if (!localStorage.getItem(TOKEN_KEY)) return null;
  try {
    const staff = JSON.parse(localStorage.getItem(STAFF_KEY) ?? 'null') as Employee | null;
    return staff && Object.hasOwn(HOME, staff.role) ? staff : null;
  } catch {
    return null;
  }
}

export const saveStaff = (staff: Employee) => localStorage.setItem(STAFF_KEY, JSON.stringify(staff));

export function clearSession() {
  for (const key of [TOKEN_KEY, STAFF_KEY, BRANCH_KEY, LAST_ACTIVE_KEY]) localStorage.removeItem(key);
}

export const saveLastActive = () => localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
/** Sesi yang belum punya catatan dihitung mulai sekarang. */
export function readLastActive() {
  const saved = Number(localStorage.getItem(LAST_ACTIVE_KEY));
  if (saved > 0 && saved <= Date.now()) return saved;
  saveLastActive();
  return Date.now();
}

/** Supaya halaman login bisa menjelaskan kenapa sesinya berakhir. */
export const markIdleLogout = () => sessionStorage.setItem(IDLE_LOGOUT_KEY, '1');
export const wasIdleLogout = () => sessionStorage.getItem(IDLE_LOGOUT_KEY) !== null;
export const clearIdleLogout = () => sessionStorage.removeItem(IDLE_LOGOUT_KEY);

/** Cabang yang sedang dibuka Super Admin. null berarti semua cabang. */
export const readBranch = () => localStorage.getItem(BRANCH_KEY);
export const saveBranch = (code: string | null) =>
  code ? localStorage.setItem(BRANCH_KEY, code) : localStorage.removeItem(BRANCH_KEY);

export const rememberCompany = (slug: string) => localStorage.setItem(COMPANY_KEY, slug);
export const loginPath = () => `/${localStorage.getItem(COMPANY_KEY) ?? DEFAULT_COMPANY}/login`;

type RecentCompany = Pick<Company, 'slug' | 'name'>;
/** Usaha yang pernah login atau halaman loginnya pernah dibuka di perangkat ini, yang terbaru di atas. */
export function readRecentCompanies(): RecentCompany[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((company) => typeof company?.slug === 'string' && typeof company?.name === 'string') : [];
  } catch {
    return [];
  }
}
export const addRecentCompany = ({ slug, name }: RecentCompany) =>
  localStorage.setItem(RECENT_KEY, JSON.stringify([{ slug, name }, ...readRecentCompanies().filter((company) => company.slug !== slug)].slice(0, RECENT_MAX)));
