import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError } from '../../lib/api';
import { formErrors } from '../../lib/formErrors';
import { rangeLabel, today } from '../../lib/report';
import { MAX_PHOTO_SIZE, shrinkPhoto } from '../../lib/shrinkPhoto';
import type { AdminMenu, Promo } from '../../lib/types';
import { Field, FormFooter } from '../../components/Field';
import { Alert, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, Modal, Toggle } from '../../components/ui';

/** Sama dengan batas di BE. */
const MAX_PROMOS = 5;
const IMAGE_MAX_WIDTH = 1200;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const FIELDS = ['title', 'image', 'menu_id', 'starts_on', 'ends_on'];
const iconButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-container-high disabled:opacity-40 disabled:hover:bg-transparent';

const BANNER_RATIO = 1200 / 480;

/** Sama dengan banner di aplikasi pelanggan: yang pas mengisi penuh, yang lain tampil utuh dengan sisi buram. */
function BannerImage({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  const [fit, setFit] = useState<'cover' | 'contain' | null>(null);
  return (
    <div className={`relative aspect-5/2 w-full overflow-hidden rounded-lg bg-surface-container-low ${className}`}>
      {fit === 'contain' && <img src={src} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-lg" />}
      <img
        src={src}
        alt={alt}
        onLoad={({ currentTarget: image }) => setFit(Math.abs(image.naturalWidth / image.naturalHeight / BANNER_RATIO - 1) <= 0.1 ? 'cover' : 'contain')}
        className={`relative h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
      />
    </div>
  );
}

const useMenus = () =>
  useQuery({
    queryKey: ['admin-menus', '', ''],
    queryFn: async () => (await api.get('/internal/menus')).data.data as AdminMenu[],
  });

const imageProblem = (file: File | null) => {
  if (!file) return undefined;
  if (!IMAGE_TYPES.includes(file.type)) return 'Gambar harus JPG, PNG, atau WebP.';
  return file.size > MAX_PHOTO_SIZE ? 'Ukuran gambar maksimal 20 MB.' : undefined;
};

/** Tanggal selesai masih tampil sampai hari itu habis. */
function statusOf(promo: Promo) {
  if (!promo.is_active) return { label: 'Dimatikan', color: 'bg-surface-container-high text-on-surface' };
  if (promo.ends_on && promo.ends_on < today()) return { label: 'Sudah selesai', color: 'bg-surface-container-high text-on-surface' };
  if (promo.starts_on && promo.starts_on > today()) return { label: 'Belum mulai', color: 'bg-amber-100 text-amber-800' };
  return { label: 'Tampil', color: 'bg-ready-container text-ready' };
}

function datesOf({ starts_on: from, ends_on: to }: Promo) {
  if (from && to) return rangeLabel({ from, to });
  if (from) return `Mulai ${rangeLabel({ from, to: from })}`;
  return to ? `Sampai ${rangeLabel({ from: to, to })}` : 'Tanpa batas tanggal';
}

function PromoForm({ promo, onClose }: { promo: Promo | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const menus = useMenus();
  const [title, setTitle] = useState(promo?.title ?? '');
  const [image, setImage] = useState<File | null>(null);
  const [menuId, setMenuId] = useState(promo?.menu_id ? String(promo.menu_id) : '');
  const [startsOn, setStartsOn] = useState(promo?.starts_on ?? '');
  const [endsOn, setEndsOn] = useState(promo?.ends_on ?? '');
  const [isActive, setIsActive] = useState(promo?.is_active ?? true);

  const problem = imageProblem(image);
  const pickedUrl = useMemo(() => (image && !imageProblem(image) ? URL.createObjectURL(image) : null), [image]);
  useEffect(() => () => void (pickedUrl && URL.revokeObjectURL(pickedUrl)), [pickedUrl]);
  const previewUrl = pickedUrl ?? promo?.image_url;

  const pickImage = (file: File | null) => {
    setImage(file);
    if (file && !imageProblem(file)) void shrinkPhoto(file, IMAGE_MAX_WIDTH);
  };

  const save = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      // Laravel hanya membaca file dari POST, jadi PATCH dititipkan di _method.
      if (promo) form.append('_method', 'PATCH');
      form.append('title', title.trim());
      if (image) form.append('image', await shrinkPhoto(image, IMAGE_MAX_WIDTH));
      form.append('menu_id', menuId);
      form.append('starts_on', startsOn);
      form.append('ends_on', endsOn);
      form.append('is_active', isActive ? '1' : '0');
      return api.post(promo ? `/internal/promos/${promo.id}` : '/internal/promos', form);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promos'] });
      onClose();
    },
  });
  const errors = formErrors(save.error, FIELDS);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <Modal title={promo ? 'Ubah Promo' : 'Tambah Promo'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Judul" error={errors.of('title')} hint="Dibacakan untuk pelanggan tunanetra, dan tampil kalau gambarnya gagal dimuat.">
          {(props) => <input {...props} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={60} placeholder="mis. Paket Hemat 25rb" className={inputClass} />}
        </Field>
        <Field label="Gambar" error={problem ?? errors.of('image')} hint="Pakai 1200 × 480 piksel supaya banner terisi penuh. Bentuk lain dikecilkan otomatis dan sisinya buram. JPG, PNG, atau WebP.">
          {(props) => (
            <>
              {previewUrl && <BannerImage src={previewUrl} alt="Pratinjau banner" />}
              <input
                {...props}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                required={!promo}
                onChange={(event) => pickImage(event.target.files?.[0] ?? null)}
                className="max-w-full text-sm file:mr-3 file:h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surface-container-high file:px-4 file:font-semibold"
              />
            </>
          )}
        </Field>
        <Field label="Dibuka saat diketuk" error={errors.of('menu_id')} hint={menus.isError ? 'Daftar menu gagal dimuat. Tutup lalu buka lagi.' : undefined}>
          {(props) => (
            <select {...props} value={menuId} onChange={(event) => setMenuId(event.target.value)} disabled={!menus.data} className={inputClass}>
              <option value="">Tidak membuka apa-apa</option>
              {menus.data?.map((menu) => (
                <option key={menu.id} value={menu.id}>
                  {menu.name}
                  {!menu.is_active && ' (nonaktif)'}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mulai" error={errors.of('starts_on')} hint="Kosong: langsung tampil.">
            {(props) => <input {...props} type="date" value={startsOn} max={endsOn || undefined} onChange={(event) => setStartsOn(event.target.value)} className={inputClass} />}
          </Field>
          <Field label="Selesai" error={errors.of('ends_on')} hint="Kosong: sampai dimatikan.">
            {(props) => <input {...props} type="date" value={endsOn} min={startsOn || undefined} onChange={(event) => setEndsOn(event.target.value)} className={inputClass} />}
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">Aktif</p>
          <Toggle label="Aktif" checked={isActive} onChange={setIsActive} />
        </div>
        <FormFooter error={errors.general} isBusy={save.isPending} isDisabled={!!problem} onCancel={onClose} />
      </form>
    </Modal>
  );
}

export default function Promos() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Promo | 'new' | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const menus = useMenus();
  const promosQuery = useQuery({
    queryKey: ['promos'],
    queryFn: async () => (await api.get('/internal/promos')).data.data as Promo[],
  });

  const result = {
    onSuccess: () => setErrorMessage(''),
    onError: (error: unknown) => setErrorMessage(friendlyError(error, { NOT_FOUND: 'Promo ini sudah dihapus.' })),
    // Juga setelah gagal: biasanya karena daftarnya sudah diubah di perangkat lain.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['promos'] }),
  };
  const setActive = useMutation({
    mutationFn: async (promo: Promo) => {
      const body = new FormData();
      body.append('_method', 'PATCH');
      body.append('is_active', promo.is_active ? '0' : '1');
      return api.post(`/internal/promos/${promo.id}`, body);
    },
    ...result,
  });
  const remove = useMutation({ mutationFn: async (promo: Promo) => api.delete(`/internal/promos/${promo.id}`), ...result });
  const reorder = useMutation({
    mutationFn: async (ids: number[]) => (await api.put('/internal/promos/order', { ids })).data.data as Promo[],
    onSuccess: (sorted) => {
      setErrorMessage('');
      queryClient.setQueryData(['promos'], sorted);
    },
    onError: (error) => {
      result.onError(error);
      return result.onSettled();
    },
  });

  const list = promosQuery.data ?? [];
  const isFull = list.length >= MAX_PROMOS;
  const isBusy = setActive.isPending || remove.isPending || reorder.isPending;
  const move = (index: number, step: -1 | 1) => {
    const ids = list.map((promo) => promo.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    reorder.mutate(ids);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">Promo</h1>
        <button onClick={() => setForm('new')} disabled={!promosQuery.isSuccess || isFull} className={buttonPrimary}>
          <Icon name="add" />
          Tambah Promo
        </button>
      </div>
      <p className="-mt-2 text-[15px] text-on-surface-variant">
        Banner di halaman menu pelanggan, di semua cabang. Banner tidak mengubah harga: untuk potongan harga, ubah juga harga menunya.
        {isFull && ` Paling banyak ${MAX_PROMOS} promo, hapus salah satu untuk menambah.`}
      </p>

      {errorMessage && <Alert>{errorMessage}</Alert>}
      {promosQuery.isLoading && <Loading />}
      {promosQuery.isError && <ErrorBox onRetry={() => promosQuery.refetch()} />}
      {promosQuery.isSuccess && list.length === 0 && <Empty icon="campaign" text="Belum ada promo." />}

      <ul className="flex flex-col gap-3">
        {list.map((promo, index) => {
          const status = statusOf(promo);
          const menu = menus.data?.find((entry) => entry.id === promo.menu_id);
          return (
            <li key={promo.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-surface-container-lowest p-4">
              <BannerImage src={promo.image_url} alt="" className="shrink-0 sm:w-50" />
              <div className="w-full sm:w-0 sm:flex-1">
                <h2 className="font-headline font-bold wrap-anywhere">{promo.title}</h2>
                <p className="mt-1 text-sm text-on-surface-variant wrap-anywhere">
                  {datesOf(promo)}
                  {menu && ` · Membuka ${menu.name}`}
                </p>
                <span data-testid="promo-status" className={`mt-2 inline-block rounded px-2.5 py-1 text-xs font-bold ${status.color}`}>
                  {status.label}
                </span>
              </div>
              {/* Di iPad menu samping ikut memakan tempat, jadi tombolnya baru sebaris di layar lebar. */}
              <div className="flex w-full items-center xl:w-auto">
                <button onClick={() => move(index, -1)} disabled={isBusy || index === 0} aria-label={`Naikkan ${promo.title}`} className={iconButton}>
                  <Icon name="arrow_upward" />
                </button>
                <button onClick={() => move(index, 1)} disabled={isBusy || index === list.length - 1} aria-label={`Turunkan ${promo.title}`} className={iconButton}>
                  <Icon name="arrow_downward" />
                </button>
                <button onClick={() => setForm(promo)} aria-label={`Ubah ${promo.title}`} className={iconButton}>
                  <Icon name="edit" />
                </button>
                <button
                  onClick={() => confirm(`Hapus promo "${promo.title}" beserta gambarnya?`) && remove.mutate(promo)}
                  disabled={isBusy}
                  aria-label={`Hapus ${promo.title}`}
                  className={`${iconButton} text-error`}
                >
                  <Icon name="delete" />
                </button>
                <span className="ml-auto flex pl-2">
                  <Toggle label={`Aktif ${promo.title}`} checked={promo.is_active} disabled={isBusy} onChange={() => setActive.mutate(promo)} />
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {form && <PromoForm promo={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </div>
  );
}
