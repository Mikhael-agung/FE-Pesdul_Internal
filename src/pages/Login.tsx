import { useCallback, useEffect, useLayoutEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Alert, buttonPrimary, Icon, inputClass } from '../components/ui';
import { TicketStage } from '../components/Rail';
import { useBrandTheme } from '../hooks/useBrandTheme';
import { api, parseError } from '../lib/api';
import type { Company } from '../lib/types';
import { waitLabel } from '../lib/format';
import { addRecentCompany, clearIdleLogout, homeFor, rememberCompany, wasIdleLogout } from '../lib/session';
import { text } from '../lib/language';

const CODE = { min: 6, max: 20 };
const PIN = { min: 4, max: 8 };

const loginErrors = (): Record<string, string> => ({
    PIN_INVALID: text.login.wrongPin,
    CREDENTIALS_INVALID: text.login.wrongPassword,
    COMPANY_NOT_FOUND: text.login.businessNotFound,
    TOO_MANY_ATTEMPTS: text.login.tooMany,
});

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
            if (isCode) setCode((current) => (current.length < CODE.max ? current + digit : current));
            else setPin((current) => (current.length < PIN.max ? current + digit : current));
        },
        [locked, isCode, onEdit],
    );
    const deleteDigit = useCallback(() => {
        if (locked) return;
        if (isCode) setCode((current) => current.slice(0, -1));
        else setPin((current) => current.slice(0, -1));
    }, [locked, isCode]);

    const next = useCallback(async () => {
        if (!canContinue) return;
        if (isCode) return setActive('pin');
        if (!(await onSubmit({ employee_code: code, pin }))) setPin('');
    }, [canContinue, isCode, code, pin, onSubmit]);

    // Layout effect: siap sebelum keypad tampil, supaya angka pertama tidak terlewat.
    useLayoutEffect(() => {
        const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
            if (/^[0-9]$/.test(keyboardEvent.key)) press(keyboardEvent.key);
            else if (keyboardEvent.key === 'Backspace') deleteDigit();
            else if (keyboardEvent.key === 'Enter') {
                // Enter pada tombol yang sedang fokus tetap menekan tombol itu (perilaku bawaan browser).
                if (document.activeElement instanceof HTMLButtonElement) return;
                next();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [press, deleteDigit, next]);

    const keyBase = 'flex h-[clamp(3.25rem,7.5dvh,5.5rem)] items-center justify-center rounded-lg border-b-4 press';
    const keyClass = `${keyBase} digits border-outline-variant bg-surface-container text-3xl font-bold hover:bg-surface-container-high active:bg-surface-container-high disabled:opacity-40`;
    const fieldClass = (on: boolean) =>
        `flex h-14 w-full items-center justify-between gap-3 rounded-lg border px-4 transition-[border-color,box-shadow] ${on ? 'border-primary ring-1 ring-primary' : 'border-outline'}`;
    const caret = !locked && <span aria-hidden className="caret h-6 w-0.5 bg-primary" />;

    return (
        <>
            <div className="mb-4 flex flex-col gap-2">
                <button type="button" onClick={() => setActive('code')} aria-pressed={isCode} className={fieldClass(isCode)}>
                    <span className="shrink-0 text-[15px] font-semibold">{text.common.employeeCode}</span>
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
                    aria-label={text.login.pinEntered(pin.length)}
                    className={`${fieldClass(!isCode)} disabled:opacity-50`}
                >
                    <span className="text-[15px] font-semibold">PIN</span>
                    <span className="flex items-center gap-2">
                        <span data-testid="pin-dots" className="flex items-center gap-2">
                            {Array.from({ length: pin.length }, (_unused, index) => (
                                <span key={index} className="pin-dot h-3.5 w-3.5 rounded-full bg-on-surface" />
                            ))}
                        </span>
                        {!isCode && caret}
                    </span>
                </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((keyDigit) => (
                    <button key={keyDigit} type="button" onClick={() => press(keyDigit)} disabled={locked} className={keyClass}>
                        {keyDigit}
                    </button>
                ))}
                <button type="button" onClick={deleteDigit} disabled={locked} aria-label={text.login.deleteDigit} className={keyClass}>
                    <Icon name="backspace" size={26} />
                </button>
                <button type="button" onClick={() => press('0')} disabled={locked} className={keyClass}>
                    0
                </button>
                {/* Baru berwarna saat isiannya cukup, jadi terlihat kapan bisa ditekan. */}
                <button
                    type="button"
                    onClick={next}
                    disabled={!canContinue}
                    className={`${keyBase} text-lg font-bold ${canContinue ? 'border-black/30 bg-primary-container text-on-primary hover:bg-primary-hover' : 'border-transparent bg-surface-container-low text-outline'}`}
                >
                    {isCode ? text.login.next : text.login.signIn}
                </button>
            </div>
        </>
    );
}

function OwnerForm({ locked, onSubmit, onEdit }: FormProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const submit = (event: FormEvent) => {
        event.preventDefault();
        onSubmit({ email: email.trim(), password });
    };
    const labelClass = 'flex flex-col gap-1.5 text-sm font-semibold';
    return (
        <form onSubmit={submit} onChange={onEdit} className="flex flex-col gap-4">
            <label className={labelClass}>
                Email
                <input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} />
            </label>
            <label className={labelClass}>
                Password
                <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} />
            </label>
            <button type="submit" disabled={locked} className={buttonPrimary}>
                {text.login.signIn}
            </button>
        </form>
    );
}

/** I-01: karyawan masuk dengan kode + PIN, Super Admin dengan email + password. */
export default function Login() {
    const { slug = '' } = useParams();
    const { staff, login } = useStaff();
    const navigate = useNavigate();
    const [isOwner, setIsOwner] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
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
        const id = setInterval(() => setWait((secondsLeft) => Math.max(0, secondsLeft - 1)), 1000);
        return () => clearInterval(id);
    }, [isWaiting]);

    const clearError = useCallback(() => setErrorMessage(''), []);

    const submit: FormProps['onSubmit'] = async (credentials) => {
        setBusy(true);
        setErrorMessage('');
        try {
            const employee = await login(slug, credentials);
            navigate(homeFor(employee.role), { replace: true });
            return true;
        } catch (caughtError) {
            const current = parseError(caughtError);
            if (current.code === 'TOO_MANY_ATTEMPTS') setWait(current.retryAfter ?? 60);
            setIsShaking(true);
            setErrorMessage(loginErrors()[current.code ?? ''] ?? current.message);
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
                <h1 className={errorMessage || isIdleLogout ? 'sr-only' : 'call-name text-4xl'}>{isOwner ? text.login.signInAsOwner : text.login.signIn}</h1>
                {!errorMessage && isIdleLogout && <Alert tone="info">{text.login.idle}</Alert>}
                {errorMessage && (
                    <Alert>
                        {errorMessage}
                        {isWaiting && text.login.tryAgainIn(waitLabel(wait))}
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
                        if (!isWaiting) setErrorMessage('');
                    }}
                    className="h-11 w-full text-[15px] font-semibold text-primary"
                >
                    {isOwner ? text.login.signInAsEmployee : text.login.signInAsOwner}
                </button>
                <Link to="/ganti-usaha" className="flex h-11 items-center justify-center text-[15px] font-semibold text-primary">
                    {text.login.switchBusiness}
                </Link>
                {isOwner && (
                    <Link to="/daftar" className="flex h-11 items-center justify-center text-[15px] font-semibold text-primary">
                        {text.login.registerBusiness}
                    </Link>
                )}
            </div>
        </TicketStage>
    );
}
