import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Alert, btnPrimary, Icon, inputCls } from '../components/ui';
import { TicketStage } from '../components/Rail';
import { useBrandTheme } from '../hooks/useBrandTheme';
import { api, parseError } from '../lib/api';
import type { Company } from '../lib/types';
import { waitLabel } from '../lib/format';
import { addRecentCompany, clearIdleLogout, homeFor, rememberCompany, wasIdleLogout } from '../lib/session';

const CODE = { min: 6, max: 20 };
const PIN = { min: 4, max: 8 };

const LOGIN_ERROR: Record<string, string> = {
    PIN_INVALID: 'Kode karyawan atau PIN salah.',
    CREDENTIALS_INVALID: 'Email atau password salah.',
    COMPANY_NOT_FOUND: 'Usaha tidak ditemukan. Periksa alamat halaman ini.',
    TOO_MANY_ATTEMPTS: 'Terlalu banyak percobaan.',
};

type FormProps = {
    locked: boolean;
    /** true bila berhasil masuk. */
    onSubmit: (credentials: Parameters<ReturnType<typeof useStaff>['login']>[1]) => Promise<boolean>;
    onEdit: () => void;
};

function EmployeeForm({ locked, onSubmit, onEdit }: FormProps) {
    const [code, setCode] = useState('');
    const [pin, setPin] = useState('');
    const [active, setActive] = useState<'code' | 'pin'>('code');
    const isCode = active === 'code';
    const canContinue = !locked && (isCode ? code.length >= CODE.min : code.length >= CODE.min && pin.length >= PIN.min);

    const press = useCallback(
        (digit: string) => {
            if (locked) return;
            onEdit();
            if (isCode) setCode((c) => (c.length < CODE.max ? c + digit : c));
            else setPin((p) => (p.length < PIN.max ? p + digit : p));
        },
        [locked, isCode, onEdit],
    );
    const del = useCallback(() => {
        if (locked) return;
        if (isCode) setCode((c) => c.slice(0, -1));
        else setPin((p) => p.slice(0, -1));
    }, [locked, isCode]);

    const next = useCallback(async () => {
        if (!canContinue) return;
        if (isCode) return setActive('pin');
        if (!(await onSubmit({ employee_code: code, pin }))) setPin('');
    }, [canContinue, isCode, code, pin, onSubmit]);

    useEffect(() => {
        const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
            if (/^[0-9]$/.test(keyboardEvent.key)) press(keyboardEvent.key);
            else if (keyboardEvent.key === 'Backspace') del();
            else if (keyboardEvent.key === 'Enter') {
                // Enter pada tombol yang sedang fokus tetap menekan tombol itu (perilaku bawaan browser).
                if (document.activeElement instanceof HTMLButtonElement) return;
                next();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [press, del, next]);

    const keyBase = 'flex h-[clamp(3.25rem,7.5dvh,5.5rem)] items-center justify-center rounded-lg border-b-4 press';
    const keyCls = `${keyBase} digits border-outline-variant bg-surface-container text-3xl font-bold hover:bg-surface-container-high active:bg-surface-container-high disabled:opacity-40`;
    const fieldCls = (on: boolean) =>
        `flex h-14 w-full items-center justify-between gap-3 rounded-lg border px-4 transition-[border-color,box-shadow] ${on ? 'border-primary ring-1 ring-primary' : 'border-outline'}`;
    const caret = !locked && <span aria-hidden className="caret h-6 w-0.5 bg-primary" />;

    return (
        <>
            <div className="mb-4 flex flex-col gap-2">
                <button type="button" onClick={() => setActive('code')} aria-pressed={isCode} className={fieldCls(isCode)}>
                    <span className="shrink-0 text-[15px] font-semibold">Kode karyawan</span>
                    <span className="flex min-w-0 items-center gap-1">
                        <span data-testid="employee-code" className="truncate digits text-xl font-bold">{code}</span>
                        {isCode && caret}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setActive('pin')}
                    disabled={code.length < CODE.min}
                    aria-pressed={!isCode}
                    aria-label={`PIN, ${pin.length} digit dimasukkan`}
                    className={`${fieldCls(!isCode)} disabled:opacity-50`}
                >
                    <span className="text-[15px] font-semibold">PIN</span>
                    <span className="flex items-center gap-2">
                        <span data-testid="pin-dots" className="flex items-center gap-2">
                            {Array.from({ length: pin.length }, (_, i) => (
                                <span key={i} className="pin-dot h-3.5 w-3.5 rounded-full bg-on-surface" />
                            ))}
                        </span>
                        {!isCode && caret}
                    </span>
                </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
                    <button key={k} type="button" onClick={() => press(k)} disabled={locked} className={keyCls}>
                        {k}
                    </button>
                ))}
                <button type="button" onClick={del} disabled={locked} aria-label="Hapus" className={keyCls}>
                    <Icon name="backspace" size={26} />
                </button>
                <button type="button" onClick={() => press('0')} disabled={locked} className={keyCls}>
                    0
                </button>
                {/* Baru berwarna saat isiannya cukup, jadi terlihat kapan bisa ditekan. */}
                <button
                    type="button"
                    onClick={next}
                    disabled={!canContinue}
                    className={`${keyBase} text-lg font-bold ${canContinue ? 'border-black/30 bg-primary-container text-on-primary hover:bg-primary-hover' : 'border-transparent bg-surface-container-low text-outline'}`}
                >
                    {isCode ? 'Lanjut' : 'Masuk'}
                </button>
            </div>
        </>
    );
}

function OwnerForm({ locked, onSubmit, onEdit }: FormProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const submit = (e: FormEvent) => {
        e.preventDefault();
        onSubmit({ email: email.trim(), password });
    };
    const lbl = 'flex flex-col gap-1.5 text-sm font-semibold';
    return (
        <form onSubmit={submit} onChange={onEdit} className="flex flex-col gap-4">
            <label className={lbl}>
                Email
                <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            </label>
            <label className={lbl}>
                Password
                <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
            </label>
            <button type="submit" disabled={locked} className={btnPrimary}>
                Masuk
            </button>
        </form>
    );
}

/** I-01: karyawan masuk dengan kode + PIN, Super Admin dengan email + password. */
export default function Login() {
    const { slug = '' } = useParams();
    const { staff, login } = useStaff();
    const nav = useNavigate();
    const [isOwner, setIsOwner] = useState(false);
    const [err, setErr] = useState('');
    const [isIdleLogout] = useState(wasIdleLogout);
    const [busy, setBusy] = useState(false);
    const [wait, setWait] = useState(0);
    const [isShaking, setIsShaking] = useState(false);

    useEffect(() => rememberCompany(slug), [slug]);
    useEffect(clearIdleLogout, []);

    // Gagal dimuat tidak menghalangi login: tampilannya kembali ke bawaan.
    const brand = useQuery({
        queryKey: ['company', slug],
        retry: false,
        staleTime: Infinity,
        queryFn: async () => (await api.get(`/companies/${encodeURIComponent(slug)}`)).data.data as Company,
    });
    useBrandTheme(staff ? null : brand.data?.primary_color);
    useEffect(() => {
        if (brand.data) addRecentCompany(brand.data);
    }, [brand.data]);

    const isWaiting = wait > 0;
    useEffect(() => {
        if (!isWaiting) return;
        const id = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
        return () => clearInterval(id);
    }, [isWaiting]);

    const clearError = useCallback(() => setErr(''), []);

    const submit: FormProps['onSubmit'] = async (credentials) => {
        setBusy(true);
        setErr('');
        try {
            const employee = await login(slug, credentials);
            nav(homeFor(employee.role), { replace: true });
            return true;
        } catch (x) {
            const p = parseError(x);
            if (p.code === 'TOO_MANY_ATTEMPTS') setWait(p.retryAfter ?? 60);
            setIsShaking(true);
            setErr(LOGIN_ERROR[p.code ?? ''] ?? p.message);
            return false;
        } finally {
            setBusy(false);
        }
    };

    if (staff) return <Navigate to={homeFor(staff.role)} replace />;

    const Form = isOwner ? OwnerForm : EmployeeForm;

    return (
        <TicketStage company={brand.isLoading ? null : brand.data}>
            {/* Pesan salah menempati ruang judul, supaya keypad tidak bergeser saat jari sudah siap menekan. */}
            <div className="mb-3 flex min-h-16 flex-col justify-center">
                <h1 className={err || isIdleLogout ? 'sr-only' : 'call-name text-4xl'}>{isOwner ? 'Masuk sebagai pemilik' : 'Masuk'}</h1>
                {!err && isIdleLogout && <Alert tone="info">Kamu keluar otomatis karena app tidak dipakai 30 menit. Silakan masuk lagi.</Alert>}
                {err && (
                    <Alert>
                        {err}
                        {isWaiting && ` Coba lagi dalam ${waitLabel(wait)}.`}
                    </Alert>
                )}
            </div>

            <div className={isShaking ? 'shake' : undefined} onAnimationEnd={() => setIsShaking(false)}>
                <Form locked={busy || isWaiting} onSubmit={submit} onEdit={clearError} />
            </div>

            <div className="-mx-5 mt-5 border-t-2 border-dashed border-outline-variant px-5 pt-2 sm:-mx-7 sm:px-7">
                <button
                    type="button"
                    onClick={() => {
                        setIsOwner(!isOwner);
                        if (!isWaiting) setErr('');
                    }}
                    className="h-11 w-full text-[15px] font-semibold text-primary"
                >
                    {isOwner ? 'Masuk sebagai karyawan' : 'Masuk sebagai pemilik'}
                </button>
                <Link to="/ganti-usaha" className="flex h-11 items-center justify-center text-[15px] font-semibold text-primary">
                    Ganti usaha
                </Link>
                {isOwner && (
                    <Link to="/daftar" className="flex h-11 items-center justify-center text-[15px] font-semibold text-primary">
                        Daftarkan usaha baru
                    </Link>
                )}
            </div>
        </TicketStage>
    );
}
