import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Field } from '../components/Field';
import { TicketStage } from '../components/Rail';
import { Alert, buttonGhost, buttonPrimary, inputClass } from '../components/ui';
import { formErrors } from '../lib/formErrors';
import { homeFor, loginPath } from '../lib/session';
import { text } from '../lib/language';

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
            setNotice(text.verify.sent);
        });
    const editEmail = (isEditing: boolean) => {
        setEmail(staff.email_to_verify ?? '');
        setIsEditingEmail(isEditing);
        setError(null);
        setNotice('');
    };

    return (
        <TicketStage company={staff.company}>
            <h1 className="call-name text-4xl">{isEditingEmail ? text.verify.changeEmail : text.verify.checkEmail}</h1>
            <p className="mb-5 mt-1.5 text-[15px] text-on-surface-variant wrap-anywhere">
                {isEditingEmail ? (
                    text.verify.emailHint
                ) : (
                    <>
                        {text.verify.enterCode} <strong className="text-on-surface">{staff.email_to_verify}</strong>{text.verify.checkSpam}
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
                    <Field label={text.verify.correctEmail} error={errors.of('email')}>
                        {(props) => <input {...props} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={255} autoComplete="email" className={inputClass} />}
                    </Field>
                    {errors.general && <Alert>{errors.general}</Alert>}
                    <button type="submit" disabled={isBusy} className={buttonPrimary}>
                        {isBusy ? text.verify.sending : text.verify.saveAndSend}
                    </button>
                    <button type="button" onClick={() => editEmail(false)} className={buttonGhost}>
                        {text.common.cancel}
                    </button>
                </form>
            ) : (
                <form onSubmit={submitCode} className="flex flex-col gap-4">
                    <Field label={text.verify.code} error={errors.of('code')}>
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
                        {text.verify.verify}
                    </button>
                </form>
            )}

            {!isEditingEmail && (
                <div className="mt-3 flex flex-col">
                    <button type="button" onClick={() => send()} disabled={isBusy} className={linkClass}>
                        {text.verify.resend}
                    </button>
                    <button type="button" onClick={() => editEmail(true)} disabled={isBusy} className={linkClass}>
                        {text.verify.wrongEmail}
                    </button>
                    <button type="button" onClick={logout} className={linkClass}>
                        {text.common.signOut}
                    </button>
                </div>
            )}
        </TicketStage>
    );
}
