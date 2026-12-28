import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { useLowStock } from '../hooks/useLowStock';
import { lockedOutText, useIsDown } from '../lib/connection';
import { roleLabels } from '../lib/format';
import { TICKET_MOVE } from '../lib/motion';
import type { StaffRole } from '../lib/types';
import { BrandMark } from './BrandMark';
import { LanguageButton } from './LanguageButton';
import { ConnectionBanner } from './ConnectionBanner';
import { StockAlert } from './StockAlert';
import { Icon } from './ui';
import { text } from '../lib/language';

const navigationLinks = (): Partial<Record<StaffRole, { to: string; label: string }[]>> => ({
    kasir: [
        { to: '/kasir', label: text.nav.board },
        { to: '/antrean', label: text.nav.queue },
        { to: '/kasir/transaksi', label: text.nav.transactions },
    ],
    dapur: [{ to: '/dapur', label: text.common.kitchen }],
});
const iconButton = 'flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high lg:px-3';

/** Kerangka kasir & dapur: header ringkas + tombol Perbarui global. */
export function StaffShell() {
    const { staff, logout } = useStaff();
    const queryClient = useQueryClient();
    const lowStocks = useLowStock();
    const { pathname } = useLocation();
    const links = (staff && navigationLinks()[staff.role]) ?? [];
    // Tiga menu tidak muat sebaris dengan tombol lain di HP, jadi turun ke barisnya sendiri.
    const hasTabs = links.length > 1;
    const [refreshing, setRefreshing] = useState(false);
    const isDown = useIsDown();
    const leave = () => {
        if (!isDown || staff?.role !== 'kasir' || confirm(text.connection.confirmLeave(lockedOutText()))) void logout();
    };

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
        <div className={`min-h-dvh ${hasTabs ? 'max-sm:[--staff-header:6.25rem]' : ''}`}>
            <header className="sticky top-0 z-30 bg-surface">
                <div className={`mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 ${hasTabs ? 'max-sm:h-auto max-sm:flex-wrap max-sm:gap-y-0' : ''}`}>
                    <div className={`flex min-w-0 items-center gap-2 md:gap-5 ${hasTabs ? 'max-sm:contents' : ''}`}>
                        <div className={`flex min-w-0 items-center gap-2 ${hasTabs ? 'max-sm:h-14 max-sm:flex-1' : ''}`}>
                            {/* Di HP, logo lebar akan menutupi navigasi. */}
                            {staff && <BrandMark company={staff.company} className="max-md:max-w-8" />}
                            <span className={`max-w-60 truncate font-extrabold tracking-tight ${hasTabs ? 'max-md:hidden max-sm:block' : 'max-md:hidden'}`}>{staff?.company.name}</span>
                            <span className="sr-only">{staff && roleLabels()[staff.role]}</span>
                        </div>
                        <nav className={`flex ${hasTabs ? 'max-sm:order-last max-sm:w-full' : ''}`}>
                            {links.map((link) => (
                                // end: di /kasir/transaksi, menu Papan (/kasir) tidak ikut aktif.
                                <NavLink key={link.to} to={link.to} end={pathname === '/kasir/transaksi'} className={`relative flex h-14 items-center px-3 text-[15px] font-bold ${hasTabs ? 'max-sm:h-11 max-sm:flex-1 max-sm:justify-center' : ''}`}>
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
                        <LanguageButton className="rounded-md text-on-surface-variant hover:bg-surface-container-high" />
                        <button
                            onClick={refresh}
                            aria-label={text.common.refresh}
                            className={iconButton}
                        >
                            <span className={`flex h-5 w-5 items-center justify-center ${refreshing ? 'animate-spin' : ''}`}>
                                <Icon name="sync" />
                            </span>
                            <span className="hidden lg:inline">{text.common.refresh}</span>
                        </button>
                        <NavLink to="/akun" aria-label={text.common.account} className={iconButton}>
                            <Icon name="person" />
                            <span className="hidden max-w-32 truncate lg:inline">{staff?.name}</span>
                        </NavLink>
                        <button
                            onClick={leave}
                            aria-label={text.common.signOut}
                            className={iconButton}
                        >
                            <Icon name="logout" />
                            <span className="hidden lg:inline">{text.common.signOut}</span>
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
