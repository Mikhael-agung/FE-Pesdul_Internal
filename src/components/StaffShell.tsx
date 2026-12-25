import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { useLowStock } from '../hooks/useLowStock';
import { ROLE_LABEL } from '../lib/format';
import { TICKET_MOVE } from '../lib/motion';
import type { StaffRole } from '../lib/types';
import { BrandMark } from './BrandMark';
import { ConnectionBanner } from './ConnectionBanner';
import { StockAlert } from './StockAlert';
import { Icon } from './ui';

const LINKS: Partial<Record<StaffRole, { to: string; label: string }[]>> = {
    kasir: [
        { to: '/kasir', label: 'Papan' },
        { to: '/antrean', label: 'Antrean' },
    ],
    dapur: [{ to: '/dapur', label: 'Dapur' }],
};
const iconButton = 'flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high lg:px-3';

/** Kerangka kasir & dapur: header ringkas + tombol Perbarui global. */
export function StaffShell() {
    const { staff, logout } = useStaff();
    const queryClient = useQueryClient();
    const lowStocks = useLowStock();
    const [refreshing, setRefreshing] = useState(false);

    // Ikon hanya berputar saat ditekan. Polling tiap 5 detik tidak perlu menarik perhatian.
    const refresh = async () => {
        setRefreshing(true);
        try {
            await queryClient.invalidateQueries();
        } finally {
            setRefreshing(false);
        }
    };

    return (
        <div className="min-h-dvh">
            <header className="sticky top-0 z-30 bg-surface">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
                    <div className="flex min-w-0 items-center gap-2 md:gap-5">
                        <div className="flex min-w-0 items-center gap-2">
                            {/* Di HP, logo lebar akan menutupi navigasi. */}
                            {staff && <BrandMark company={staff.company} className="max-md:max-w-8" />}
                            <span className="hidden max-w-60 truncate font-extrabold tracking-tight md:block">{staff?.company.name}</span>
                            <span className="sr-only">{staff && ROLE_LABEL[staff.role]}</span>
                        </div>
                        <nav className="flex">
                            {(staff && LINKS[staff.role])?.map((link) => (
                                <NavLink key={link.to} to={link.to} className="relative flex h-14 items-center px-3 text-[15px] font-bold">
                                    {({ isActive }) => (
                                        <>
                                            <span className={isActive ? '' : 'text-on-surface-variant'}>{link.label}</span>
                                            {isActive && <motion.span layoutId="staff-nav" transition={TICKET_MOVE} className="absolute inset-x-3 bottom-1.5 h-1 rounded-full bg-primary-container" />}
                                        </>
                                    )}
                                </NavLink>
                            ))}
                        </nav>
                    </div>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={refresh}
                            aria-label="Perbarui"
                            className={iconButton}
                        >
                            <span className={`flex h-5 w-5 items-center justify-center ${refreshing ? 'animate-spin' : ''}`}>
                                <Icon name="sync" />
                            </span>
                            <span className="hidden lg:inline">Perbarui</span>
                        </button>
                        <NavLink to="/akun" aria-label="Akun" className={iconButton}>
                            <Icon name="person" />
                            <span className="hidden max-w-32 truncate lg:inline">{staff?.name}</span>
                        </NavLink>
                        <button
                            onClick={logout}
                            aria-label="Keluar"
                            className={iconButton}
                        >
                            <Icon name="logout" />
                            <span className="hidden lg:inline">Keluar</span>
                        </button>
                    </div>
                </div>
            </header>
            <ConnectionBanner />
            <main className="mx-auto w-full max-w-7xl px-4 pb-10 pt-2">
                <StockAlert stocks={lowStocks} />
                <Outlet />
            </main>
        </div>
    );
}
