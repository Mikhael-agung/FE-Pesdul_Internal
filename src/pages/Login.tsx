import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { homeFor, parseError } from '../lib/api';
import { Alert, Icon } from '../components/ui';

const MIN = 4;
const MAX = 8;

export default function Pin() {
    const { role, loginPin } = useStaff();
    const nav = useNavigate();
    const [pin, setPin] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const [wait, setWait] = useState(0);
    const [shake, setShake] = useState(false);

    useEffect(() => {
        if (wait <= 0) return;
        const id = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
        return () => clearInterval(id);
    }, [wait > 0]); // eslint-disable-line react-hooks/exhaustive-deps

    const locked = busy || wait > 0;

    const press = useCallback(
        (d: string) => {
            if (locked) return;
            setErr('');
            setPin((p) => (p.length < MAX ? p + d : p));
        },
        [locked],
    );
    const del = useCallback(() => {
        if (locked) return;
        setPin((p) => p.slice(0, -1));
    }, [locked]);

    const submit = useCallback(async () => {
        if (locked || pin.length < MIN) return;
        setBusy(true);
        setErr('');
        try {
            const r = await loginPin(pin);
            nav(homeFor(r), { replace: true });
        } catch (x) {
            const p = parseError(x);
            setPin('');
            setShake(true);
            setTimeout(() => setShake(false), 350);
            if (p.code === 'TOO_MANY_ATTEMPTS') {
                setWait(p.retryAfter ?? 60);
                setErr('Terlalu banyak percobaan.');
            } else if (p.code === 'PIN_INVALID') {
                setErr('PIN salah.');
            } else {
                setErr(p.message);
            }
        } finally {
            setBusy(false);
        }
    }, [locked, pin, loginPin, nav]);

    useEffect(() => {
        const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
            if (/^[0-9]$/.test(keyboardEvent.key)) press(keyboardEvent.key);
            else if (keyboardEvent.key === 'Backspace') del();
            else if (keyboardEvent.key === 'Enter') {
                // Enter pada tombol keypad yang sedang fokus tetap menekan tombol itu (perilaku bawaan browser).
                const focusedElement = document.activeElement;
                if (focusedElement instanceof HTMLElement && focusedElement.closest('[data-keypad]')) return;
                submit();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [press, del, submit]);

    if (role) return <Navigate to={homeFor(role)} replace />;

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const keyCls =
        'flex h-16 items-center justify-center rounded-2xl bg-surface-container-lowest font-headline text-2xl font-extrabold shadow-sm transition-all active:scale-95 active:bg-secondary-fixed disabled:opacity-40 sm:h-20';

    return (
        <div className="flex min-h-dvh items-center justify-center p-4">
            <main className="w-full max-w-xs">
                <div className="mb-6 flex flex-col items-center text-center">
                    <img src="/logo-icon.svg" alt="" className="mb-3 h-16 w-16 drop-shadow-lg" />
                    <h1 className="font-headline text-2xl font-extrabold tracking-tight">PESDUL'S Internal</h1>
                    <p className="mt-1 text-sm font-semibold text-primary">Masukkan PIN</p>
                </div>

                <div
                    data-testid="pin-dots"
                    aria-label={`${pin.length} digit dimasukkan`}
                    className={`mb-4 flex h-6 items-center justify-center gap-3 ${shake ? 'shake' : ''}`}
                >
                    {Array.from({ length: Math.max(MIN, pin.length) }).map((_, i) => (
                        <span key={i} className={`h-3.5 w-3.5 rounded-full transition-colors ${i < pin.length ? 'bg-primary' : 'bg-outline-variant'}`} />
                    ))}
                </div>

                <div className="mb-3 min-h-10">
                    {err && (
                        <Alert>
                            {err}
                            {wait > 0 && ` Coba lagi dalam ${wait} detik.`}
                        </Alert>
                    )}
                </div>

                <div data-keypad className="grid grid-cols-3 gap-3">
                    {keys.map((k) => (
                        <button key={k} onClick={() => press(k)} disabled={locked} className={keyCls}>
                            {k}
                        </button>
                    ))}
                    <button onClick={del} disabled={locked} aria-label="Hapus" className={keyCls}>
                        <Icon name="backspace" size={26} />
                    </button>
                    <button onClick={() => press('0')} disabled={locked} className={keyCls}>
                        0
                    </button>
                    <button
                        onClick={submit}
                        disabled={locked || pin.length < MIN}
                        aria-label="Masuk"
                        className="flex h-16 items-center justify-center rounded-2xl bg-primary text-on-primary shadow-sm transition-all active:scale-95 disabled:opacity-40 sm:h-20"
                    >
                        <Icon name={busy ? 'progress_activity' : 'login'} size={26} />
                    </button>
                </div>
            </main>
        </div>
    );
}
