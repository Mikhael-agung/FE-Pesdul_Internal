import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Alert, btnGhost, btnPrimary, inputCls } from '../components/ui';
import { parseError } from '../lib/api';
import { homeFor, loginPath } from '../lib/session';

const FIELDS = [
    { key: 'current_pin', label: 'PIN sekarang', maxLength: 8, autoComplete: 'current-password' },
    { key: 'pin', label: 'PIN baru', maxLength: 6, autoComplete: 'new-password' },
    { key: 'pin_confirmation', label: 'Ulangi PIN baru', maxLength: 6, autoComplete: 'new-password' },
] as const;

/** PIN awal dari admin wajib diganti sebelum membuka halaman lain. */
export default function NewPin() {
    const { staff, changePin, logout } = useStaff();
    const [form, setForm] = useState({ current_pin: '', pin: '', pin_confirmation: '' });
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);

    if (!staff) return <Navigate to={loginPath()} replace />;
    if (!staff.must_change_pin) return <Navigate to={homeFor(staff.role)} replace />;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
            await changePin(form);
        } catch (x) {
            const p = parseError(x);
            const reasons = Object.values(p.errors ?? {}).flat();
            setErr(p.code === 'PIN_INVALID' ? 'PIN sekarang salah.' : reasons.join(' ') || p.message);
            setBusy(false);
        }
    };

    return (
        <div className="flex min-h-dvh items-center justify-center p-4">
            <main className="w-full max-w-xs">
                <h1 className="font-headline text-2xl font-extrabold tracking-tight">Buat PIN baru</h1>
                <p className="mb-5 mt-1 text-sm text-on-surface-variant">
                    Halo {staff.name}. Ganti PIN awal dari admin dengan 6 angka yang hanya kamu tahu.
                </p>
                <form onSubmit={submit} className="flex flex-col gap-4">
                    {FIELDS.map((f) => (
                        <label key={f.key} className="flex flex-col gap-1.5 text-sm font-semibold">
                            {f.label}
                            <input
                                type="password"
                                inputMode="numeric"
                                required
                                maxLength={f.maxLength}
                                autoComplete={f.autoComplete}
                                value={form[f.key]}
                                onChange={(e) => setForm({ ...form, [f.key]: e.target.value.replace(/\D/g, '') })}
                                className={inputCls}
                            />
                        </label>
                    ))}
                    {err && <Alert>{err}</Alert>}
                    <button type="submit" disabled={busy} className={btnPrimary}>
                        {busy ? 'Menyimpan...' : 'Simpan PIN'}
                    </button>
                    <button type="button" onClick={logout} className={btnGhost}>
                        Keluar
                    </button>
                </form>
            </main>
        </div>
    );
}
