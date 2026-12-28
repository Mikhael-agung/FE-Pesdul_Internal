import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { api } from '../../lib/api';
import { brandVars, DEFAULT_COLOR, isHexColor } from '../../lib/branding';
import { formErrors } from '../../lib/formErrors';
import { shrinkPhoto } from '../../lib/shrinkPhoto';
import type { Company } from '../../lib/types';
import { BrandMark } from '../../components/BrandMark';
import { Field } from '../../components/Field';
import { Alert, buttonGhost, buttonPrimary, inputClass } from '../../components/ui';
import { text } from '../../lib/language';

/** Sama dengan batas di BE. */
const LOGO_MAX_WIDTH = 512;
const FIELDS = ['name', 'tagline', 'primary_color', 'logo'];
/** Sama dengan slogan bawaan di aplikasi pelanggan. */
const defaultTagline = () => text.business.defaultTagline;

/** Mengikuti aplikasi pelanggan: logo dipotong kotak, kecuali yang memanjang. */
function CustomerLogo({ company }: { company: Pick<Company, 'name' | 'logo_url'> }) {
  const [isWide, setIsWide] = useState(false);
  if (!company.logo_url) return <BrandMark company={company} size={64} />;
  return (
    <img
      src={company.logo_url}
      alt=""
      onLoad={(event) => setIsWide(event.currentTarget.naturalWidth > event.currentTarget.naturalHeight * 1.25)}
      className={isWide ? 'h-14 max-w-48 object-contain' : 'size-16 rounded-2xl object-cover'}
    />
  );
}

export default function CompanyProfile() {
  const { staff, updateCompany } = useStaff();
  const company = staff!.company;
  const [name, setName] = useState(company.name);
  const [tagline, setTagline] = useState(company.tagline ?? '');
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
      if (tagline.trim() !== (company.tagline ?? '')) form.append('tagline', tagline.trim());
      form.append('primary_color', color);
      if (logo) form.append('logo', await shrinkPhoto(logo, LOGO_MAX_WIDTH));
      else if (isLogoRemoved) form.append('remove_logo', 'true');
      return (await api.post('/internal/company', form)).data.data as Company;
    },
    onSuccess: (updated) => {
      updateCompany(updated);
      setName(updated.name);
      setTagline(updated.tagline ?? '');
      setColor(updated.primary_color ?? '');
      setLogo(null);
      setIsLogoRemoved(false);
    },
  });

  const errors = formErrors(save.error, FIELDS);
  const isColorValid = color === '' || isHexColor(color);
  const preview = { name: name.trim() || company.name, logo_url: logoPreview ?? (isLogoRemoved ? null : company.logo_url) };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="call-name text-4xl">{text.nav.businessProfile}</h1>
        <p className="mt-1.5 text-[15px] text-on-surface-variant">{text.business.hint}</p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <form onSubmit={submit} className="flex flex-col gap-5 rounded-2xl bg-surface-container-lowest p-5 sm:p-6">
          <Field label={text.business.name} error={errors.of('name')} hint={text.business.loginHint(company.slug)}>
            {(props) => <input {...props} value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} className={inputClass} />}
          </Field>
          <Field label={text.business.tagline} error={errors.of('tagline')} hint={text.business.taglineHint(defaultTagline())}>
            {(props) => <input {...props} value={tagline} onChange={(event) => setTagline(event.target.value)} maxLength={60} placeholder={defaultTagline()} className={inputClass} />}
          </Field>
          <Field label={text.business.color} error={errors.of('primary_color') ?? (isColorValid ? undefined : text.business.colorFormat)} hint={text.business.colorHint}>
            {(props) => (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="color"
                  aria-label={text.business.pickColor}
                  value={isHexColor(color) ? color : DEFAULT_COLOR}
                  onChange={(event) => setColor(event.target.value)}
                  className="h-11 w-14 cursor-pointer rounded-lg border border-outline bg-surface-container-lowest p-1"
                />
                <div className="w-32">
                  <input {...props} value={color} onChange={(event) => setColor(event.target.value.trim().toLowerCase())} maxLength={7} placeholder={text.business.default} className={inputClass} />
                </div>
                {color && (
                  <button type="button" onClick={() => setColor('')} className={buttonGhost}>
                    {text.business.useDefault}
                  </button>
                )}
              </div>
            )}
          </Field>
          <Field label={text.business.logo} error={errors.of('logo')} hint={text.business.logoHint}>
            {(props) => (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  {...props}
                  key={logo ? 'filled' : 'empty'}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    setLogo(file);
                    void shrinkPhoto(file, LOGO_MAX_WIDTH);
                  }}
                  className={logo ? 'sr-only' : 'max-w-full text-sm file:mr-3 file:h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surface-container-high file:px-4 file:font-semibold'}
                />
                {logo && <span className="text-[15px] font-semibold wrap-anywhere">{logo.name}</span>}
                {(logo || (company.logo_url && !isLogoRemoved)) && (
                  <button type="button" onClick={() => (logo ? setLogo(null) : setIsLogoRemoved(true))} className={buttonGhost}>
                    {logo ? text.business.unpick : text.business.removeLogo}
                  </button>
                )}
              </div>
            )}
          </Field>
          {errors.general && <Alert>{errors.general}</Alert>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={save.isPending || !isColorValid} className={buttonPrimary}>
              {save.isPending ? text.common.saving : text.common.save}
            </button>
            <span role="status" className="text-[15px] font-semibold text-ready">
              {save.isSuccess && !save.isPending ? text.common.saved : ''}
            </span>
          </div>
        </form>

        <div className="flex flex-col gap-4" style={brandVars(color || DEFAULT_COLOR) as CSSProperties}>
          <section aria-label={text.business.customerPreview} className="flex flex-col items-center rounded-2xl bg-surface-container-lowest p-6 text-center">
            <h2 className="mb-4 text-sm font-semibold text-on-surface-variant">{text.business.inCustomerApp}</h2>
            <CustomerLogo company={preview} />
            <p className="mt-3 text-2xl font-extrabold wrap-anywhere">{preview.name}</p>
            <p className="mt-1 text-sm font-semibold text-primary wrap-anywhere">{tagline.trim() || defaultTagline()}</p>
          </section>
          <section aria-label={text.business.staffPreview} className="overflow-hidden rounded-2xl bg-primary-container px-6 pb-6 text-on-primary">
            <div className="flex min-h-18 items-center gap-3 py-3">
              <span className="shrink-0 rounded-xl bg-white p-1.5">
                <BrandMark company={preview} size={36} />
              </span>
              <span className="call-name line-clamp-2 min-w-0 text-2xl wrap-anywhere">{preview.name}</span>
            </div>
            <div aria-hidden className="relative z-10 -mx-2 h-2.5 rounded-full bg-inverse-surface" />
            <div className="ticket -mt-1 flex flex-col gap-3 p-5 text-on-surface" aria-hidden>
              <p className="call-name text-3xl">{text.login.signIn}</p>
              <span className="h-11 rounded-lg border border-outline" />
              <span className="flex h-11 items-center justify-center rounded-lg bg-primary-container text-[15px] font-bold text-on-primary">{text.login.signIn}</span>
              <span className="text-center text-sm font-semibold text-primary">{text.login.signInAsOwner}</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
