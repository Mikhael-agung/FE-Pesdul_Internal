import { useState, type Ref } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { api, friendlyError } from '../lib/api';
import { useKitchenQueue } from '../hooks/useStaffOrders';
import { useNow } from '../hooks/useNow';
import { addonText, elapsed, shortCode, spiceLabel, timeOnly, waitTone, type WaitTone } from '../lib/format';
import { DROP_IN, TEAR_OFF, TICKET_MOVE } from '../lib/motion';
import { OrderCode, Rail } from '../components/Rail';
import { Alert, btnPrimary, Empty, ErrorBox, Icon, Loading, TableBadge, TypeBadge } from '../components/ui';
import type { KitchenCard } from '../lib/types';

const BAND_CLS: Record<WaitTone, string> = {
    fresh: 'bg-surface-container-high text-on-surface',
    slow: 'bg-late text-on-late',
    late: 'bg-error text-white',
};

function Ticket({ c, index, onDone, busy, ref }: { c: KitchenCard; index: number; onDone: () => void; busy: boolean; ref?: Ref<HTMLLIElement> }) {
    const now = useNow();
    return (
        <motion.li
            ref={ref}
            layout="position"
            initial={DROP_IN}
            animate={{ y: 0, opacity: 1 }}
            exit={TEAR_OFF}
            transition={TICKET_MOVE}
            data-testid="kitchen-card"
            className="ticket flex flex-col"
        >
            <div className={`digits flex items-end justify-between gap-3 px-4 pb-3 pt-4 transition-colors ${BAND_CLS[waitTone(c.scanned_at, now)]}`}>
                <div>
                    <p className="text-sm font-semibold">Urutan {index + 1}</p>
                    <p className="call-name text-5xl">{shortCode(c.code)}</p>
                </div>
                <div className="text-right">
                    <p className="text-2xl font-extrabold leading-tight">{elapsed(c.scanned_at, now)}</p>
                    <p className="text-sm font-semibold">Masuk {timeOnly(c.scanned_at)}</p>
                </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                    <TableBadge number={c.table_number} type={c.order_type} large />
                    <TypeBadge type={c.order_type} large />
                </div>
                <OrderCode code={c.code} />
            </div>
            <ul className="divide-y divide-dashed divide-outline-variant px-4 py-1">
                {c.items.map((it, i) => (
                    <li key={i} className="grid grid-cols-[2.75rem_minmax(0,1fr)] py-3">
                        <span className="digits text-2xl font-extrabold leading-7">{it.qty}×</span>
                        <div className="flex flex-col gap-1.5">
                            <p className="text-xl font-bold leading-7">
                                {it.name}
                                {spiceLabel(it.spice_level) && (
                                    <span className="ml-2 inline-block rounded bg-secondary-fixed px-2 text-base font-bold text-primary">{spiceLabel(it.spice_level)}</span>
                                )}
                            </p>
                            {it.addons.length > 0 && <p className="text-base font-medium">{addonText(it.addons)}</p>}
                            {it.note && (
                                <p className="flex items-start gap-1.5 rounded bg-error-container px-2 py-1.5 text-base font-bold text-on-error-container">
                                    <Icon name="sticky_note_2" />
                                    {it.note}
                                </p>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
            <div className="px-4 pb-4 pt-1">
                <button onClick={onDone} disabled={busy} className={`${btnPrimary} h-14 w-full text-lg`}>
                    Selesai
                </button>
            </div>
        </motion.li>
    );
}

export default function Kitchen() {
    const qc = useQueryClient();
    const q = useKitchenQueue();
    const [err, setErr] = useState('');

    const complete = useMutation({
        mutationFn: async (code: string) => (await api.post(`/internal/orders/${code}/complete`)).data.data,
        onSuccess: (_d, code) => {
            setErr('');
            // card langsung hilang tanpa menunggu polling berikutnya
            qc.setQueryData<KitchenCard[]>(['kitchen-queue'], (old) => old?.filter((c) => c.code !== code));
        },
        onError: (e) => setErr(friendlyError(e)),
        onSettled: () => qc.invalidateQueries({ queryKey: ['kitchen-queue'] }),
    });

    const list = q.data ?? [];

    return (
        <div>
            <Rail as="h1" title="Antrean dapur" count={list.length} />
            {err && (
                <div className="mt-4">
                    <Alert>{err}</Alert>
                </div>
            )}
            {q.isLoading && <Loading />}
            {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
            {/* Dipasang setelah data ada, supaya hanya tiket yang datang belakangan yang turun dari rel. */}
            {q.data && (
                <ul className="relative grid items-start gap-x-4 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
                    <AnimatePresence initial={false} mode="popLayout">
                        {list.map((c, i) => (
                            <Ticket
                                key={c.code}
                                c={c}
                                index={i}
                                busy={complete.isPending && complete.variables === c.code}
                                onDone={() => complete.mutate(c.code)}
                            />
                        ))}
                    </AnimatePresence>
                </ul>
            )}
            {q.isSuccess && list.length === 0 && <Empty icon="soup_kitchen" text="Tidak ada antrean. Tiket baru turun di sini setelah kasir mengirim pesanan." />}
        </div>
    );
}
