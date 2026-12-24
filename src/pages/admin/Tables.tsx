import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { api, friendlyError } from '../../lib/api';
import { formErrors } from '../../lib/formErrors';
import type { DiningTable, OrderType } from '../../lib/types';
import { Field, FormFooter } from '../../components/Field';
import { canPrintQr, tableLabel } from '../../lib/tableQr';
import { QrSheet, TableQr } from '../../components/QrSheet';
import { Alert, buttonGhost, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, Modal, Toggle } from '../../components/ui';

const FIELDS = ['number', 'order_type', 'is_active'];
const ERRORS = { NOT_FOUND: 'Meja tidak ditemukan. Muat ulang halaman ini.' };
const TYPES: { id: OrderType; label: string }[] = [
  { id: 'dine_in', label: 'Meja makan' },
  { id: 'takeaway', label: 'Titik takeaway' },
];

type TableInput = 'manual' | 'auto';
const TABLE_INPUTS: { id: TableInput; label: string; text: string }[] = [
  { id: 'manual', label: 'Diketik pelanggan', text: 'Pelanggan mengetik nomor yang tertera di mejanya, walaupun men-scan QR meja.' },
  { id: 'auto', label: 'Otomatis dari QR', text: 'Nomor terisi dari QR meja. Yang tidak men-scan tetap mengetik.' },
];

/** Cara nomor meja masuk ke pesanan di cabang ini. Hanya Super Admin. */
function TableInputSetting() {
  const queryClient = useQueryClient();
  // Langsung berpindah saat diklik, tanpa menunggu server. Kalau gagal, kembali ke pilihan yang tersimpan.
  const [picked, setPicked] = useState<TableInput | null>(null);
  const modeQuery = useQuery({
    queryKey: ['table-input'],
    queryFn: async () => (await api.get('/internal/settings/table-input')).data.data as { mode: TableInput },
  });
  const save = useMutation({
    mutationFn: async (mode: TableInput) => (await api.put('/internal/settings/table-input', { mode })).data.data as { mode: TableInput },
    onSuccess: (saved) => queryClient.setQueryData(['table-input'], saved),
    onError: () => setPicked(null),
  });
  const selected = picked ?? modeQuery.data?.mode;

  return (
    <section className="rounded-2xl bg-surface-container-lowest p-4">
      <h2 id="table-input" className="mb-3 text-lg font-bold">Nomor meja di pesanan</h2>
      {modeQuery.isError ? (
        <ErrorBox onRetry={() => modeQuery.refetch()} />
      ) : (
        <div role="radiogroup" aria-labelledby="table-input" className="grid gap-3 md:grid-cols-2">
          {TABLE_INPUTS.map(({ id, label, text }) => (
            <label key={id} className={`flex cursor-pointer items-start gap-3 rounded-lg p-4 ${selected === id ? 'bg-secondary-fixed' : 'bg-surface-container-low'}`}>
              <input type="radio" name="table-input" checked={selected === id} disabled={!modeQuery.data || save.isPending} onChange={() => {
                  setPicked(id);
                  save.mutate(id);
                }} className="mt-1 h-5 w-5 shrink-0 accent-primary" />
              <span>
                <span className="block font-bold">{label}</span>
                <span className="block text-sm text-on-surface-variant">{text}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      {save.isError && <div className="mt-3"><Alert>{friendlyError(save.error)}</Alert></div>}
    </section>
  );
}

function TableForm({ table, onClose }: { table: DiningTable | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [number, setNumber] = useState(table?.number ?? '');
  const [type, setType] = useState<OrderType>('dine_in');
  const [isActive, setIsActive] = useState(table?.is_active ?? true);

  const save = useMutation({
    mutationFn: async () =>
      table ? api.patch(`/internal/tables/${table.id}`, { number: number.trim(), is_active: isActive }) : api.post('/internal/tables', { number: number.trim(), order_type: type }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      onClose();
    },
  });
  const errors = formErrors(save.error, FIELDS, ERRORS);

  return (
    <Modal title={table ? `Ubah ${tableLabel(table)}` : 'Tambah Meja'} onClose={onClose}>
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          save.mutate();
        }}
        className="flex flex-col gap-4"
      >
        {!table && (
          <Field label="Tipe" error={errors.of('order_type')} hint="Tidak bisa diganti setelah dibuat, karena QR-nya dicetak sesuai tipe.">
            {(props) => (
              <select {...props} value={type} onChange={(event) => setType(event.target.value as OrderType)} className={inputClass}>
                {TYPES.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Field label="Nomor" error={errors.of('number')} hint="Huruf, angka, atau tanda hubung. Paling panjang 10.">
          {(props) => <input {...props} value={number} onChange={(event) => setNumber(event.target.value.toUpperCase())} required maxLength={10} placeholder="mis. A1" autoComplete="off" className={inputClass} />}
        </Field>
        {table && (
          <div className="flex items-center justify-between gap-4 rounded-lg bg-surface-container-low p-3">
            <div>
              <p className="text-sm font-semibold">Aktif</p>
              <p className="text-sm text-on-surface-variant">QR meja nonaktif tidak bisa dipakai memesan.</p>
              {errors.of('is_active') && <p className="text-sm font-semibold text-error">{errors.of('is_active')}</p>}
            </div>
            <Toggle label="Aktif" checked={isActive} onChange={setIsActive} />
          </div>
        )}
        <FormFooter error={errors.general} isBusy={save.isPending} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function QrDialog({ table, onClose, onPrint }: { table: DiningTable; onClose: () => void; onPrint: () => void }) {
  const company = useStaff().staff!.company;
  const queryClient = useQueryClient();
  const reset = useMutation({
    mutationFn: async () => {
      const updated = (await api.post(`/internal/tables/${table.id}/reset-qr`)).data.data as DiningTable;
      queryClient.setQueryData<DiningTable[]>(['tables'], (old) => old?.map((table) => (table.id === updated.id ? updated : table)));
    },
  });

  return (
    <Modal title={tableLabel(table)} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {canPrintQr && (
          <div className="flex justify-center rounded-lg bg-surface-container-low p-5">
            <TableQr company={company} table={table} size={220} />
          </div>
        )}
        {reset.isSuccess && <Alert tone="info">QR baru sudah dibuat. Cetak dan ganti QR yang tertempel, karena yang lama sudah tidak berlaku.</Alert>}
        {reset.isError && <Alert>{friendlyError(reset.error, ERRORS)}</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => confirm(`Ganti QR ${tableLabel(table)}? QR yang sudah tertempel langsung tidak berlaku.`) && reset.mutate()}
            disabled={reset.isPending}
            className={buttonGhost}
          >
            Ganti QR
          </button>
          <button onClick={onPrint} disabled={!canPrintQr} className={buttonPrimary}>
            <Icon name="print" />
            Cetak
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function Tables() {
  const { company, role } = useStaff().staff!;
  const [form, setForm] = useState<DiningTable | 'new' | null>(null);
  const [qrId, setQrId] = useState<string | null>(null);
  const [printing, setPrinting] = useState<DiningTable[] | null>(null);

  const tablesQuery = useQuery({
    queryKey: ['tables'],
    queryFn: async () => (await api.get('/internal/tables')).data.data as DiningTable[],
  });
  const list = tablesQuery.data ?? [];
  const active = list.filter((table) => table.is_active);
  const qrTable = list.find((table) => table.id === qrId);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">Meja & QR</h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setPrinting(active)} disabled={!canPrintQr || active.length === 0} className={buttonGhost}>
            <Icon name="print" />
            Cetak semua QR
          </button>
          <button onClick={() => setForm('new')} className={buttonPrimary}>
            <Icon name="add" />
            Tambah Meja
          </button>
        </div>
      </div>

      {role === 'super_admin' && <TableInputSetting />}
      {!canPrintQr && (
        <div className="rounded-lg bg-late p-4 text-[15px] text-on-late">
          <p className="font-bold">QR belum bisa dicetak</p>
          <p className="mt-0.5">Alamat aplikasi pelanggan belum diatur di server ini. Meja tetap bisa disiapkan dari sekarang.</p>
        </div>
      )}
      {tablesQuery.isLoading && <Loading />}
      {tablesQuery.isError && <ErrorBox onRetry={() => tablesQuery.refetch()} />}
      {tablesQuery.isSuccess && list.length === 0 && <Empty icon="table_restaurant" text="Belum ada meja di cabang ini. Tambahkan untuk membuat QR-nya." />}

      {TYPES.map(({ id, label }) => {
        const tables = list.filter((table) => table.order_type === id);
        if (tables.length === 0) return null;
        return (
          <section key={id} aria-label={label}>
            <h2 className="mb-3 text-lg font-bold">
              {label} <span className="digits font-semibold text-on-surface-variant">{tables.length}</span>
            </h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
              {tables.map((table) => (
                <li key={table.id} data-testid="table-card" className={`flex flex-col gap-3 rounded-2xl p-4 ${table.is_active ? 'bg-surface-container-lowest' : 'bg-surface-container'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className={`call-name digits min-h-12 min-w-0 text-5xl wrap-anywhere ${table.is_active ? '' : 'text-on-surface-variant'}`}>{table.number}</p>
                    {!table.is_active && <p className="text-sm font-semibold text-on-surface-variant">Nonaktif</p>}
                  </div>
                  <div className="mt-auto flex gap-2">
                    <button onClick={() => setQrId(table.id)} aria-label={`QR ${tableLabel(table)}`} className="press flex h-11 flex-1 items-center justify-center rounded-lg bg-surface-container-high hover:bg-outline-variant">
                      <Icon name="qr_code_2" size={24} />
                    </button>
                    <button onClick={() => setForm(table)} aria-label={`Ubah ${tableLabel(table)}`} className="press flex h-11 flex-1 items-center justify-center rounded-lg bg-surface-container-high hover:bg-outline-variant">
                      <Icon name="edit" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {form && <TableForm table={form === 'new' ? null : form} onClose={() => setForm(null)} />}
      {qrTable && <QrDialog key={qrTable.id} table={qrTable} onClose={() => setQrId(null)} onPrint={() => setPrinting([qrTable])} />}
      {printing && <QrSheet company={company} tables={printing} onDone={() => setPrinting(null)} />}
    </div>
  );
}
