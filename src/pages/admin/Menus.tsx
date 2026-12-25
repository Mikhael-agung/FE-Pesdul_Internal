import { useState, type FormEvent } from 'react';
import { useStaff } from '../../auth/StaffAuth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError, parseError } from '../../lib/api';
import { rupiah } from '../../lib/format';
import { matchesSearch } from '../../lib/search';
import type { AdminMenu, Category } from '../../lib/types';
import { MenuSearch } from '../../components/MenuSearch';
import { Alert, buttonGhost, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, Modal, Toggle } from '../../components/ui';

const useCategories = () =>
  useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => (await api.get('/internal/categories')).data.data as Category[],
  });

const MAX_PHOTO = 2 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Gambar bawaan dari alamat BE bisa ditolak browser (lihat Content-Security-Policy di vite.config.ts). */
const showDefaultPhoto = ({ currentTarget: image }: { currentTarget: HTMLImageElement }) => {
  if (!image.src.endsWith('/default-menu.svg') || !image.src.startsWith(window.location.origin)) image.src = '/default-menu.svg';
};

/** Multipart: Laravel butuh POST + _method=PATCH untuk ubah (lihat spec). Boolean dikirim '1'/'0'. */
function toForm(form: { name: string; price: string; category_id: string; is_active: boolean; has_spice_level: boolean, description?: string }, photo: File | null, removePhoto: boolean, edit: boolean) {
  const formData = new FormData();
  formData.append('name', form.name.trim());
  formData.append('price', form.price);
  formData.append('category_id', form.category_id);
  formData.append('is_active', form.is_active ? '1' : '0');
  formData.append('has_spice_level', form.has_spice_level ? '1' : '0');
  if (form.description !== undefined) formData.append('description', form.description.trim());
  if (photo) formData.append('photo', photo);
  if (edit) {
    formData.append('_method', 'PATCH');
    if (removePhoto) formData.append('remove_photo', '1');
  }
  return formData;
}

function MenuForm({ menu, categories, onClose }: { menu: AdminMenu | null; categories: Category[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: menu?.name ?? '',
    price: menu ? String(menu.price) : '',
    category_id: menu?.category ? String(menu.category.id) : categories[0] ? String(categories[0].id) : '',
    is_active: menu?.is_active ?? true,
    has_spice_level: menu?.has_spice_level ?? false,
    description: menu?.description ?? '',
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const save = useMutation({
    mutationFn: async () => {
      const formData = toForm(form, photo, removePhoto, !!menu);
      return (menu ? await api.post(`/internal/menus/${menu.id}`, formData) : await api.post('/internal/menus', formData)).data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-menus'] });
      onClose();
    },
    onError: (error) => {
      const parsedError = parseError(error);
      setFieldErrors(parsedError.errors ?? {});
      setErrorMessage(parsedError.message);
    },
  });

  const pickPhoto = (file: File | null) => {
    setErrorMessage('');
    if (file && !PHOTO_TYPES.includes(file.type)) return setErrorMessage('Foto harus jpg, png, atau webp.');
    if (file && file.size > MAX_PHOTO) return setErrorMessage('Ukuran foto maksimal 2 MB.');
    setPhoto(file);
    if (file) setRemovePhoto(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage('');
    setFieldErrors({});
    save.mutate();
  };

  const preview = photo ? URL.createObjectURL(photo) : removePhoto ? '/default-menu.svg' : menu?.image_url || '/default-menu.svg';
  const fieldError = (field: string) => fieldErrors[field]?.[0];
  const labelClass = 'flex flex-col gap-1.5 text-sm font-semibold';

  return (
    <Modal title={menu ? 'Ubah Menu' : 'Tambah Menu'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={labelClass}>
          Nama
          <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required maxLength={120} className={inputClass} />
          {fieldError('name') && <span className="text-xs font-normal text-error">{fieldError('name')}</span>}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Harga (Rp)
            <input inputMode="numeric" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value.replace(/\D/g, '') })} required className={inputClass} />
            {fieldError('price') && <span className="text-xs font-normal text-error">{fieldError('price')}</span>}
          </label>
          <label className={labelClass}>
            Kategori
            <select value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })} required className={inputClass}>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {fieldError('category_id') && <span className="text-xs font-normal text-error">{fieldError('category_id')}</span>}
          </label>
        </div>

        <label className={labelClass}>
          Deskripsi
          <textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} maxLength={300} className={inputClass} />
          <span className="text-xs font-normal text-on-surface-variant">{form.description.length}/300</span>
          {fieldError('description') && <span className="text-xs font-normal text-error">{fieldError('description')}</span>}
        </label>

        <div className="flex items-center gap-3">
          <img src={preview} onError={showDefaultPhoto} alt="" className="h-20 w-20 rounded-md bg-surface-container-low object-cover" />
          <div className="flex flex-col gap-2">
            <label className={`${buttonGhost} cursor-pointer`}>
              <Icon name="upload" />
              {photo ? 'Ganti foto' : 'Pilih foto'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => pickPhoto(event.target.files?.[0] ?? null)} />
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
        {fieldError('photo') && <p className="text-xs text-error">{fieldError('photo')}</p>}

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Level pedas</p>
            <p className="text-xs text-on-surface-variant">Konsumen memilih level sebelum masuk keranjang.</p>
          </div>
          <Toggle label="Level pedas" checked={form.has_spice_level} onChange={(isChecked) => setForm({ ...form, has_spice_level: isChecked })} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Aktif</p>
            <p className="text-xs text-on-surface-variant">Nonaktif = tidak tampil ke konsumen.</p>
          </div>
          <Toggle label="Aktif" checked={form.is_active} onChange={(isChecked) => setForm({ ...form, is_active: isChecked })} />
        </div>

        {errorMessage && <Alert>{errorMessage}</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={buttonGhost}>
            Batal
          </button>
          <button type="submit" disabled={save.isPending || !form.category_id} className={buttonPrimary}>
            {save.isPending ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Categories({ categories }: { categories: Category[] }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
  const fail = (error: unknown) => setErrorMessage(friendlyError(error));

  const add = useMutation({
    mutationFn: async () => api.post('/internal/categories', { name: name.trim() }),
    onSuccess: () => {
      setName('');
      setErrorMessage('');
      refresh();
    },
    onError: fail,
  });
  const rename = useMutation({
    mutationFn: async () => api.patch(`/internal/categories/${editing!.id}`, { name: editing!.name.trim() }),
    onSuccess: () => {
      setEditing(null);
      setErrorMessage('');
      refresh();
    },
    onError: fail,
  });
  const deleteCategory = useMutation({
    mutationFn: async (id: number) => api.delete(`/internal/categories/${id}`),
    onSuccess: () => {
      setErrorMessage('');
      refresh();
    },
    onError: fail,
  });

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-4">
      <h2 className="font-headline font-bold">Kategori</h2>
      {errorMessage && <Alert>{errorMessage}</Alert>}
      <ul className="flex flex-col gap-2">
        {categories.map((category) => (
          <li key={category.id} className="flex items-center gap-2">
            {editing?.id === category.id ? (
              <>
                <input aria-label="Nama kategori" value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} className={inputClass} />
                <button onClick={() => rename.mutate()} disabled={!editing.name.trim() || rename.isPending} className={buttonPrimary}>
                  Simpan
                </button>
                <button onClick={() => setEditing(null)} className={buttonGhost}>
                  Batal
                </button>
              </>
            ) : (
              <>
                <span className="flex-1 text-sm font-semibold">{category.name}</span>
                <button onClick={() => setEditing({ id: category.id, name: category.name })} aria-label={`Ubah ${category.name}`} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-container-high">
                  <Icon name="edit" />
                </button>
                <button
                  onClick={() => confirm(`Hapus kategori "${category.name}"?`) && deleteCategory.mutate(category.id)}
                  aria-label={`Hapus ${category.name}`}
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
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) add.mutate();
        }}
        className="flex gap-2"
      >
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Kategori baru" aria-label="Kategori baru" className={inputClass} />
        <button type="submit" disabled={!name.trim() || add.isPending} className={buttonPrimary}>
          Tambah
        </button>
      </form>
    </div>
  );
}

export default function Menus() {
  // Katalog dipakai semua cabang, jadi hanya Super Admin yang mengubahnya. Admin mengatur yang dijual di cabangnya.
  const canManage = useStaff().staff?.role === 'super_admin';
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [categoryId, setCategoryId] = useState('');
  const [active, setActive] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<AdminMenu | 'new' | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const menusQuery = useQuery({
    queryKey: ['admin-menus', categoryId, active],
    queryFn: async () =>
      (await api.get('/internal/menus', { params: { category_id: categoryId || undefined, is_active: active || undefined } })).data.data as AdminMenu[],
  });

  // Aktif/nonaktif cepat: kirim field wajib apa adanya + is_active baru.
  const toggle = useMutation({
    mutationFn: async (menu: AdminMenu) =>
      api.post(
        `/internal/menus/${menu.id}`,
        toForm(
          { name: menu.name, price: String(menu.price), category_id: String(menu.category?.id ?? ''), is_active: !menu.is_active, has_spice_level: menu.has_spice_level },
          null,
          false,
          true,
        ),
      ),
    onSuccess: () => {
      setErrorMessage('');
      queryClient.invalidateQueries({ queryKey: ['admin-menus'] });
    },
    onError: (error) => setErrorMessage(friendlyError(error)),
  });

  const setSold = useMutation({
    mutationFn: async (menu: AdminMenu) => api.put(`/internal/menus/${menu.id}/availability`, { is_available: !menu.is_available_in_branch }),
    onSuccess: () => {
      setErrorMessage('');
      queryClient.invalidateQueries({ queryKey: ['admin-menus'] });
    },
    onError: (error) => setErrorMessage(friendlyError(error)),
  });

  const list = menusQuery.data?.filter((menu) => matchesSearch(menu.name, search)) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">Kelola Menu</h1>
        {canManage && (
          <button onClick={() => setForm('new')} disabled={!categories.data?.length} className={buttonPrimary}>
            <Icon name="add" />
            Tambah Menu
          </button>
        )}
      </div>

      <div className={canManage ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]' : ''}>
        <section className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_9rem]">
            <div className="col-span-2 sm:col-span-1">
              <MenuSearch value={search} onChange={setSearch} />
            </div>
            <select aria-label="Filter kategori" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={inputClass}>
              <option value="">Semua kategori</option>
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <select aria-label="Filter status" value={active} onChange={(event) => setActive(event.target.value)} className={inputClass}>
              <option value="">Semua status</option>
              <option value="1">Aktif</option>
              <option value="0">Nonaktif</option>
            </select>
          </div>

          {errorMessage && <Alert>{errorMessage}</Alert>}
          {menusQuery.isLoading && <Loading />}
          {menusQuery.isError && <ErrorBox onRetry={() => menusQuery.refetch()} />}
          {menusQuery.isSuccess && list.length === 0 && (menusQuery.data.length ? <Empty icon="search_off" text="Menu tidak ditemukan." /> : <Empty icon="restaurant_menu" text="Belum ada menu." />)}

          <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {list.map((menu) => (
              <li key={menu.id} className="flex flex-col overflow-hidden rounded-2xl bg-surface-container-lowest">
                <div className="relative">
                  {menu.has_photo ? (
                    <img src={menu.image_url} alt="" loading="lazy" className={`aspect-[16/9] w-full bg-surface-container object-cover ${menu.is_active ? '' : 'opacity-50 grayscale'}`} />
                  ) : (
                    <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-1.5 bg-surface-container text-sm text-on-surface-variant">
                      <Icon name="restaurant" size={36} />
                      Belum ada foto
                    </div>
                  )}
                  {canManage && (
                    <button
                      onClick={() => setForm(menu)}
                      aria-label={`Ubah ${menu.name}`}
                      className="press absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-on-surface hover:bg-surface-container-high"
                    >
                      <Icon name="edit" />
                    </button>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <p className="text-lg font-bold leading-snug wrap-anywhere">{menu.name}</p>
                  <p className="text-sm text-on-surface-variant">
                    {menu.category?.name ?? 'Tanpa kategori'}
                    {menu.has_spice_level && ', ada level pedas'}
                  </p>
                  <p className="call-name digits mt-2 text-2xl">{rupiah(menu.price)}</p>
                </div>
                {(menu.is_available_in_branch !== null || canManage) && (
                  <div className="flex gap-6 border-t border-surface-container-high px-4 py-3 text-sm font-semibold">
                    {menu.is_available_in_branch !== null && (
                      <span className="flex items-center gap-2.5">
                        <Toggle label={`Dijual ${menu.name}`} checked={menu.is_available_in_branch} disabled={setSold.isPending} onChange={() => setSold.mutate(menu)} />
                        Dijual
                      </span>
                    )}
                    {canManage && (
                      <span className="flex items-center gap-2.5">
                        <Toggle label={`Aktif ${menu.name}`} checked={menu.is_active} disabled={toggle.isPending} onChange={() => toggle.mutate(menu)} />
                        Aktif
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        {canManage && categories.isSuccess && <Categories categories={categories.data} />}
      </div>

      {form && categories.data && <MenuForm menu={form === 'new' ? null : form} categories={categories.data} onClose={() => setForm(null)} />}
    </div>
  );
}
