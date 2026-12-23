import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { clearSession, readBranch, readStaff, saveBranch, saveStaff, TOKEN_KEY } from '../lib/session';
import type { Employee } from '../lib/types';

type Credentials = { employee_code: string; pin: string } | { email: string; password: string };
type PinChange = { current_pin: string; pin: string; pin_confirmation: string };

type Ctx = {
    staff: Employee | null;
    /** Kode cabang yang dibuka Super Admin. null berarti semua cabang. */
    branch: string | null;
    setBranch: (code: string | null) => void;
    login: (company: string, credentials: Credentials) => Promise<Employee>;
    changePin: (change: PinChange) => Promise<Employee>;
    logout: () => Promise<void>;
};

const StaffAuthContext = createContext<Ctx>(null!);
export const useStaff = () => useContext(StaffAuthContext);

export function StaffAuthProvider({ children }: { children: ReactNode }) {
    const qc = useQueryClient();
    const [staff, setStaff] = useState<Employee | null>(readStaff);
    const [branch, setBranchState] = useState<string | null>(readBranch);

    const setBranch = useCallback(
        (code: string | null) => {
            saveBranch(code);
            qc.removeQueries({ predicate: (query) => query.queryKey[0] !== 'branches' });
            setBranchState(code);
        },
        [qc],
    );

    const login: Ctx['login'] = async (company, credentials) => {
        const url = 'pin' in credentials ? '/internal/auth/pin' : '/internal/auth/login';
        const r = await api.post(url, credentials, { headers: { 'X-Company': company } });
        const session = r.data.data as { token: string; employee: Employee };
        clearSession();
        localStorage.setItem(TOKEN_KEY, session.token);
        saveStaff(session.employee);
        qc.clear();
        setBranchState(null);
        setStaff(session.employee);
        return session.employee;
    };

    const changePin: Ctx['changePin'] = async (change) => {
        const employee = (await api.put('/internal/auth/pin', change)).data.data as Employee;
        saveStaff(employee);
        setStaff(employee);
        return employee;
    };

    const logout = async () => {
        const tokenAtLogout = localStorage.getItem(TOKEN_KEY);
        try {
            await api.post('/internal/auth/logout');
        } catch {
            /* token mungkin sudah tidak berlaku; tetap keluar */
        } finally {
            if (localStorage.getItem(TOKEN_KEY) === tokenAtLogout) {
                clearSession();
                qc.clear();
                setBranchState(null);
                setStaff(null);
            }
        }
    };

    return (
        <StaffAuthContext.Provider value={{ staff, branch, setBranch, login, changePin, logout }}>{children}</StaffAuthContext.Provider>
    );
}
