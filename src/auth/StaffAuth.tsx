import { createContext, useContext, useState, type ReactNode } from 'react';
import { api, ROLE_KEY, TOKEN_KEY } from '../lib/api';
import type { StaffRole } from '../lib/types';

type Ctx = {
    role: StaffRole | null;
    loginPin: (pin: string) => Promise<StaffRole>;
    logout: () => Promise<void>;
};

const StaffAuthContext = createContext<Ctx>(null!);
export const useStaff = () => useContext(StaffAuthContext);

const readRole = (): StaffRole | null => {
    if (!localStorage.getItem(TOKEN_KEY)) return null;
    const r = localStorage.getItem(ROLE_KEY);
    return r === 'kasir' || r === 'dapur' || r === 'admin' ? r : null;
};

export function StaffAuthProvider({ children }: { children: ReactNode }) {
    const [role, setRole] = useState<StaffRole | null>(readRole);

    const loginPin: Ctx['loginPin'] = async (pin) => {
        const r = await api.post('/internal/auth/pin', { pin });
        const d = r.data.data as { role: StaffRole; token: string };
        localStorage.setItem(TOKEN_KEY, d.token);
        localStorage.setItem(ROLE_KEY, d.role);
        setRole(d.role);
        return d.role;
    };

    const logout = async () => {
        const tokenAtLogout = localStorage.getItem(TOKEN_KEY);
        try {
            await api.post('/internal/auth/logout');
        } catch {
            /* token mungkin sudah tidak berlaku; tetap keluar */
        } finally {
            if(localStorage.getItem(TOKEN_KEY) === tokenAtLogout) {
                localStorage.removeItem(TOKEN_KEY);
                localStorage.removeItem(ROLE_KEY);
                setRole(null);
            }
        }
    };

    return <StaffAuthContext.Provider value={{ role, loginPin, logout }}>{children}</StaffAuthContext.Provider>;
}
