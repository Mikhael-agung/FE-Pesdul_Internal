import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Alert, buttonGhost, buttonPrimary, inputClass } from '../components/ui';
import { TicketStage } from '../components/Rail';
import { parseError } from '../lib/api';
import { homeFor, loginPath } from '../lib/session';
import { text } from '../lib/language';

const pinFields = () => [
    { key: 'current_pin', label: text.account.currentPin, maxLength: 8, autoComplete: 'current-password' },
    { key: 'pin', label: text.account.newPin, maxLength: 6, autoComplete: 'new-password' },
    { key: 'pin_confirmation', label: text.account.repeatPin, maxLength: 6, autoComplete: 'new-password' },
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
            setErrorMessage(parsedError.code === 'PIN_INVALID' ? text.account.wrongPin : reasons.join(' ') || parsedError.message);
            setBusy(false);
        }
    };

    return (
        <TicketStage company={staff.company}>
            <h1 className="call-name text-4xl">{text.account.createPin}</h1>
            <p className="mb-5 mt-1 text-sm text-on-surface-variant">
                {text.account.createPinHint(staff.name)}
            </p>
            <form onSubmit={submit} className="flex flex-col gap-4">
                {pinFields().map((field) => (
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
                    {busy ? text.common.saving : text.account.savePin}
                </button>
                <button type="button" onClick={logout} className={buttonGhost}>
                    {text.common.signOut}
                </button>
            </form>
        </TicketStage>
    );
}
