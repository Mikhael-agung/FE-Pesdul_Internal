import { useState, type FormEvent } from 'react';
import { useStaff } from '../../auth/StaffAuth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError, parseError } from '../../lib/api';
import { rupiah } from '../../lib/format';
import type { AdminMenu, Category } from '../../lib/types';
import { Alert, btnGhost, btnPrimary, Empty, ErrorBox, Icon, inputCls, Loading, Modal, Toggle } from '../../components/ui';

const useCategories = () =>
  useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => (await api.get('/internal/categories')).data.data as Category[],
  });

const MAX_PHOTO = 2 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Multipart: Laravel butuh POST + _method=PATCH untuk ubah (lihat spec). Boolean dikirim '1'/'0'. */
/** Gambar bawaan dari alamat BE bisa ditolak browser (lihat Content-Security-Policy di vite.config.ts). */
const showDefaultPhoto = ({ currentTarget: image }: { currentTarget: HTMLImageElement }) => {
  if (!image.src.endsWith('/default-menu.svg') || !image.src.startsWith(window.location.origin)) image.src = '/default-menu.svg';
};

function toForm(f: { name: string; price: string; category_id: string; is_active: boolean; has_spice_level: boolean, description?: string }, photo: File | null, removePhoto: boolean, edit: boolean) {
  const fd = new FormData();
  fd.append('name', f.name.trim());
  fd.append('price', f.price);
  fd.append('category_id', f.category_id);
  fd.append('is_active', f.is_active ? '1' : '0');
  fd.append('has_spice_level', f.has_spice_level ? '1' : '0');
  if (f.description !== undefined) fd.append('description', f.description.trim());
  if (photo) fd.append('photo', photo);
  if (edit) {
    fd.append('_method', 'PATCH');
    if (removePhoto) fd.append('remove_photo', '1');
  }
  return fd;
}

function MenuForm({ menu, cats, onClose }: { menu: AdminMenu | null; cats: Category[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: menu?.name ?? '',
    price: menu ? String(menu.price) : '',
    category_id: menu?.category ? String(menu.category.id) : cats[0] ? String(cats[0].id) : '',
    is_active: menu?.is_active ?? true,
    has_spice_level: menu?.has_spice_level ?? false,
    description: menu?.description ?? '',
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [err, setErr] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string[]>>({});

  const save = useMutation({
    mutationFn: async () => {
      const fd = toForm(f, photo, removePhoto, !!menu);
      return (menu ? await api.post(`/internal/menus/${menu.id}`, fd) : await api.post('/internal/menus', fd)).data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-menus'] });
      onClose();
    },
    onError: (e) => {
      const p = parseError(e);
      setFieldErr(p.errors ?? {});
      setErr(p.message);
    },
  });

  const pickPhoto = (file: File | null) => {
    setErr('');
    if (file && !PHOTO_TYPES.includes(file.type)) return setErr('Foto harus jpg, png, atau webp.');
    if (file && file.size > MAX_PHOTO) return setErr('Ukuran foto maksimal 2 MB.');
    setPhoto(file);
    if (file) setRemovePhoto(false);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setFieldErr({});
    save.mutate();
  };

  const preview = photo ? URL.createObjectURL(photo) : removePhoto ? '/default-menu.svg' : menu?.image_url || '/default-menu.svg';
  const fe = (k: string) => fieldErr[k]?.[0];
  const lbl = 'flex flex-col gap-1.5 text-sm font-semibold';

  return (
    <Modal title={menu ? 'Ubah Menu' : 'Tambah Menu'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={lbl}>
          Nama
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={120} className={inputCls} />
          {fe('name') && <span className="text-xs font-normal text-error">{fe('name')}</span>}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={lbl}>
            Harga (Rp)
            <input inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} required className={inputCls} />
            {fe('price') && <span className="text-xs font-normal text-error">{fe('price')}</span>}
          </label>
          <label className={lbl}>
            Kategori
            <select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })} required className={inputCls}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {fe('category_id') && <span className="text-xs font-normal text-error">{fe('category_id')}</span>}
          </label>
        </div>

        <label className={lbl}>
          Deskripsi
          <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={3} maxLength={300} className={inputCls} />
          <span className="text-xs font-normal text-on-surface-variant">{f.description.length}/300</span>
          {fe('description') && <span className="text-xs font-normal text-error">{fe('description')}</span>}
        </label>

        <div className="flex items-center gap-3">
          <img src={preview} onError={showDefaultPhoto} alt="" className="h-20 w-20 rounded-md bg-surface-container-low object-cover" />
          <div className="flex flex-col gap-2">
            <label className={`${btnGhost} cursor-pointer`}>
              <Icon name="upload" />
              {photo ? 'Ganti foto' : 'Pilih foto'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
            </label>
            {(photo || (menu?.has_photo && !removePhoto)) && (
              <button
                type="button"
                className="text-left text-xs font-semibold text-error"
                onClick={() => {
                  setPhoto(null);
                  if (menu?.has_photo) setRemovePhoto(true);
                }}
              >
                {photo ? 'Batalkan foto' : 'Pakai gambar default'}
              </button>
            )}
          </div>
        </div>
        {fe('photo') && <p className="text-xs text-error">{fe('photo')}</p>}

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Level pedas</p>
            <p className="text-xs text-on-surface-variant">Konsumen memilih level sebelum masuk keranjang.</p>
          </div>
          <Toggle label="Level pedas" checked={f.has_spice_level} onChange={(v) => setF({ ...f, has_spice_level: v })} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Aktif</p>
            <p className="text-xs text-on-surface-variant">Nonaktif = tidak tampil ke konsumen.</p>
          </div>
          <Toggle label="Aktif" checked={f.is_active} onChange={(v) => setF({ ...f, is_active: v })} />
        </div>

        {err && <Alert>{err}</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Batal
          </button>
          <button type="submit" disabled={save.isPending || !f.category_id} className={btnPrimary}>
            {save.isPending ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Categories({ cats }: { cats: Category[] }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [err, setErr] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-categories'] });
  const fail = (e: unknown) => setErr(friendlyError(e));

  const add = useMutation({
    mutationFn: async () => api.post('/internal/categories', { name: name.trim() }),
    onSuccess: () => {
      setName('');
      setErr('');
      refresh();
    },
    onError: fail,
  });
  const rename = useMutation({
    mutationFn: async () => api.patch(`/internal/categories/${editing!.id}`, { name: editing!.name.trim() }),
    onSuccess: () => {
      setEditing(null);
      setErr('');
      refresh();
    },
    onError: fail,
  });
  const del = useMutation({
    mutationFn: async (id: number) => api.delete(`/internal/categories/${id}`),
    onSuccess: () => {
      setErr('');
      refresh();
    },
    onError: fail,
  });

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-4">
      <h2 className="font-headline font-bold">Kategori</h2>
      {err && <Alert>{err}</Alert>}
      <ul className="flex flex-col gap-2">
        {cats.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            {editing?.id === c.id ? (
              <>
                <input aria-label="Nama kategori" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} />
                <button onClick={() => rename.mutate()} disabled={!editing.name.trim() || rename.isPending} className={btnPrimary}>
                  Simpan
                </button>
                <button onClick={() => setEditing(null)} className={btnGhost}>
                  Batal
                </button>
              </>
            ) : (
              <>
                <span className="flex-1 text-sm font-semibold">{c.name}</span>
                <button onClick={() => setEditing({ id: c.id, name: c.name })} aria-label={`Ubah ${c.name}`} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-container-high">
                  <Icon name="edit" />
                </button>
                <button
                  onClick={() => confirm(`Hapus kategori "${c.name}"?`) && del.mutate(c.id)}
                  aria-label={`Hapus ${c.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-error hover:bg-error-container"
                >
                  <Icon name="delete" />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate();
        }}
        className="flex gap-2"
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kategori baru" aria-label="Kategori baru" className={inputCls} />
        <button type="submit" disabled={!name.trim() || add.isPending} className={btnPrimary}>
          Tambah
        </button>
      </form>
    </div>
  );
}

export default function Menus() {
  // Katalog dipakai semua cabang, jadi hanya Super Admin yang mengubahnya. Admin mengatur yang dijual di cabangnya.
  const canManage = useStaff().staff?.role === 'super_admin';
  const qc = useQueryClient();
  const cats = useCategories();
  const [cat, setCat] = useState('');
  const [active, setActive] = useState('');
  const [form, setForm] = useState<AdminMenu | 'new' | null>(null);
  const [err, setErr] = useState('');

  const q = useQuery({
    queryKey: ['admin-menus', cat, active],
    queryFn: async () =>
      (await api.get('/internal/menus', { params: { category_id: cat || undefined, is_active: active || undefined } })).data.data as AdminMenu[],
  });

  // Aktif/nonaktif cepat: kirim field wajib apa adanya + is_active baru.
  const toggle = useMutation({
    mutationFn: async (m: AdminMenu) =>
      api.post(
        `/internal/menus/${m.id}`,
        toForm(
          { name: m.name, price: String(m.price), category_id: String(m.category?.id ?? ''), is_active: !m.is_active, has_spice_level: m.has_spice_level },
          null,
          false,
          true,
        ),
      ),
    onSuccess: () => {
      setErr('');
      qc.invalidateQueries({ queryKey: ['admin-menus'] });
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const setSold = useMutation({
    mutationFn: async (m: AdminMenu) => api.put(`/internal/menus/${m.id}/availability`, { is_available: !m.is_available_in_branch }),
    onSuccess: () => {
      setErr('');
      qc.invalidateQueries({ queryKey: ['admin-menus'] });
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const list = q.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">Kelola Menu</h1>
        {canManage && (
          <button onClick={() => setForm('new')} disabled={!cats.data?.length} className={btnPrimary}>
            <Icon name="add" />
            Tambah Menu
          </button>
        )}
      </div>

      <div className={canManage ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]' : ''}>
        <section className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
            <select aria-label="Filter kategori" value={cat} onChange={(e) => setCat(e.target.value)} className={inputCls}>
              <option value="">Semua kategori</option>
              {cats.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select aria-label="Filter status" value={active} onChange={(e) => setActive(e.target.value)} className={inputCls}>
              <option value="">Semua status</option>
              <option value="1">Aktif</option>
              <option value="0">Nonaktif</option>
            </select>
          </div>

          {err && <Alert>{err}</Alert>}
          {q.isLoading && <Loading />}
          {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
          {q.isSuccess && list.length === 0 && <Empty icon="restaurant_menu" text="Belum ada menu." />}

          <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {list.map((m) => (
              <li key={m.id} className="flex flex-col overflow-hidden rounded-2xl bg-surface-container-lowest">
                <div className="relative">
                  {m.has_photo ? (
                    <img src={m.image_url} alt="" loading="lazy" className={`aspect-[16/9] w-full bg-surface-container object-cover ${m.is_active ? '' : 'opacity-50 grayscale'}`} />
                  ) : (
                    <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-1.5 bg-surface-container text-sm text-on-surface-variant">
                      <Icon name="restaurant" size={36} />
                      Belum ada foto
                    </div>
                  )}
                  {canManage && (
                    <button
                      onClick={() => setForm(m)}
                      aria-label={`Ubah ${m.name}`}
                      className="press absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-on-surface hover:bg-surface-container-high"
                    >
                      <Icon name="edit" />
                    </button>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <p className="text-lg font-bold leading-snug wrap-anywhere">{m.name}</p>
                  <p className="text-sm text-on-surface-variant">
                    {m.category?.name ?? 'Tanpa kategori'}
                    {m.has_spice_level && ', ada level pedas'}
                  </p>
                  <p className="call-name digits mt-2 text-2xl">{rupiah(m.price)}</p>
                </div>
                {(m.is_available_in_branch !== null || canManage) && (
                  <div className="flex gap-6 border-t border-surface-container-high px-4 py-3 text-sm font-semibold">
                    {m.is_available_in_branch !== null && (
                      <span className="flex items-center gap-2.5">
                        <Toggle label={`Dijual ${m.name}`} checked={m.is_available_in_branch} disabled={setSold.isPending} onChange={() => setSold.mutate(m)} />
                        Dijual
                      </span>
                    )}
                    {canManage && (
                      <span className="flex items-center gap-2.5">
                        <Toggle label={`Aktif ${m.name}`} checked={m.is_active} disabled={toggle.isPending} onChange={() => toggle.mutate(m)} />
                        Aktif
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        {canManage && cats.isSuccess && <Categories cats={cats.data} />}
      </div>

      {form && cats.data && <MenuForm menu={form === 'new' ? null : form} cats={cats.data} onClose={() => setForm(null)} />}
    </div>
  );
}
