import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { useBranches } from '../../hooks/useBranches';
import { api, friendlyError } from '../../lib/api';
import { ROLE_LABEL } from '../../lib/format';
import { formErrors } from '../../lib/formErrors';
import type { EmployeeWithPin, ManagedEmployee, StaffRole } from '../../lib/types';
import { Field, FormFooter } from '../../components/Field';
import { Alert, btnGhost, btnPrimary, Empty, ErrorBox, Icon, inputCls, Loading, Modal, Toggle } from '../../components/ui';

type BranchRole = Exclude<StaffRole, 'super_admin'>;
const ROLES: BranchRole[] = ['kasir', 'dapur', 'admin'];

const FIELDS = ['name', 'role', 'branch_id', 'joined_year', 'is_active'];
const ERRORS = {
  EMPLOYEE_FORBIDDEN: 'Hanya Super Admin yang bisa me-reset PIN admin.',
  NOT_FOUND: 'Karyawan tidak ditemukan. Muat ulang halaman ini.',
};

function EmployeeForm({ employee, onClose, onCreated }: { employee: ManagedEmployee | null; onClose: () => void; onCreated: (created: EmployeeWithPin) => void }) {
  const qc = useQueryClient();
  const { branch: openBranch } = useStaff();
  const branches = useBranches();
  const [name, setName] = useState(employee?.name ?? '');
  const [role, setRole] = useState<string>(employee?.role ?? '');
  const [chosenBranch, setChosenBranch] = useState(employee?.branch?.id ?? null);
  const [year, setYear] = useState('');
  const [isActive, setIsActive] = useState(employee?.is_active ?? true);

  // Karyawan baru: cabang yang sedang dibuka langsung terpilih.
  const branchId = chosenBranch ?? branches.data?.find((b) => b.code === openBranch)?.id ?? '';

  const changes = employee && {
    ...(name.trim() !== employee.name && { name: name.trim() }),
    ...(role !== employee.role && { role }),
    ...(branchId !== employee.branch?.id && { branch_id: branchId }),
    ...(isActive !== employee.is_active && { is_active: isActive }),
  };

  const save = useMutation({
    mutationFn: async () => {
      if (employee) {
        await api.patch(`/internal/employees/${employee.id}`, changes);
        return;
      }
      const body = { name: name.trim(), role, branch_id: branchId, ...(year && { joined_year: Number(year) }) };
      // Tidak dikembalikan dari sini: hasil mutasi ikut tersimpan di cache, padahal isinya PIN.
      onCreated((await api.post('/internal/employees', body)).data.data as EmployeeWithPin);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      onClose();
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (employee && changes) {
      if (Object.keys(changes).length === 0) return onClose();
      if (changes.is_active === false) {
        if (!confirm(`Nonaktifkan ${employee.name}? Karyawan ini langsung dikeluarkan dari semua perangkat dan tidak bisa login lagi sampai diaktifkan.`)) return;
      } else if ('role' in changes || 'branch_id' in changes || 'is_active' in changes) {
        if (!confirm(`Simpan perubahan ${employee.name}? Karyawan ini akan dikeluarkan dari semua perangkat dan harus login lagi.`)) return;
      }
    }
    save.mutate();
  };

  const errors = formErrors(save.error, FIELDS, ERRORS);

  return (
    <Modal title={employee ? 'Ubah Karyawan' : 'Tambah Karyawan'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Nama" error={errors.of('name')}>
          {(props) => <input {...props} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoComplete="off" className={inputCls} />}
        </Field>
        <Field label="Peran" error={errors.of('role')}>
          {(props) => (
            <select {...props} value={role} onChange={(e) => setRole(e.target.value)} required className={inputCls}>
              <option value="" disabled>
                Pilih peran
              </option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Cabang" error={errors.of('branch_id')}>
          {(props) => (
            <select {...props} value={branchId} onChange={(e) => setChosenBranch(e.target.value)} required disabled={!branches.data} className={inputCls}>
              <option value="" disabled>
                {branches.isLoading ? 'Memuat cabang...' : 'Pilih cabang'}
              </option>
              {branches.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {!b.is_active && ' (nonaktif)'}
                </option>
              ))}
            </select>
          )}
        </Field>
        {branches.isError && <ErrorBox text="Gagal memuat cabang." onRetry={() => branches.refetch()} />}

        {employee ? (
          <div className="flex items-center justify-between gap-4 rounded-md bg-surface-container-low p-3">
            <div>
              <p className="text-sm font-semibold">Aktif</p>
              <p className="text-sm text-on-surface-variant">Karyawan nonaktif tidak bisa login.</p>
              {errors.of('is_active') && <p className="text-sm font-semibold text-error">{errors.of('is_active')}</p>}
            </div>
            <Toggle label="Aktif" checked={isActive} onChange={setIsActive} />
          </div>
        ) : (
          <Field label="Tahun masuk (opsional)" error={errors.of('joined_year')} hint="Kosongkan untuk tahun ini. Ikut membentuk kode karyawan.">
            {(props) => (
              <input {...props} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))} maxLength={4} placeholder={String(new Date().getFullYear())} className={inputCls} />
            )}
          </Field>
        )}

        <FormFooter error={errors.general} isBusy={save.isPending} isDisabled={!branches.data} onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** PIN tidak bisa dibaca lagi setelah dialog ini ditutup, jadi hanya tombol yang bisa menutupnya. */
function InitialPinDialog({ issued, onClose }: { issued: EmployeeWithPin; onClose: () => void }) {
  const { employee, initial_pin: pin } = issued;
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');

  const copyBoth = async () => {
    try {
      await navigator.clipboard.writeText(`Kode karyawan: ${employee.employee_code}\nPIN awal: ${pin}`);
      setCopy('done');
    } catch {
      // Clipboard tidak tersedia bila aplikasi dibuka tanpa HTTPS.
      setCopy('failed');
    }
  };

  return (
    <Modal title={`PIN awal ${employee.name}`} onClose={onClose} persistent>
      <div className="flex flex-col gap-4">
        <dl className="grid gap-4 rounded-md bg-surface-container-low p-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-on-surface-variant">Kode karyawan</dt>
            <dd data-testid="issued-code" className="call-name digits mt-1.5 select-all text-4xl">
              {employee.employee_code}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-on-surface-variant">PIN awal</dt>
            <dd data-testid="issued-pin" className="call-name digits mt-1.5 select-all text-4xl">
              {pin}
            </dd>
          </div>
        </dl>
        <div role="alert" className="rounded-md bg-late p-3 text-sm text-on-late">
          <p className="font-bold">PIN ini hanya muncul sekali.</p>
          <p className="mt-0.5">Salin sebelum menutup. PIN berlaku 7 hari dan wajib diganti saat {employee.name} login pertama kali.</p>
        </div>
        {copy === 'failed' && <Alert>Browser menolak menyalin. Catat kode dan PIN di atas secara manual.</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Selesai
          </button>
          <button type="button" onClick={copyBoth} className={btnPrimary}>
            <Icon name={copy === 'done' ? 'check' : 'content_copy'} />
            <span aria-live="polite">{copy === 'done' ? 'Tersalin' : 'Salin kode & PIN'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function Employees() {
  const { staff } = useStaff();
  const canManage = staff?.role === 'super_admin';
  const qc = useQueryClient();
  const [form, setForm] = useState<ManagedEmployee | 'new' | null>(null);
  // Hanya di memori halaman ini, hilang begitu dialog ditutup.
  const [issued, setIssued] = useState<EmployeeWithPin | null>(null);

  const q = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await api.get('/internal/employees')).data.data as ManagedEmployee[],
  });

  const resetPin = useMutation({
    mutationFn: async (employee: ManagedEmployee) => {
      setIssued((await api.post(`/internal/employees/${employee.id}/reset-pin`)).data.data as EmployeeWithPin);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['employees'] }),
  });
  const askReset = (employee: ManagedEmployee) => {
    if (confirm(`Reset PIN ${employee.name}? PIN lama tidak berlaku lagi dan karyawan ini dikeluarkan dari semua perangkat.`)) resetPin.mutate(employee);
  };

  const list = q.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">Karyawan</h1>
        {canManage && (
          <button onClick={() => setForm('new')} className={btnPrimary}>
            <Icon name="person_add" />
            Tambah Karyawan
          </button>
        )}
      </div>

      {resetPin.isError && <Alert>{friendlyError(resetPin.error, ERRORS)}</Alert>}
      {q.isLoading && <Loading />}
      {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
      {q.isSuccess && list.length === 0 && (
        <Empty icon="badge" text={canManage ? 'Belum ada karyawan di sini. Tambahkan untuk membuat kode dan PIN awalnya.' : 'Belum ada karyawan di cabang ini.'} />
      )}

      {list.length > 0 && (
        <ul className="divide-y divide-surface-container-high rounded-2xl bg-surface-container-lowest">
          {list.map((e) => {
            // Admin yang bisa me-reset PIN admin lain bisa masuk sebagai admin itu.
            const canReset = canManage || e.role === 'kasir' || e.role === 'dapur';
            return (
              <li
                key={e.id}
                data-testid="employee-row"
                className="grid items-center gap-x-4 gap-y-3 p-4 lg:grid-cols-[minmax(0,1.6fr)_6rem_5rem_minmax(0,1fr)_minmax(0,1.3fr)_15rem]"
              >
                <p className={`text-base font-bold wrap-anywhere ${e.is_active ? '' : 'text-on-surface-variant'}`}>{e.name}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[15px] lg:contents">
                  <span className="digits font-semibold">{e.employee_code}</span>
                  <span>{ROLE_LABEL[e.role]}</span>
                  <span className="wrap-anywhere">{e.branch?.name ?? '-'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                  <span className={`rounded px-2 py-1 ${e.is_active ? 'bg-ready-container text-ready' : 'bg-surface-container-high text-on-surface'}`}>{e.is_active ? 'Aktif' : 'Nonaktif'}</span>
                  {e.must_change_pin && <span className="rounded bg-late px-2 py-1 text-on-late">Belum ganti PIN</span>}
                </div>
                <div className="flex gap-2 empty:hidden lg:justify-end">
                  {canReset && (
                    <button onClick={() => askReset(e)} disabled={resetPin.isPending} aria-label={`Reset PIN ${e.name}`} className={btnGhost}>
                      Reset PIN
                    </button>
                  )}
                  {canManage && (
                    <button onClick={() => setForm(e)} aria-label={`Ubah ${e.name}`} className={btnGhost}>
                      Ubah
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form && <EmployeeForm employee={form === 'new' ? null : form} onClose={() => setForm(null)} onCreated={setIssued} />}
      {issued && <InitialPinDialog issued={issued} onClose={() => setIssued(null)} />}
    </div>
  );
}
