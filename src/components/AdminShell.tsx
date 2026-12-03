import { NavLink, Outlet } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { Icon } from './ui';

const items = [
    { to: '/admin', icon: 'bar_chart', label: 'Laporan', end: true },
    { to: '/admin/stok', icon: 'inventory_2', label: 'Stok', end: false },
    { to: '/admin/menu', icon: 'restaurant_menu', label: 'Menu', end: false },
    { to: '/admin/log', icon: 'history', label: 'Log Aktivitas', end: false },
    { to: '/admin/kasir', icon: 'point_of_sale', label: 'Papan Kasir', end: false },
];

export function AdminShell() {
    const { logout } = useStaff();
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
                            <p className="text-[11px] font-semibold text-on-surface-variant">Admin</p>
                        </div>
                    </div>
                    <button onClick={logout} aria-label="Keluar" className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high md:hidden">
                        <Icon name="logout" />
                    </button>
                </div>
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
                <Outlet />
            </main>
        </div>
    );
}
