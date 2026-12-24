import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Field } from '../components/Field';
import { TicketStage } from '../components/Rail';
import { Alert, buttonGhost, buttonPrimary, inputClass } from '../components/ui';
import { formErrors } from '../lib/formErrors';
import { homeFor, loginPath } from '../lib/session';

const CODE_LENGTH = 6;
const linkClass = 'h-11 text-[15px] font-semibold text-primary disabled:opacity-50';

/** Pemilik usaha baru memasukkan kode dari emailnya sebelum panel terbuka. */
export default function VerifyEmail() {
    const { staff, verifyEmail, sendEmailCode, logout } = useStaff();
    const [code, setCode] = useState('');
    const [email, setEmail] = useState('');
    const [isEditingEmail, setIsEditingEmail] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [notice, setNotice] = useState('');
    const [isBusy, setIsBusy] = useState(false);

    if (!staff) return <Navigate to={loginPath()} replace />;
    if (!staff.email_to_verify) return <Navigate to={homeFor(staff.role)} replace />;

    const errors = formErrors(error, isEditingEmail ? ['email'] : ['code']);
    const run = async (action: () => Promise<unknown>) => {
        setIsBusy(true);
        setError(null);
        setNotice('');
        try {
            await action();
        } catch (caughtError) {
            setError(caughtError);
        } finally {
            setIsBusy(false);
        }
    };
    const submitCode = (event: FormEvent) => {
        event.preventDefault();
        run(() => verifyEmail(code));
    };
    const send = (newEmail?: string) =>
        run(async () => {
            await sendEmailCode(newEmail);
            setCode('');
            setIsEditingEmail(false);
            setNotice('Kode baru sudah dikirim. Kode sebelumnya tidak berlaku lagi.');
        });
    const editEmail = (isEditing: boolean) => {
        setEmail(staff.email_to_verify ?? '');
        setIsEditingEmail(isEditing);
        setError(null);
        setNotice('');
    };

    return (
        <TicketStage company={staff.company}>
            <h1 className="call-name text-4xl">{isEditingEmail ? 'Ganti email' : 'Cek emailmu'}</h1>
            <p className="mb-5 mt-1.5 text-[15px] text-on-surface-variant wrap-anywhere">
                {isEditingEmail ? (
                    'Email ini juga dipakai untuk masuk sebagai pemilik.'
                ) : (
                    <>
                        Masukkan kode 6 angka yang dikirim ke <strong className="text-on-surface">{staff.email_to_verify}</strong>. Belum ada? Cek juga folder spam.
                    </>
                )}
            </p>

            {isEditingEmail ? (
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        send(email.trim());
                    }}
                    className="flex flex-col gap-4"
                >
                    <Field label="Email yang benar" error={errors.of('email')}>
                        {(props) => <input {...props} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={255} autoComplete="email" className={inputClass} />}
                    </Field>
                    {errors.general && <Alert>{errors.general}</Alert>}
                    <button type="submit" disabled={isBusy} className={buttonPrimary}>
                        {isBusy ? 'Mengirim...' : 'Simpan dan kirim kode'}
                    </button>
                    <button type="button" onClick={() => editEmail(false)} className={buttonGhost}>
                        Batal
                    </button>
                </form>
            ) : (
                <form onSubmit={submitCode} className="flex flex-col gap-4">
                    <Field label="Kode verifikasi" error={errors.of('code')}>
                        {(props) => (
                            <input
                                {...props}
                                value={code}
                                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
                                required
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                className={`${inputClass} digits text-2xl font-bold tracking-[0.3em]`}
                            />
                        )}
                    </Field>
                    {errors.general && <Alert>{errors.general}</Alert>}
                    <div role="status">{notice && <Alert tone="info">{notice}</Alert>}</div>
                    <button type="submit" disabled={isBusy || code.length < CODE_LENGTH} className={buttonPrimary}>
                        Verifikasi
                    </button>
                </form>
            )}

            {!isEditingEmail && (
                <div className="mt-3 flex flex-col">
                    <button type="button" onClick={() => send()} disabled={isBusy} className={linkClass}>
                        Kirim ulang kode
                    </button>
                    <button type="button" onClick={() => editEmail(true)} disabled={isBusy} className={linkClass}>
                        Email salah? Ganti
                    </button>
                    <button type="button" onClick={logout} className={linkClass}>
                        Keluar
                    </button>
                </div>
            )}
        </TicketStage>
    );
}
