import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { useBranches } from '../hooks/useBranches';
import { useIdleLogout } from '../hooks/useIdleLogout';
import { useLowStock } from '../hooks/useLowStock';
import { roleLabels } from '../lib/format';
import { TICKET_MOVE } from '../lib/motion';
import { LanguageButton } from './LanguageButton';
import { BrandMark } from './BrandMark';
import { StockAlert } from './StockAlert';
import { ErrorBox, Icon, inputClass, Loading } from './ui';
import { text } from '../lib/language';

type NavItem = { to: string; icon: string; label: string; end?: boolean };
const menuGroups = (): { title: string; ownerOnly?: boolean; items: NavItem[] }[] => [
    {
        title: text.nav.sales,
        items: [
            { to: '/admin', icon: 'monitoring', label: text.nav.reports, end: true },
            { to: '/admin/transaksi', icon: 'receipt_long', label: text.nav.transactions },
            { to: '/admin/kasir', icon: 'point_of_sale', label: text.nav.cashierBoard },
            { to: '/admin/antrean', icon: 'hourglass_top', label: text.nav.tableQueue },
        ],
    },
    {
        title: text.nav.operations,
        items: [
            { to: '/admin/menu', icon: 'restaurant_menu', label: text.common.menu },
            { to: '/admin/addon', icon: 'add_circle', label: 'Add-on' },
            { to: '/admin/stok', icon: 'inventory_2', label: text.common.stock },
            { to: '/admin/meja', icon: 'table_restaurant', label: text.nav.tables },
        ],
    },
    {
        title: text.nav.team,
        items: [
            { to: '/admin/karyawan', icon: 'badge', label: text.nav.employees },
            { to: '/admin/log', icon: 'history', label: text.nav.activityLog },
        ],
    },
    {
        title: text.nav.business,
        ownerOnly: true,
        items: [
            { to: '/admin/cabang', icon: 'storefront', label: text.common.branches },
            { to: '/admin/promo', icon: 'campaign', label: text.nav.promos },
            { to: '/admin/usaha', icon: 'palette', label: text.nav.businessProfile },
        ],
    },
];

/** Super Admin memilih cabang yang dibuka. Satu cabang langsung terpilih, cabang yang sudah tidak ada dilepas. */
function BranchPicker() {
    const { branch, setBranch } = useStaff();
    const { data: list } = useBranches();

    useEffect(() => {
        if (!list) return;
        if (list.length === 1 && branch !== list[0].code) setBranch(list[0].code);
        else if (branch && !list.some((availableBranch) => availableBranch.code === branch)) setBranch(null);
    }, [list, branch, setBranch]);

    // Tampil sejak awal walau datanya belum ada, supaya menu di bawahnya tidak bergeser.
    return (
        <label className="flex flex-col gap-1.5 text-sm text-on-surface-variant">
            {text.common.branch}
            <select disabled={!list} value={branch ?? ''} onChange={(event) => setBranch(event.target.value || null)} className={inputClass}>
                {list?.length !== 1 && <option value="">{text.common.allBranches}</option>}
                {list?.map((availableBranch) => (
                    <option key={availableBranch.id} value={availableBranch.code}>
                        {availableBranch.name}
                        {!availableBranch.is_active && ` ${text.common.inactiveNote}`}
                    </option>
                ))}
            </select>
        </label>
    );
}

/** Untuk halaman yang datanya per cabang, misalnya stok. Saat Super Admin memilih "Semua cabang", yang tampil `all`. */
export function RequireBranch({ children, all }: { children: ReactNode; all: ReactNode }) {
    const { staff, branch } = useStaff();
    const { data: list, isError, refetch } = useBranches();
    if (staff?.role !== 'super_admin' || branch) return children;
    if (isError) return <ErrorBox onRetry={() => refetch()} />;
    if (!list || list.length === 1) return <Loading />;
    return all;
}

export function AdminShell() {
    const { staff, branch, logout } = useStaff();
    const isEnding = useIdleLogout(logout);
    const lowStocks = useLowStock();
    const lowCount = lowStocks.reduce((total, stock) => total + stock.items.length, 0);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const menuButton = useRef<HTMLButtonElement>(null);
    const navRef = useRef<HTMLElement>(null);
    const { pathname } = useLocation();

    // Di layar pendek menu halaman ini bisa berada di luar area gulir.
    useEffect(() => {
        // Kurung kurawal wajib: scrollIntoView di Chrome baru mengembalikan Promise, dan React mengira itu fungsi pembersih.
        navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    }, [pathname]);

    useEffect(() => {
        if (!isMenuOpen) return;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            setIsMenuOpen(false);
            menuButton.current?.focus();
        };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [isMenuOpen]);

    return (
        <div className="min-h-dvh bg-canvas md:flex">
            <aside className="sticky top-0 z-30 max-h-dvh overflow-y-auto border-b border-surface-container-high bg-canvas md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:overflow-hidden md:border-b-0 md:border-r">
                <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-4 md:h-20 md:px-5">
                    <div className="flex min-w-0 items-center gap-2.5">
                        {staff && <BrandMark company={staff.company} />}
                        <p className="line-clamp-2 min-w-0 break-words text-lg font-extrabold leading-tight tracking-tight">{staff?.company.name}</p>
                    </div>
                    <LanguageButton className="ml-auto rounded-xl hover:bg-surface-container-high" />
                    <button
                        ref={menuButton}
                        onClick={() => setIsMenuOpen(!isMenuOpen)}
                        aria-expanded={isMenuOpen}
                        aria-controls="admin-menu"
                        className="press flex h-11 items-center gap-2 rounded-xl bg-surface-container-high px-4 text-[15px] font-semibold md:hidden"
                    >
                        <Icon name={isMenuOpen ? 'close' : 'menu'} />
                        {text.common.menu}
                    </button>
                </div>

                {/* BranchPicker tetap terpasang saat menu ponsel tertutup, karena ia juga memilih cabang otomatis. */}
                <div id="admin-menu" className={`${isMenuOpen ? 'flex' : 'hidden'} flex-col gap-5 px-3 pb-4 md:flex md:min-h-0 md:flex-1 md:gap-4`}>
                    {staff?.role === 'super_admin' && (
                        <div className="px-2">
                            <BranchPicker />
                        </div>
                    )}
                    {/* Di layar pendek hanya menunya yang digulir, tombol akun dan keluar tetap terlihat. */}
                    <nav ref={navRef} className="flex flex-col gap-5 md:-mx-3 md:min-h-0 md:flex-1 md:gap-4 md:overflow-y-auto md:px-3">
                        {menuGroups().filter((group) => !group.ownerOnly || staff?.role === 'super_admin').map((group) => (
                            <div key={group.title}>
                                <p className="mb-1 px-3 text-sm text-on-surface-variant">{group.title}</p>
                                {group.items.map((item) => (
                                    <NavLink
                                        key={item.to}
                                        to={item.to}
                                        end={item.end}
                                        onClick={() => setIsMenuOpen(false)}
                                        className={({ isActive }) =>
                                            `relative flex h-11 items-center gap-3 md:pointer-fine:h-10 rounded-xl px-3 text-[15px] font-semibold transition-colors ${isActive ? 'text-white' : 'text-on-surface hover:bg-surface-container-high'}`
                                        }
                                    >
                                        {({ isActive }) => (
                                            <>
                                                {isActive && <motion.span layoutId="admin-nav" transition={TICKET_MOVE} className="absolute inset-0 rounded-xl bg-night" />}
                                                <span className="relative flex">
                                                    <Icon name={item.icon} />
                                                </span>
                                                <span className="relative">{item.label}</span>
                                                {item.to === '/admin/stok' && lowCount > 0 && (
                                                    <span className="relative ml-auto rounded-full bg-late px-2 py-0.5 text-sm font-bold text-on-late">
                                                        {lowCount}
                                                        <span className="sr-only"> {text.nav.runningLow}</span>
                                                    </span>
                                                )}
                                            </>
                                        )}
                                    </NavLink>
                                ))}
                            </div>
                        ))}
                    </nav>
                    <div className="flex items-center justify-between gap-2 border-t border-surface-container-high px-2 pt-4">
                        <NavLink
                            to="/admin/akun"
                            onClick={() => setIsMenuOpen(false)}
                            aria-label={text.nav.accountOf(staff?.name)}
                            className={({ isActive }) => `min-w-0 flex-1 rounded-xl px-2 py-1.5 hover:bg-surface-container-high ${isActive ? 'bg-surface-container-high' : ''}`}
                        >
                            <p className="truncate text-[15px] font-bold">{staff?.name}</p>
                            <p className="truncate text-sm text-on-surface-variant">
                                {staff && roleLabels()[staff.role]}
                                {staff?.branch && `, ${staff.branch.name}`}
                            </p>
                        </NavLink>
                        <button onClick={logout} aria-label={text.common.signOut} title={text.common.signOut} className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-surface-container-high">
                            <Icon name="logout" />
                        </button>
                    </div>
                </div>
            </aside>
            <main className="min-w-0 flex-1 px-4 pb-10 pt-5 md:px-8 md:pt-7">
                <div className="mx-auto max-w-7xl">
                    <StockAlert stocks={lowStocks} />
                    {/* key: ganti cabang memuat ulang halaman, isian cabang sebelumnya tidak boleh ikut tersimpan */}
                    <Outlet key={branch ?? 'semua'} />
                </div>
            </main>
            {/* z di atas dialog: isian yang belum disimpan ikut hilang saat keluar. */}
            {isEnding && (
                <p role="alert" className="fixed inset-x-4 bottom-4 z-[100] mx-auto max-w-md rounded-xl bg-night p-4 text-center text-[15px] font-semibold text-white shadow-lg">
                    {text.nav.idleWarning}
                </p>
            )}
        </div>
    );
}
