import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { api } from '../lib/api';
import { useFailures, useIsDown } from '../lib/connection';
import { ownerOf, saveSnapshot, syncQueue, useQueue } from '../lib/offline';
import type { CashierMenu } from '../lib/types';

const SNAPSHOT_MS = 30_000;
const PING_MS = 5_000;
/** Kegagalan pertama cepat dipastikan, supaya kasir tidak menunggu di layar yang macet. */
const RECHECK_MS = 2_000;

/** Pantau server. Di perangkat kasir sekaligus menyimpan data darurat dan mengirim antreannya. */
export function useConnection() {
    const { staff } = useStaff();
    const queryClient = useQueryClient();
    const failures = useFailures();
    const isDown = useIsDown();
    const isCashier = staff?.role === 'kasir';
    const owner = staff ? ownerOf(staff) : '';
    const queue = useQueue(owner);
    const waiting = queue.filter((order) => !order.error).length;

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
        const timer = setInterval(ping, isDown ? PING_MS : RECHECK_MS);
        window.addEventListener('online', ping);
        return () => {
            clearInterval(timer);
            window.removeEventListener('online', ping);
        };
    }, [failures, isDown]);

    useEffect(() => {
        if (!isCashier || isDown || !waiting) return;
        const send = () => void syncQueue(owner).then(() => queryClient.invalidateQueries({ queryKey: ['offline-menus'] }));
        send();
        const timer = setInterval(send, SNAPSHOT_MS);
        return () => clearInterval(timer);
    }, [isCashier, isDown, waiting, owner, queryClient]);

    return { isDown, isCashier, owner, queue };
}
