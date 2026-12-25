import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { api } from '../lib/api';
import { DOWN_AFTER, useFailures } from '../lib/connection';
import { ownerOf, saveSnapshot, syncQueue, useQueue, useStrandedQueue } from '../lib/offline';
import type { CashierMenu } from '../lib/types';
import { Icon } from './ui';

export const OFFLINE_PATH = '/kasir/darurat';
const SNAPSHOT_MS = 30_000;
const PING_MS = 5_000;

/** Status koneksi untuk layar kasir dan dapur. Di perangkat kasir sekaligus menyimpan data darurat dan mengirim antreannya. */
export function ConnectionBanner() {
    const { staff } = useStaff();
    const { pathname } = useLocation();
    const queryClient = useQueryClient();
    const failures = useFailures();
    const isDown = failures >= DOWN_AFTER;
    const isCashier = staff?.role === 'kasir';
    const owner = staff ? ownerOf(staff) : '';
    const queue = useQueue(owner);
    const waiting = queue.filter((order) => !order.error).length;
    const stranded = useStrandedQueue(owner);

    useQuery({
        queryKey: ['offline-menus', owner],
        enabled: isCashier,
        refetchInterval: SNAPSHOT_MS,
        staleTime: 0,
        queryFn: async () => {
            const menus = (await api.get('/internal/cashier/menus')).data.data as CashierMenu[];
            saveSnapshot(owner, menus);
            return menus;
        },
    });

    // Selagi bermasalah, tanya terus sampai server menjawab lagi.
    useEffect(() => {
        if (!failures) return;
        const ping = () => void api.get('/internal/auth/me').catch(() => {});
        const timer = setInterval(ping, PING_MS);
        window.addEventListener('online', ping);
        return () => {
            clearInterval(timer);
            window.removeEventListener('online', ping);
        };
    }, [failures]);

    useEffect(() => {
        if (!isCashier || isDown || !waiting) return;
        const send = () => void syncQueue(owner).then(() => queryClient.invalidateQueries({ queryKey: ['offline-menus'] }));
        send();
        const timer = setInterval(send, SNAPSHOT_MS);
        return () => clearInterval(timer);
    }, [isCashier, isDown, waiting, owner, queryClient]);

    const isOnOfflinePage = pathname === OFFLINE_PATH;
    const showsStatus = isDown || (isCashier && queue.length > 0 && !isOnOfflinePage);
    // Antrean itu tidak bisa dikirim dengan akun ini, jadi jangan sampai terlupa.
    const places = [...new Set(stranded.map((order) => {
        const [slug, code] = order.owner.split('/');
        return slug === staff?.company.slug ? `cabang ${code}` : `usaha ${slug}`;
    }))].join(', ');

    return (
        <>
            {isCashier && places && (
                <p role="status" className="flex items-center justify-center gap-2 bg-error-container px-4 py-2 text-center text-sm font-bold text-on-error-container">
                    <Icon name="cloud_upload" />
                    {stranded.length} pesanan darurat {places} di perangkat ini belum terkirim. Minta kasir {places} masuk di sini.
                </p>
            )}
            {showsStatus && (
                <div role="status" className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2 text-sm font-bold ${isDown ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-on-surface'}`}>
                    <span className="flex items-center gap-2">
                        <Icon name={isDown ? 'cloud_off' : 'cloud_upload'} />
                        {!isDown && `${queue.length} pesanan darurat belum terkirim.`}
                        {isDown && (isCashier ? 'Server tidak bisa dihubungi.' : 'Koneksi ke server terputus. Pesanan baru tidak muncul di sini, minta catatan kertas dari kasir.')}
                    </span>
                    {isCashier && !isOnOfflinePage && (
                        <Link to={OFFLINE_PATH} className="flex min-h-11 items-center underline">
                            {isDown ? 'Masuk mode darurat' : 'Lihat'}
                        </Link>
                    )}
                </div>
            )}
        </>
    );
}
