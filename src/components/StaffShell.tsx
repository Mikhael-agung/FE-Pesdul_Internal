import { Link, Outlet } from 'react-router-dom';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { ROLE_LABEL } from '../lib/format';
import { Icon } from './ui';

/** Kerangka kasir & dapur: header ringkas + tombol Perbarui global. */
export function StaffShell() {
    const { staff, logout } = useStaff();
    const qc = useQueryClient();
    const fetching = useIsFetching() > 0;

    return (
        <div className="min-h-dvh">
            <header className="sticky top-0 z-30 bg-surface/90 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
                    <Link to="/" className="flex items-center gap-2">
                        <img src="/logo-icon.svg" alt="" className="h-8 w-8" />
                        <span className="font-headline text-base font-extrabold tracking-tight text-primary">PESDUL'S</span>
                        <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-on-primary">
                            {staff ? ROLE_LABEL[staff.role] : ''}
                        </span>
                    </Link>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => qc.invalidateQueries()}
                            aria-label="Perbarui"
                            className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high"
                        >
                            <span className={`flex h-5 w-5 items-center justify-center ${fetching ? 'animate-spin' : ''}`}>
                                <Icon name="sync" />
                            </span>
                            <span className="hidden sm:inline">Perbarui</span>
                        </button>
                        <button
                            onClick={logout}
                            aria-label="Keluar"
                            className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high"
                        >
                            <Icon name="logout" />
                            <span className="hidden sm:inline">Keluar</span>
                        </button>
                    </div>
                </div>
            </header>
            <main className="mx-auto w-full max-w-7xl px-4 py-4">
                <Outlet />
            </main>
        </div>
    );
}
