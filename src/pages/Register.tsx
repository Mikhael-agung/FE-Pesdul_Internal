import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { formErrors } from '../lib/formErrors';
import { homeFor, loginPath } from '../lib/session';
import { Field } from '../components/Field';
import { TicketStage } from '../components/Rail';
import { Alert, buttonPrimary, inputClass } from '../components/ui';

const EMPTY = { company_name: '', slug: '', owner_name: '', email: '', password: '', password_confirmation: '' };
const SLUG_MAX = 40;
const slugify = (text: string) =>
    text
        .normalize('NFKD')
        .toLowerCase()
        .replace(/[\u0300-\u036f'’]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, SLUG_MAX)
        .replace(/^-+|-+$/g, '');

/** Pendaftaran usaha baru, tanpa login. */
export default function Register() {
    const { staff, register } = useStaff();
    const navigate = useNavigate();
    const [form, setForm] = useState(EMPTY);
    const [isSlugEdited, setIsSlugEdited] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [isBusy, setIsBusy] = useState(false);

    if (staff) return <Navigate to={homeFor(staff.role)} replace />;

    const errors = formErrors(error, Object.keys(EMPTY));
    const set = (key: keyof typeof EMPTY) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setIsBusy(true);
        setError(null);
        try {
            const owner = await register({ ...form, company_name: form.company_name.trim(), owner_name: form.owner_name.trim(), email: form.email.trim() });
            navigate(homeFor(owner.role), { replace: true });
        } catch (caughtError) {
            setError(caughtError);
            setIsBusy(false);
        }
    };

    return (
        <TicketStage>
            <h1 className="call-name text-4xl">Daftar usaha</h1>
            <p className="mb-5 mt-1.5 text-[15px] text-on-surface-variant">Akun pemilik dan cabang pertama langsung dibuat.</p>
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label="Nama usaha" error={errors.of('company_name')}>
                    {(props) => (
                        <input
                            {...props}
                            value={form.company_name}
                            onChange={(event) => setForm({ ...form, company_name: event.target.value, slug: isSlugEdited ? form.slug : slugify(event.target.value) })}
                            required
                            maxLength={100}
                            autoComplete="organization"
                            className={inputClass}
                        />
                    )}
                </Field>
                <Field label="Alamat usaha" error={errors.of('slug')} hint={`Halaman login: ${window.location.host}/${form.slug || 'nama-usaha'}/login. Tidak bisa diganti nanti.`}>
                    {(props) => (
                        <input
                            {...props}
                            value={form.slug}
                            onChange={(event) => {
                                setIsSlugEdited(true);
                                setForm({ ...form, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') });
                            }}
                            required
                            minLength={3}
                            maxLength={SLUG_MAX}
                            autoCapitalize="none"
                            autoComplete="off"
                            spellCheck={false}
                            className={inputClass}
                        />
                    )}
                </Field>
                <Field label="Nama pemilik" error={errors.of('owner_name')}>
                    {(props) => <input {...props} value={form.owner_name} onChange={set('owner_name')} required maxLength={100} autoComplete="name" className={inputClass} />}
                </Field>
                <Field label="Email" error={errors.of('email')}>
                    {(props) => <input {...props} type="email" value={form.email} onChange={set('email')} required maxLength={255} autoComplete="username" className={inputClass} />}
                </Field>
                <Field label="Password" error={errors.of('password')} hint="Minimal 8 karakter, berisi huruf dan angka.">
                    {(props) => <input {...props} type="password" value={form.password} onChange={set('password')} required minLength={8} maxLength={72} autoComplete="new-password" className={inputClass} />}
                </Field>
                <Field label="Ulangi password" error={errors.of('password_confirmation')}>
                    {(props) => <input {...props} type="password" value={form.password_confirmation} onChange={set('password_confirmation')} required maxLength={72} autoComplete="new-password" className={inputClass} />}
                </Field>
                {errors.general && <Alert>{errors.general}</Alert>}
                <button type="submit" disabled={isBusy} className={buttonPrimary}>
                    {isBusy ? 'Mendaftarkan...' : 'Daftar'}
                </button>
            </form>
            <Link to={loginPath()} className="mt-3 flex h-11 items-center justify-center text-[15px] font-semibold text-primary">
                Sudah punya usaha? Masuk
            </Link>
        </TicketStage>
    );
}
