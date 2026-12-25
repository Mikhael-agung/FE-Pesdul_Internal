import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { useBranches } from '../../hooks/useBranches';
import { api, friendlyError } from '../../lib/api';
import { ROLE_LABEL } from '../../lib/format';
import { formErrors } from '../../lib/formErrors';
import type { EmployeeWithPin, ManagedEmployee, StaffRole } from '../../lib/types';
import { Field, FormFooter } from '../../components/Field';
import { Alert, buttonGhost, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, Modal, Toggle } from '../../components/ui';

type BranchRole = Exclude<StaffRole, 'super_admin'>;
const ROLES: BranchRole[] = ['kasir', 'dapur', 'admin'];

const FIELDS = ['name', 'role', 'branch_id', 'joined_year', 'is_active'];
const ERRORS = {
  EMPLOYEE_FORBIDDEN: 'Hanya Super Admin yang bisa me-reset PIN admin.',
  NOT_FOUND: 'Karyawan tidak ditemukan. Muat ulang halaman ini.',
};

function EmployeeForm({ employee, onClose, onCreated }: { employee: ManagedEmployee | null; onClose: () => void; onCreated: (created: EmployeeWithPin) => void }) {
  const queryClient = useQueryClient();
  const { branch: openBranch } = useStaff();
  const branches = useBranches();
  const [name, setName] = useState(employee?.name ?? '');
  const [role, setRole] = useState<string>(employee?.role ?? '');
  const [chosenBranch, setChosenBranch] = useState<string | null>(null);
  const [year, setYear] = useState('');
  const [isActive, setIsActive] = useState(employee?.is_active ?? true);

  // Karyawan baru: cabang yang sedang dibuka langsung terpilih.
  const branchId = chosenBranch ?? branches.data?.find((branch) => branch.code === openBranch)?.id ?? '';

  const changes = employee && {
    ...(name.trim() !== employee.name && { name: name.trim() }),
    ...(role !== employee.role && { role }),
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
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      onClose();
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (employee && changes) {
      if (Object.keys(changes).length === 0) return onClose();
      if (changes.is_active === false) {
        if (!confirm(`Nonaktifkan ${employee.name}? Karyawan ini langsung dikeluarkan dari semua perangkat dan tidak bisa login lagi sampai diaktifkan.`)) return;
      } else if ('role' in changes || 'is_active' in changes) {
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
          {(props) => <input {...props} value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Peran" error={errors.of('role')}>
          {(props) => (
            <select {...props} value={role} onChange={(event) => setRole(event.target.value)} required className={inputClass}>
              <option value="" disabled>
                Pilih peran
              </option>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          )}
        </Field>
        {!employee && (
          <Field label="Cabang" error={errors.of('branch_id')}>
            {(props) => (
              <select {...props} value={branchId} onChange={(event) => setChosenBranch(event.target.value)} required disabled={!branches.data} className={inputClass}>
                <option value="" disabled>
                  {branches.isLoading ? 'Memuat cabang...' : 'Pilih cabang'}
                </option>
                {branches.data?.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                    {!branch.is_active && ' (nonaktif)'}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        {!employee && branches.isError && <ErrorBox text="Gagal memuat cabang." onRetry={() => branches.refetch()} />}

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
              <input {...props} inputMode="numeric" value={year} onChange={(event) => setYear(event.target.value.replace(/\D/g, ''))} maxLength={4} placeholder={String(new Date().getFullYear())} className={inputClass} />
            )}
          </Field>
        )}

        <FormFooter error={errors.general} isBusy={save.isPending} isDisabled={!employee && !branches.data} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function TransferForm({ employee, onClose, onMoved }: { employee: ManagedEmployee; onClose: () => void; onMoved: (moved: ManagedEmployee) => void }) {
  const queryClient = useQueryClient();
  const branches = useBranches();
  const [branchId, setBranchId] = useState('');
  const targets = branches.data?.filter((branch) => branch.is_active && branch.id !== employee.branch?.id) ?? [];
  const target = targets.find((branch) => branch.id === branchId);

  const move = useMutation({
    mutationFn: async () => (await api.patch(`/internal/employees/${employee.id}`, { branch_id: branchId })).data.data as ManagedEmployee,
    onSuccess: (moved) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      onMoved(moved);
      onClose();
    },
  });
  const errors = formErrors(move.error, ['branch_id'], ERRORS);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    move.mutate();
  };

  return (
    <Modal title={`Pindah cabang ${employee.name}`} onClose={onClose}>
      {branches.isLoading && <Loading />}
      {branches.isError && <ErrorBox text="Gagal memuat cabang." onRetry={() => branches.refetch()} />}
      {branches.isSuccess && targets.length === 0 && <Empty icon="store" text="Belum ada cabang lain yang aktif. Tambah atau aktifkan dulu di menu Cabang." />}
      {targets.length > 0 && (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Cabang tujuan" error={errors.of('branch_id')}>
            {(props) => (
              <select {...props} value={branchId} onChange={(event) => setBranchId(event.target.value)} required className={inputClass}>
                <option value="" disabled>
                  Pilih cabang
                </option>
                {targets.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {target && (
            <div className="rounded-md bg-late p-3 text-sm text-on-late">
              <p className="font-bold wrap-anywhere">
                {employee.name}: {employee.branch?.name} → {target.name}
              </p>
              <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4">
                <li>Langsung dikeluarkan dari semua perangkat.</li>
                <li>Kode {employee.employee_code} tidak bisa dipakai lagi. Kode baru muncul setelah ini, PIN tetap sama.</li>
                {employee.role === 'kasir' && <li>Kalau masih ada penjualan mode offline yang belum terkirim, kirim dulu sebelum memindahkan.</li>}
              </ul>
            </div>
          )}
          <FormFooter error={errors.general} isBusy={move.isPending} isDisabled={!target} submitLabel="Pindahkan" onCancel={onClose} />
        </form>
      )}
    </Modal>
  );
}

function CopyButton({ label, text, onFail }: { label: string; text: string; onFail: () => void }) {
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      // Clipboard tidak tersedia bila aplikasi dibuka tanpa HTTPS.
      onFail();
    }
  };
  return (
    <button type="button" onClick={copy} className={buttonPrimary}>
      <Icon name={isCopied ? 'check' : 'content_copy'} />
      <span aria-live="polite">{isCopied ? 'Tersalin' : label}</span>
    </button>
  );
}

function MovedDialog({ employee, onClose }: { employee: ManagedEmployee; onClose: () => void }) {
  const [hasCopyFailed, setHasCopyFailed] = useState(false);
  return (
    <Modal title={`${employee.name} pindah ke ${employee.branch?.name}`} onClose={onClose} persistent>
      <div className="flex flex-col gap-4">
        <dl className="rounded-md bg-surface-container-low p-4">
          <dt className="text-sm text-on-surface-variant">Kode karyawan baru</dt>
          <dd data-testid="issued-code" className="call-name digits mt-1.5 select-all text-4xl">
            {employee.employee_code}
          </dd>
        </dl>
        <p className="text-sm">Beri tahu {employee.name} untuk login dengan kode ini. PIN tetap sama.</p>
        {hasCopyFailed && <Alert>Browser menolak menyalin. Catat kode di atas secara manual.</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={buttonGhost}>
            Selesai
          </button>
          <CopyButton label="Salin kode" text={`Kode karyawan: ${employee.employee_code}`} onFail={() => setHasCopyFailed(true)} />
        </div>
      </div>
    </Modal>
  );
}

/** PIN tidak bisa dibaca lagi setelah dialog ini ditutup, jadi hanya tombol yang bisa menutupnya. */
function InitialPinDialog({ issued, onClose }: { issued: EmployeeWithPin; onClose: () => void }) {
  const { employee, initial_pin: pin } = issued;
  const [hasCopyFailed, setHasCopyFailed] = useState(false);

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
        {hasCopyFailed && <Alert>Browser menolak menyalin. Catat kode dan PIN di atas secara manual.</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={buttonGhost}>
            Selesai
          </button>
          <CopyButton label="Salin kode & PIN" text={`Kode karyawan: ${employee.employee_code}\nPIN awal: ${pin}`} onFail={() => setHasCopyFailed(true)} />
        </div>
      </div>
    </Modal>
  );
}

export default function Employees() {
  const { staff } = useStaff();
  const canManage = staff?.role === 'super_admin';
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ManagedEmployee | 'new' | null>(null);
  const [transferring, setTransferring] = useState<ManagedEmployee | null>(null);
  const [moved, setMoved] = useState<ManagedEmployee | null>(null);
  // Hanya di memori halaman ini, hilang begitu dialog ditutup.
  const [issued, setIssued] = useState<EmployeeWithPin | null>(null);

  const employeesQuery = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await api.get('/internal/employees')).data.data as ManagedEmployee[],
  });

  const resetPin = useMutation({
    mutationFn: async (employee: ManagedEmployee) => {
      setIssued((await api.post(`/internal/employees/${employee.id}/reset-pin`)).data.data as EmployeeWithPin);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  });
  const askReset = (employee: ManagedEmployee) => {
    if (confirm(`Reset PIN ${employee.name}? PIN lama tidak berlaku lagi dan karyawan ini dikeluarkan dari semua perangkat.`)) resetPin.mutate(employee);
  };

  const list = employeesQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">Karyawan</h1>
        {canManage && (
          <button onClick={() => setForm('new')} className={buttonPrimary}>
            <Icon name="person_add" />
            Tambah Karyawan
          </button>
        )}
      </div>

      {resetPin.isError && <Alert>{friendlyError(resetPin.error, ERRORS)}</Alert>}
      {employeesQuery.isLoading && <Loading />}
      {employeesQuery.isError && <ErrorBox onRetry={() => employeesQuery.refetch()} />}
      {employeesQuery.isSuccess && list.length === 0 && (
        <Empty icon="badge" text={canManage ? 'Belum ada karyawan di sini. Tambahkan untuk membuat kode dan PIN awalnya.' : 'Belum ada karyawan di cabang ini.'} />
      )}

      {list.length > 0 && (
        <ul className="divide-y divide-surface-container-high rounded-2xl bg-surface-container-lowest">
          {list.map((employee) => {
            // Admin yang bisa me-reset PIN admin lain bisa masuk sebagai admin itu.
            const canReset = canManage || employee.role === 'kasir' || employee.role === 'dapur';
            return (
              <li
                key={employee.id}
                data-testid="employee-row"
                className="grid items-center gap-x-4 gap-y-3 p-4 xl:grid-cols-[minmax(0,1.6fr)_6rem_5rem_minmax(0,1fr)_minmax(0,1.3fr)_17.5rem]"
              >
                <p className={`text-base font-bold wrap-anywhere ${employee.is_active ? '' : 'text-on-surface-variant'}`}>{employee.name}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[15px] xl:contents">
                  <span className="digits font-semibold">{employee.employee_code}</span>
                  <span>{ROLE_LABEL[employee.role]}</span>
                  <span className="wrap-anywhere">{employee.branch?.name ?? '-'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                  <span className={`rounded px-2 py-1 ${employee.is_active ? 'bg-ready-container text-ready' : 'bg-surface-container-high text-on-surface'}`}>{employee.is_active ? 'Aktif' : 'Nonaktif'}</span>
                  {employee.must_change_pin && <span className="rounded bg-late px-2 py-1 text-on-late">Belum ganti PIN</span>}
                </div>
                <div className="flex flex-wrap gap-2 empty:hidden xl:justify-end">
                  {canReset && (
                    <button onClick={() => askReset(employee)} disabled={resetPin.isPending} aria-label={`Reset PIN ${employee.name}`} className={buttonGhost}>
                      Reset PIN
                    </button>
                  )}
                  {canManage && (
                    <button onClick={() => setTransferring(employee)} aria-label={`Pindah cabang ${employee.name}`} className={buttonGhost}>
                      Pindah
                    </button>
                  )}
                  {canManage && (
                    <button onClick={() => setForm(employee)} aria-label={`Ubah ${employee.name}`} className={buttonGhost}>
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
      {transferring && <TransferForm employee={transferring} onClose={() => setTransferring(null)} onMoved={setMoved} />}
      {moved && <MovedDialog employee={moved} onClose={() => setMoved(null)} />}
      {issued && <InitialPinDialog issued={issued} onClose={() => setIssued(null)} />}
    </div>
  );
}
