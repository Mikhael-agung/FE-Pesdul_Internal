import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { addRecentCompany, clearSession, readBranch, readStaff, rememberCompany, saveBranch, saveStaff, TOKEN_KEY } from '../lib/session';
import type { Company, Employee } from '../lib/types';

type Credentials = { employee_code: string; pin: string } | { email: string; password: string };
type PinChange = { current_pin: string; pin: string; pin_confirmation: string };
export type CompanyRegistration = { company_name: string; slug: string; owner_name: string; email: string; password: string; password_confirmation: string };
type Session = { token: string; employee: Employee };

type StaffAuthContextValue = {
    staff: Employee | null;
    /** Kode cabang yang dibuka Super Admin. null berarti semua cabang. */
    branch: string | null;
    setBranch: (code: string | null) => void;
    login: (company: string, credentials: Credentials) => Promise<Employee>;
    /** Daftar usaha baru, lalu langsung masuk sebagai pemiliknya. */
    register: (registration: CompanyRegistration) => Promise<Employee>;
    changePin: (change: PinChange) => Promise<Employee>;
    verifyEmail: (code: string) => Promise<void>;
    /** Kirim kode baru. `email` diisi kalau alamat saat mendaftar salah ketik. */
    sendEmailCode: (email?: string) => Promise<void>;
    updateCompany: (company: Company) => void;
    logout: () => Promise<void>;
};

const StaffAuthContext = createContext<StaffAuthContextValue>(null!);
export const useStaff = () => useContext(StaffAuthContext);

export function StaffAuthProvider({ children }: { children: ReactNode }) {
    const queryClient = useQueryClient();
    const [staff, setStaff] = useState<Employee | null>(readStaff);
    const [branch, setBranchState] = useState<string | null>(readBranch);

    const setBranch = useCallback(
        (code: string | null) => {
            saveBranch(code);
            queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'branches' });
            setBranchState(code);
        },
        [queryClient],
    );

    const endSession = useCallback(() => {
        clearSession();
        queryClient.clear();
        setBranchState(null);
        setStaff(null);
    }, [queryClient]);

    // Tab lain keluar (tombol Keluar atau tidak aktif): tab ini tidak boleh terus menampilkan datanya.
    useEffect(() => {
        const onStorage = (event: StorageEvent) => {
            if ((event.key === TOKEN_KEY || event.key === null) && !localStorage.getItem(TOKEN_KEY)) endSession();
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, [endSession]);

    const refresh = useRef<AbortController>(null);

    /** Pembaruan dari perangkat ini lebih baru daripada /me yang masih berjalan, jadi balasan /me dibuang. */
    const applyStaff = (employee: Employee) => {
        refresh.current?.abort();
        saveStaff(employee);
        setStaff(employee);
    };

    // Nama, logo, atau warna usaha bisa diubah pemilik saat perangkat ini masih login.
    useEffect(() => {
        const token = localStorage.getItem(TOKEN_KEY);
        if (!token) return;
        const controller = new AbortController();
        refresh.current = controller;
        api.get('/internal/auth/me', { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted || localStorage.getItem(TOKEN_KEY) !== token) return;
                saveStaff(response.data.data as Employee);
                setStaff(response.data.data as Employee);
            })
            .catch(() => {
                /* data tersimpan tetap dipakai; 401 sudah ditangani interceptor */
            });
        return () => controller.abort();
    }, []);

    // Dicatat dari sesi juga, bukan hanya dari halaman login: usaha yang didaftarkan atau yang sedang login ikut masuk daftar Ganti usaha.
    const company = staff?.company;
    useEffect(() => {
        if (company) addRecentCompany(company);
    }, [company]);

    const startSession = (session: Session) => {
        clearSession();
        localStorage.setItem(TOKEN_KEY, session.token);
        queryClient.clear();
        setBranchState(null);
        applyStaff(session.employee);
        return session.employee;
    };

    const login: StaffAuthContextValue['login'] = async (company, credentials) => {
        const url = 'pin' in credentials ? '/internal/auth/pin' : '/internal/auth/login';
        const response = await api.post(url, credentials, { headers: { 'X-Company': company } });
        return startSession(response.data.data as Session);
    };

    const register: StaffAuthContextValue['register'] = async (registration) => {
        const session = (await api.post('/companies', registration)).data.data as Session;
        rememberCompany(session.employee.company.slug);
        return startSession(session);
    };

    const updateCompany: StaffAuthContextValue['updateCompany'] = (company) => {
        if (!staff) return;
        applyStaff({ ...staff, company });
    };

    const changePin: StaffAuthContextValue['changePin'] = async (change) => {
        const employee = (await api.put('/internal/auth/pin', change)).data.data as Employee;
        applyStaff(employee);
        return employee;
    };

    const verifyEmail: StaffAuthContextValue['verifyEmail'] = async (code) => applyStaff((await api.post('/internal/auth/email/verify', { code })).data.data as Employee);
    const sendEmailCode: StaffAuthContextValue['sendEmailCode'] = async (email) => applyStaff((await api.post('/internal/auth/email/code', { email })).data.data as Employee);

    // Layar dikunci dulu, baru server diberi tahu: server yang lambat atau mati tidak boleh menahan data tetap tampil.
    const logout = async () => {
        const token = localStorage.getItem(TOKEN_KEY);
        endSession();
        if (!token) return;
        await api.post('/internal/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {
            /* token mungkin sudah tidak berlaku; di perangkat ini sudah keluar */
        });
    };

    return (
        <StaffAuthContext.Provider value={{ staff, branch, setBranch, login, register, changePin, verifyEmail, sendEmailCode, updateCompany, logout }}>{children}</StaffAuthContext.Provider>
    );
}
