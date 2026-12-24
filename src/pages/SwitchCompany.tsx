import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Field } from '../components/Field';
import { TicketStage } from '../components/Rail';
import { buttonPrimary, Icon, inputClass } from '../components/ui';
import { api, friendlyError } from '../lib/api';
import { DEFAULT_COMPANY, homeFor, loginPath, readRecentCompanies } from '../lib/session';
import type { Company } from '../lib/types';

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ERRORS = { COMPANY_NOT_FOUND: 'Usaha tidak ditemukan. Periksa lagi alamatnya.' };

/** Terima "kopi-senja" maupun alamat login yang ditempel utuh. null bila bentuknya salah. */
function slugFrom(text: string) {
    const slug = text.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/login\/?$/, '').replace(/\/+$/, '').split('/').pop() ?? '';
    return SLUG_PATTERN.test(slug) ? slug : null;
}

/** Pindah ke halaman login usaha lain. Daftarnya usaha yang pernah dibuka di perangkat ini, ditambah usaha utama. */
export default function SwitchCompany() {
    const { staff } = useStaff();
    const navigate = useNavigate();
    const [address, setAddress] = useState('');
    const [recent] = useState(readRecentCompanies);
    const slug = slugFrom(address);
    const isMainListed = recent.some((company) => company.slug === DEFAULT_COMPANY);
    // Kunci dan isinya sama dengan halaman login. Gagal dimuat berarti usaha utama tidak ikut tampil.
    const main = useQuery({
        queryKey: ['company', DEFAULT_COMPANY],
        retry: false,
        staleTime: Infinity,
        enabled: !isMainListed,
        queryFn: async () => (await api.get(`/companies/${DEFAULT_COMPANY}`)).data.data as Company,
    });
    const companies = main.data && !isMainListed ? [...recent, main.data] : recent;

    // Dicek dulu, supaya salah ketik tidak membuka halaman login usaha yang tidak ada.
    const find = useMutation({
        mutationFn: async (target: string) => (await api.get(`/companies/${target}`)).data.data as Company,
        onSuccess: (company) => navigate(`/${company.slug}/login`),
    });

    if (staff) return <Navigate to={homeFor(staff.role)} replace />;

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (slug) find.mutate(slug);
    };
    const error = find.isError ? friendlyError(find.error, ERRORS) : address.trim() && !slug ? 'Hanya huruf, angka, dan tanda hubung. Contoh: kopi-senja' : undefined;

    return (
        <TicketStage>
            <h1 className="call-name mb-5 text-4xl">Ganti usaha</h1>
            {companies.length > 0 && (
                <section aria-labelledby="company-list" className="mb-6">
                    <h2 id="company-list" className="mb-2 text-sm font-semibold">Pilih usaha</h2>
                    <ul className="flex flex-col gap-2">
                        {companies.map((company) => (
                            <li key={company.slug}>
                                <Link to={`/${company.slug}/login`} className="flex min-h-14 items-center gap-3 rounded-lg border border-outline px-4 py-2 hover:bg-surface-container-low">
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-bold wrap-anywhere">{company.name}</span>
                                        <span className="block text-sm text-on-surface-variant wrap-anywhere">{company.slug}</span>
                                    </span>
                                    <Icon name="chevron_right" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label="Usaha lain" error={error} hint={`Tulis alamatnya, misalnya kopi-senja dari ${window.location.host}/kopi-senja/login.`}>
                    {(props) => (
                        <input
                            {...props}
                            value={address}
                            onChange={(event) => {
                                setAddress(event.target.value);
                                find.reset();
                            }}
                            required
                            autoCapitalize="none"
                            autoComplete="off"
                            spellCheck={false}
                            className={inputClass}
                        />
                    )}
                </Field>
                <button type="submit" disabled={!slug || find.isPending} className={buttonPrimary}>
                    {find.isPending ? 'Mencari...' : 'Lanjut'}
                </button>
            </form>
            <Link to={loginPath()} className="mt-3 flex h-11 items-center justify-center text-[15px] font-semibold text-primary">
                Kembali
            </Link>
        </TicketStage>
    );
}
