import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Alert, buttonGhost, buttonPrimary, inputClass } from '../components/ui';
import { TicketStage } from '../components/Rail';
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
    const [errorMessage, setErrorMessage] = useState('');
    const [busy, setBusy] = useState(false);

    if (!staff) return <Navigate to={loginPath()} replace />;
    if (!staff.must_change_pin) return <Navigate to={homeFor(staff.role)} replace />;

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setErrorMessage('');
        try {
            await changePin(form);
        } catch (caughtError) {
            const parsedError = parseError(caughtError);
            const reasons = Object.values(parsedError.errors ?? {}).flat();
            setErrorMessage(parsedError.code === 'PIN_INVALID' ? 'PIN sekarang salah.' : reasons.join(' ') || parsedError.message);
            setBusy(false);
        }
    };

    return (
        <TicketStage company={staff.company}>
            <h1 className="call-name text-4xl">Buat PIN baru</h1>
            <p className="mb-5 mt-1 text-sm text-on-surface-variant">
                Halo {staff.name}. Ganti PIN awal dari admin dengan 6 angka yang hanya kamu tahu.
            </p>
            <form onSubmit={submit} className="flex flex-col gap-4">
                {FIELDS.map((field) => (
                    <label key={field.key} className="flex flex-col gap-1.5 text-sm font-semibold">
                        {field.label}
                        <input
                            type="password"
                            inputMode="numeric"
                            required
                            maxLength={field.maxLength}
                            autoComplete={field.autoComplete}
                            value={form[field.key]}
                            onChange={(event) => setForm({ ...form, [field.key]: event.target.value.replace(/\D/g, '') })}
                            className={inputClass}
                        />
                    </label>
                ))}
                {errorMessage && <Alert>{errorMessage}</Alert>}
                <button type="submit" disabled={busy} className={buttonPrimary}>
                    {busy ? 'Menyimpan...' : 'Simpan PIN'}
                </button>
                <button type="button" onClick={logout} className={buttonGhost}>
                    Keluar
                </button>
            </form>
        </TicketStage>
    );
}
