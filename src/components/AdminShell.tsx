import { useEffect, type ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { api } from '../lib/api';
import { ROLE_LABEL } from '../lib/format';
import type { Branch } from '../lib/types';
import { Empty, ErrorBox, Icon, inputCls, Loading } from './ui';

const items = [
    { to: '/admin', icon: 'bar_chart', label: 'Laporan', end: true },
    { to: '/admin/stok', icon: 'inventory_2', label: 'Stok', end: false },
    { to: '/admin/menu', icon: 'restaurant_menu', label: 'Menu', end: false },
    { to: '/admin/addon', icon: 'add_circle', label: 'Add-on', end: false },
    { to: '/admin/log', icon: 'history', label: 'Log Aktivitas', end: false },
    { to: '/admin/kasir', icon: 'point_of_sale', label: 'Papan Kasir', end: false },
];

const useBranches = () => {
    const { staff } = useStaff();
    return useQuery({
        queryKey: ['branches'],
        enabled: staff?.role === 'super_admin',
        queryFn: async () => (await api.get('/internal/branches')).data.data as Branch[],
    });
};

/** Super Admin memilih cabang yang dibuka. Satu cabang langsung terpilih, cabang yang sudah tidak ada dilepas. */
function BranchPicker() {
    const { branch, setBranch } = useStaff();
    const { data: list } = useBranches();

    useEffect(() => {
        if (!list) return;
        if (list.length === 1 && branch !== list[0].code) setBranch(list[0].code);
        else if (branch && !list.some((b) => b.code === branch)) setBranch(null);
    }, [list, branch, setBranch]);

    if (!list) return null;
    return (
        <label className="flex flex-col gap-1 text-xs font-semibold text-on-surface-variant">
            Cabang
            <select value={branch ?? ''} onChange={(e) => setBranch(e.target.value || null)} className={inputCls}>
                {list.length !== 1 && <option value="">Semua cabang</option>}
                {list.map((b) => (
                    <option key={b.id} value={b.code}>
                        {b.name}
                        {!b.is_active && ' (nonaktif)'}
                    </option>
                ))}
            </select>
        </label>
    );
}

/** Untuk halaman yang datanya per cabang, misalnya stok. */
export function RequireBranch({ children }: { children: ReactNode }) {
    const { staff, branch } = useStaff();
    const { data: list, isError, refetch } = useBranches();
    if (staff?.role !== 'super_admin' || branch) return children;
    if (isError) return <ErrorBox onRetry={() => refetch()} />;
    if (!list || list.length === 1) return <Loading />;
    return <Empty icon="storefront" text="Pilih cabang dulu untuk membuka halaman ini." />;
}

export function AdminShell() {
    const { staff, branch, logout } = useStaff();
    const link = ({ isActive }: { isActive: boolean }) =>
        `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold whitespace-nowrap ${isActive ? 'bg-secondary-fixed text-primary' : 'text-on-surface-variant hover:bg-surface-container-high'
        }`;

    return (
        <div className="min-h-dvh md:flex">
            <aside className="border-b border-surface-container-high bg-surface-container-lowest md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
                <div className="flex items-center justify-between gap-2 px-4 py-3 md:py-5">
                    <div className="flex items-center gap-2">
                        <img src="/logo-icon.svg" alt="" className="h-8 w-8" />
                        <div className="leading-tight">
                            <p className="font-headline text-base font-extrabold tracking-tight text-primary">PESDUL'S</p>
                            <p className="text-[11px] font-semibold text-on-surface-variant">
                                {staff && ROLE_LABEL[staff.role]}
                                {staff?.branch && ` · ${staff.branch.name}`}
                            </p>
                        </div>
                    </div>
                    <button onClick={logout} aria-label="Keluar" className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high md:hidden">
                        <Icon name="logout" />
                    </button>
                </div>
                {staff?.role === 'super_admin' && (
                    <div className="px-4 pb-3">
                        <BranchPicker />
                    </div>
                )}
                <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible md:pb-0">
                    {items.map((i) => (
                        <NavLink key={i.to} to={i.to} end={i.end} className={link}>
                            <Icon name={i.icon} />
                            {i.label}
                        </NavLink>
                    ))}
                </nav>
                <div className="hidden p-3 md:block">
                    <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high">
                        <Icon name="logout" />
                        Keluar
                    </button>
                </div>
            </aside>
            <main className="min-w-0 flex-1 px-4 py-5 md:px-8">
                {/* key: ganti cabang memuat ulang halaman, isian cabang sebelumnya tidak boleh ikut tersimpan */}
                <Outlet key={branch ?? 'semua'} />
            </main>
        </div>
    );
}
