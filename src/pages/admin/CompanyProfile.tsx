import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { api } from '../../lib/api';
import { brandVars, DEFAULT_COLOR, isHexColor } from '../../lib/branding';
import { formErrors } from '../../lib/formErrors';
import type { Company } from '../../lib/types';
import { BrandMark } from '../../components/BrandMark';
import { Field } from '../../components/Field';
import { Alert, btnGhost, btnPrimary, inputCls } from '../../components/ui';

const FIELDS = ['name', 'primary_color', 'logo'];

export default function CompanyProfile() {
  const { staff, updateCompany } = useStaff();
  const company = staff!.company;
  const [name, setName] = useState(company.name);
  const [color, setColor] = useState(company.primary_color ?? '');
  const [logo, setLogo] = useState<File | null>(null);
  const [isLogoRemoved, setIsLogoRemoved] = useState(false);

  const logoPreview = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);
  useEffect(() => () => void (logoPreview && URL.revokeObjectURL(logoPreview)), [logoPreview]);

  const save = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      // Laravel hanya membaca file dari POST, jadi PATCH dititipkan di _method.
      form.append('_method', 'PATCH');
      form.append('name', name.trim());
      form.append('primary_color', color);
      if (logo) form.append('logo', logo);
      else if (isLogoRemoved) form.append('remove_logo', 'true');
      return (await api.post('/internal/company', form)).data.data as Company;
    },
    onSuccess: (updated) => {
      updateCompany(updated);
      setName(updated.name);
      setColor(updated.primary_color ?? '');
      setLogo(null);
      setIsLogoRemoved(false);
    },
  });

  const errors = formErrors(save.error, FIELDS);
  const isColorValid = color === '' || isHexColor(color);
  const preview = { name: name.trim() || company.name, logo_url: logoPreview ?? (isLogoRemoved ? null : company.logo_url) };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="call-name text-4xl">Profil Usaha</h1>
        <p className="mt-1.5 text-[15px] text-on-surface-variant">Tampil di halaman login dan di semua layar karyawan. Nama dan logo juga masuk ke struk pelanggan.</p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <form onSubmit={submit} className="flex flex-col gap-5 rounded-2xl bg-surface-container-lowest p-5 sm:p-6">
          <Field label="Nama usaha" error={errors.of('name')} hint={`Alamat login tetap /${company.slug}/login.`}>
            {(props) => <input {...props} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} className={inputCls} />}
          </Field>
          <Field label="Warna usaha" error={errors.of('primary_color') ?? (isColorValid ? undefined : 'Tulis seperti #ff8800.')} hint="Warna teks di atasnya menyesuaikan supaya tetap terbaca.">
            {(props) => (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="color"
                  aria-label="Pilih warna"
                  value={isHexColor(color) ? color : DEFAULT_COLOR}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-11 w-14 cursor-pointer rounded-lg border border-outline bg-surface-container-lowest p-1"
                />
                <div className="w-32">
                  <input {...props} value={color} onChange={(e) => setColor(e.target.value.trim().toLowerCase())} maxLength={7} placeholder="Bawaan" className={inputCls} />
                </div>
                {color && (
                  <button type="button" onClick={() => setColor('')} className={btnGhost}>
                    Pakai bawaan
                  </button>
                )}
              </div>
            )}
          </Field>
          <Field label="Logo (opsional)" error={errors.of('logo')} hint="JPG, PNG, atau WebP. Paling besar 2 MB.">
            {(props) => (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  {...props}
                  key={logo ? 'filled' : 'empty'}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setLogo(file);
                  }}
                  className={logo ? 'sr-only' : 'max-w-full text-sm file:mr-3 file:h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surface-container-high file:px-4 file:font-semibold'}
                />
                {logo && <span className="text-[15px] font-semibold wrap-anywhere">{logo.name}</span>}
                {(logo || (company.logo_url && !isLogoRemoved)) && (
                  <button type="button" onClick={() => (logo ? setLogo(null) : setIsLogoRemoved(true))} className={btnGhost}>
                    {logo ? 'Batal pilih' : 'Hapus logo'}
                  </button>
                )}
              </div>
            )}
          </Field>
          {errors.general && <Alert>{errors.general}</Alert>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={save.isPending || !isColorValid} className={btnPrimary}>
              {save.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
            <span role="status" className="text-[15px] font-semibold text-ready">
              {save.isSuccess && !save.isPending ? 'Tersimpan' : ''}
            </span>
          </div>
        </form>

        <section aria-label="Pratinjau" style={brandVars(color || DEFAULT_COLOR) as CSSProperties} className="overflow-hidden rounded-2xl bg-surface-container">
          <div className="flex h-14 items-center justify-center gap-2.5 bg-inverse-surface px-4 text-white">
            <BrandMark company={preview} size={28} />
            <span className="truncate font-extrabold">{preview.name}</span>
          </div>
          <div className="ticket mx-6 mb-8 flex flex-col gap-3 p-5" aria-hidden>
            <p className="call-name text-3xl">Masuk</p>
            <span className="h-11 rounded-lg border border-outline" />
            <span className="flex h-11 items-center justify-center rounded-lg bg-primary-container text-[15px] font-bold text-on-primary">Masuk</span>
            <span className="text-center text-sm font-semibold text-primary">Masuk sebagai pemilik</span>
          </div>
        </section>
      </div>
    </div>
  );
}
