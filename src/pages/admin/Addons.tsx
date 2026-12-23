import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { api, detailedError, friendlyError } from '../../lib/api';
import { limitText } from '../../lib/addons';
import { rupiah } from '../../lib/format';
import type { Addon, AdminAddonGroup, AdminMenu } from '../../lib/types';
import { Alert, btnGhost, btnPrimary, Empty, ErrorBox, Icon, inputCls, Loading, Modal, Toggle } from '../../components/ui';

type Row = { key: number; id?: number; name: string; price: string };
const digits = (text: string) => text.replace(/\D/g, '');
const iconBtn = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40';

function GroupForm({ group, onClose }: { group: AdminAddonGroup | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(group?.name ?? '');
  const [min, setMin] = useState(String(group?.min_select ?? 0));
  const [max, setMax] = useState(String(group?.max_select ?? 1));
  const [rows, setRows] = useState<Row[]>(group ? group.addons.map((a) => ({ key: a.id, id: a.id, name: a.name, price: String(a.price) })) : [{ key: 0, name: '', price: '' }]);
  const [menuIds, setMenuIds] = useState(group?.menu_ids ?? []);

  const menus = useQuery({
    queryKey: ['admin-menus', '', ''],
    queryFn: async () => (await api.get('/internal/menus')).data.data as AdminMenu[],
  });

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        name: name.trim(),
        min_select: Number(min),
        max_select: Number(max),
        addons: rows.map((r) => ({ ...(r.id !== undefined && { id: r.id }), name: r.name.trim(), price: Number(r.price) })),
        menu_ids: menuIds,
      };
      return group ? api.put(`/internal/addon-groups/${group.id}`, body) : api.post('/internal/addon-groups', body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['addon-groups'] });
      onClose();
    },
  });

  // BE menghapus pilihan yang tidak dikirim.
  const removed = group?.addons.filter((a) => !rows.some((r) => r.id === a.id)) ?? [];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const names = removed.map((a) => a.name).join(', ');
    if (removed.length > 0 && !confirm(`${names} akan dihapus dari semua cabang. Pesanan lama tidak berubah. Lanjutkan?`)) return;
    save.mutate();
  };
  const setRow = (key: number, change: Partial<Row>) => setRows((old) => old.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const lbl = 'flex flex-col gap-1.5 text-sm font-semibold';

  return (
    <Modal title={group ? 'Ubah Grup Add-on' : 'Tambah Grup Add-on'} onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={lbl}>
          Nama grup
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} placeholder="mis. Ukuran" className={inputCls} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={lbl}>
            Minimal dipilih
            <input inputMode="numeric" value={min} onChange={(e) => setMin(digits(e.target.value))} required className={inputCls} />
          </label>
          <label className={lbl}>
            Maksimal dipilih
            <input inputMode="numeric" value={max} onChange={(e) => setMax(digits(e.target.value))} required className={inputCls} />
          </label>
        </div>
        <p className="-mt-2 text-xs text-on-surface-variant">Minimal 0 berarti opsional.</p>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold">Pilihan dan harga tambahan (Rp)</legend>
          {rows.map((r, i) => (
            <div key={r.key} className="flex items-center gap-2">
              <input aria-label={`Nama pilihan ${i + 1}`} value={r.name} onChange={(e) => setRow(r.key, { name: e.target.value })} required maxLength={50} placeholder="Nama" className={inputCls} />
              <div className="w-28 shrink-0">
                <input aria-label={`Harga pilihan ${i + 1}`} inputMode="numeric" value={r.price} onChange={(e) => setRow(r.key, { price: digits(e.target.value) })} required placeholder="0" className={inputCls} />
              </div>
              <button
                type="button"
                onClick={() => setRows((old) => old.filter((other) => other.key !== r.key))}
                disabled={rows.length === 1}
                aria-label={`Hapus pilihan ${r.name || i + 1}`}
                className={`${iconBtn} text-error hover:bg-error-container`}
              >
                <Icon name="delete" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setRows((old) => [...old, { key: Math.max(...old.map((r) => r.key)) + 1, name: '', price: '' }])} disabled={rows.length >= 30} className={btnGhost}>
            <Icon name="add" />
            Tambah pilihan
          </button>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold">Dipakai di menu</legend>
          {menus.isLoading && <Loading />}
          {menus.isError && <ErrorBox onRetry={() => menus.refetch()} />}
          <div className="grid max-h-60 gap-x-3 overflow-y-auto sm:grid-cols-2">
            {menus.data?.map((m) => (
              <label key={m.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={menuIds.includes(m.id)}
                  onChange={(e) => setMenuIds((old) => (e.target.checked ? [...old, m.id] : old.filter((id) => id !== m.id)))}
                  className="h-5 w-5 shrink-0 accent-primary"
                />
                {m.name}
                {!m.is_active && ' (nonaktif)'}
              </label>
            ))}
          </div>
        </fieldset>

        {save.isError && <Alert>{detailedError(save.error)}</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Batal
          </button>
          <button type="submit" disabled={save.isPending} className={btnPrimary}>
            {save.isPending ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Addons() {
  // Grup dipakai semua cabang, jadi hanya Super Admin yang mengubahnya. Admin mengatur yang dijual di cabangnya.
  const { staff, branch } = useStaff();
  const canManage = staff?.role === 'super_admin';
  const qc = useQueryClient();
  const [form, setForm] = useState<AdminAddonGroup | 'new' | null>(null);
  const [err, setErr] = useState('');

  const q = useQuery({
    queryKey: ['addon-groups'],
    queryFn: async () => (await api.get('/internal/addon-groups')).data.data as AdminAddonGroup[],
  });

  const result = {
    onSuccess: () => {
      setErr('');
      return qc.invalidateQueries({ queryKey: ['addon-groups'] });
    },
    onError: (e: unknown) => setErr(friendlyError(e)),
  };
  const setSold = useMutation({ mutationFn: async (a: Addon) => api.put(`/internal/addons/${a.id}/availability`, { is_available: !a.is_available }), ...result });
  const del = useMutation({ mutationFn: async (g: AdminAddonGroup) => api.delete(`/internal/addon-groups/${g.id}`), ...result });

  const list = q.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-headline text-xl font-extrabold">Add-on</h1>
        {canManage && (
          <button onClick={() => setForm('new')} className={btnPrimary}>
            <Icon name="add" />
            Tambah Grup
          </button>
        )}
      </div>

      {canManage && !branch && <p className="text-xs text-on-surface-variant">Pilih cabang untuk mengatur add-on yang dijual di sana.</p>}
      {err && <Alert>{err}</Alert>}
      {q.isLoading && <Loading />}
      {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
      {q.isSuccess && list.length === 0 && <Empty icon="add_circle" text="Belum ada grup add-on." />}

      <ul className="grid items-start gap-3 lg:grid-cols-2">
        {list.map((g) => (
          <li key={g.id} className="flex flex-col gap-1 rounded-2xl bg-surface-container-lowest p-4 shadow-sm">
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <h2 className="font-headline font-bold">{g.name}</h2>
                <p className="text-xs text-on-surface-variant">
                  {limitText(g)} · {g.menu_ids.length} menu
                </p>
              </div>
              {canManage && (
                <>
                  <button onClick={() => setForm(g)} aria-label={`Ubah ${g.name}`} className={`${iconBtn} hover:bg-surface-container-high`}>
                    <Icon name="edit" />
                  </button>
                  <button
                    onClick={() => confirm(`Hapus grup "${g.name}" beserta semua pilihannya? Pesanan lama tidak berubah.`) && del.mutate(g)}
                    disabled={del.isPending}
                    aria-label={`Hapus ${g.name}`}
                    className={`${iconBtn} text-error hover:bg-error-container`}
                  >
                    <Icon name="delete" />
                  </button>
                </>
              )}
            </div>
            <ul className="divide-y divide-surface-container-high">
              {g.addons.map((a) => (
                <li key={a.id} className="flex min-h-12 items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 font-semibold">{a.name}</span>
                  <span className="text-xs text-on-surface-variant">{a.price > 0 ? `+${rupiah(a.price)}` : 'Gratis'}</span>
                  {a.is_available !== null && <Toggle label={`Dijual ${a.name}`} checked={a.is_available} disabled={setSold.isPending} onChange={() => setSold.mutate(a)} />}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      {form && <GroupForm group={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </div>
  );
}
