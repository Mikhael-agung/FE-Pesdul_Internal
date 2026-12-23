import type { Employee, StaffRole } from './types';

export const TOKEN_KEY = 'pesduls_staff_token';
const STAFF_KEY = 'pesduls_staff';
const COMPANY_KEY = 'pesduls_company';
const BRANCH_KEY = 'pesduls_branch';
const DEFAULT_COMPANY = 'pesdul';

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
  for (const key of [TOKEN_KEY, STAFF_KEY, BRANCH_KEY]) localStorage.removeItem(key);
}

/** Cabang yang sedang dibuka Super Admin. null berarti semua cabang. */
export const readBranch = () => localStorage.getItem(BRANCH_KEY);
export const saveBranch = (code: string | null) =>
  code ? localStorage.setItem(BRANCH_KEY, code) : localStorage.removeItem(BRANCH_KEY);

export const rememberCompany = (slug: string) => localStorage.setItem(COMPANY_KEY, slug);
export const loginPath = () => `/${localStorage.getItem(COMPANY_KEY) ?? DEFAULT_COMPANY}/login`;
