import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { api, friendlyError } from '../lib/api';
import { LOCKED_OUT_TEXT, useIsDown } from '../lib/connection';
import { dateTime, ROLE_LABEL } from '../lib/format';
import { formErrors } from '../lib/formErrors';
import type { DeviceSession } from '../lib/types';
import { Field } from '../components/Field';
import { PrinterSettings } from '../components/Printing';
import { Alert, buttonGhost, buttonPrimary, ErrorBox, Icon, inputClass, Loading } from '../components/ui';

const PIN = { min: undefined, max: 8, newMax: 6, current: 'PIN sekarang', next: 'PIN baru', repeat: 'Ulangi PIN baru', hint: '6 angka. Jangan pakai angka berurutan, berulang, atau kode karyawan.' };
const PASSWORD = { min: 8, max: 255, newMax: 72, current: 'Password sekarang', next: 'Password baru', repeat: 'Ulangi password baru', hint: 'Minimal 8 karakter, berisi huruf dan angka.' };
const EMPTY = { current: '', next: '', repeat: '' };

/** Karyawan mengganti PIN, Super Admin mengganti password. */
function ChangeSecret() {
    const { staff, changePin } = useStaff();
    const isPin = staff?.role !== 'super_admin';
    const text = isPin ? PIN : PASSWORD;
    const secret = isPin ? 'pin' : 'password';
    const queryClient = useQueryClient();
    const [form, setForm] = useState(EMPTY);

    // Isian diambil dari state, bukan argumen mutate: argumen ikut tersimpan di cache mutasi.
    const save = useMutation({
        mutationFn: async () => {
            if (isPin) await changePin({ current_pin: form.current, pin: form.next, pin_confirmation: form.repeat });
            else await api.put('/internal/auth/password', { current_password: form.current, password: form.next, password_confirmation: form.repeat });
        },
        onSuccess: () => {
            setForm(EMPTY);
            queryClient.invalidateQueries({ queryKey: ['sessions'] });
        },
    });
    const errors = formErrors(save.error, [`current_${secret}`, secret]);
    const input = (key: keyof typeof EMPTY, max: number) => ({
        type: 'password',
        required: true,
        maxLength: max,
        inputMode: isPin ? ('numeric' as const) : undefined,
        value: form[key],
        onChange: (event: { target: { value: string } }) => {
            if (save.isSuccess) save.reset();
            setForm({ ...form, [key]: isPin ? event.target.value.replace(/\D/g, '') : event.target.value });
        },
        className: inputClass,
    });

    return (
        <form
            onSubmit={(event: FormEvent) => {
                event.preventDefault();
                save.mutate();
            }}
            className="flex flex-col gap-4 rounded-2xl bg-surface-container-lowest p-5 sm:p-6"
        >
            <div>
                <h2 className="text-lg font-bold">{isPin ? 'Ganti PIN' : 'Ganti password'}</h2>
                <p className="mt-0.5 text-[15px] text-on-surface-variant">Perangkat lain yang memakai akun ini akan dikeluarkan.</p>
            </div>
            <Field label={text.current} error={errors.of(`current_${secret}`)}>
                {(props) => <input {...props} {...input('current', text.max)} autoComplete="current-password" />}
            </Field>
            <Field label={text.next} error={errors.of(secret)} hint={text.hint}>
                {(props) => <input {...props} {...input('next', text.newMax)} minLength={text.min} autoComplete="new-password" />}
            </Field>
            <Field label={text.repeat}>{(props) => <input {...props} {...input('repeat', text.newMax)} autoComplete="new-password" />}</Field>
            {errors.general && <Alert>{errors.general}</Alert>}
            <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={save.isPending} className={buttonPrimary}>
                    {save.isPending ? 'Menyimpan...' : isPin ? 'Simpan PIN' : 'Simpan password'}
                </button>
                <span role="status" className="text-[15px] font-semibold text-ready">
                    {save.isSuccess ? `${isPin ? 'PIN' : 'Password'} sudah diganti.` : ''}
                </span>
            </div>
        </form>
    );
}

function Devices() {
    const queryClient = useQueryClient();
    const sessionsQuery = useQuery({
        queryKey: ['sessions'],
        queryFn: async () => (await api.get('/internal/auth/sessions')).data.data as DeviceSession[],
    });
    const end = useMutation({
        mutationFn: async (id: number) => api.delete(`/internal/auth/sessions/${id}`),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
    });
    return (
        <section aria-label="Perangkat" className="rounded-2xl bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="text-lg font-bold">Perangkat yang sedang login</h2>
            <p className="mt-0.5 text-[15px] text-on-surface-variant">Ada yang tidak kamu kenal? Keluarkan, lalu ganti PIN atau password.</p>
            {end.isError && (
                <div className="mt-3">
                    <Alert>{friendlyError(end.error, { NOT_FOUND: 'Perangkat ini sudah keluar.' })}</Alert>
                </div>
            )}
            {sessionsQuery.isLoading && <Loading />}
            {sessionsQuery.isError && <ErrorBox onRetry={() => sessionsQuery.refetch()} />}
            <ul className="mt-3 divide-y divide-surface-container-high">
                {sessionsQuery.data?.map((session) => (
                    <li key={session.id} data-testid="device-row" className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
                        <Icon name="devices" size={24} />
                        <div className="min-w-48 flex-1">
                            <p className="font-bold wrap-anywhere">{session.device}</p>
                            <p className="text-sm text-on-surface-variant">
                                Masuk {dateTime(session.logged_in_at)}
                                {session.last_used_at && !session.is_current && `, terakhir dipakai ${dateTime(session.last_used_at)}`}
                            </p>
                        </div>
                        {session.is_current ? (
                            <span className="rounded bg-ready-container px-2 py-1 text-sm font-bold text-ready">Perangkat ini</span>
                        ) : (
                            <button onClick={() => confirm(`Keluarkan ${session.device}? Perangkat itu harus login lagi.`) && end.mutate(session.id)} disabled={end.isPending} aria-label={`Keluarkan ${session.device}`} className={buttonGhost}>
                                Keluarkan
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default function Account() {
    const { staff } = useStaff();
    const isDown = useIsDown();
    if (!staff) return null;
    return (
        <div className="flex flex-col gap-5">
            <div>
                <h1 className="call-name text-4xl wrap-anywhere">{staff.name}</h1>
                <p className="mt-1.5 text-[15px] text-on-surface-variant">
                    {ROLE_LABEL[staff.role]}
                    {staff.branch && `, ${staff.branch.name}`}
                    {staff.employee_code && `, kode karyawan ${staff.employee_code}`}
                </p>
            </div>
            {isDown && staff.role === 'kasir' && <Alert>{LOCKED_OUT_TEXT}</Alert>}
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
                <ChangeSecret />
                <div className="flex min-w-0 flex-col gap-4">
                    {/* Dapur tidak mencetak apa pun. */}
                    {staff.role !== 'dapur' && (
                        <section aria-label="Printer struk" className="rounded-2xl bg-surface-container-lowest p-5 sm:p-6">
                            <h2 className="text-lg font-bold">Printer struk</h2>
                            <p className="mb-4 mt-0.5 text-[15px] text-on-surface-variant">Hanya berlaku di perangkat ini.</p>
                            <PrinterSettings />
                        </section>
                    )}
                    <Devices />
                </div>
            </div>
        </div>
    );
}
