import { useState, type Ref } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { api, friendlyError } from '../lib/api';
import { useKitchenQueue } from '../hooks/useStaffOrders';
import { useNow } from '../hooks/useNow';
import { addonText, elapsed, shortCode, spiceLabel, timeOnly, waitTone, type WaitTone } from '../lib/format';
import { DROP_IN, TEAR_OFF, TICKET_MOVE } from '../lib/motion';
import { OrderCode, Rail } from '../components/Rail';
import { Alert, buttonPrimary, Empty, ErrorBox, Icon, Loading, TableBadge, TypeBadge } from '../components/ui';
import type { KitchenCard } from '../lib/types';
import { text } from '../lib/language';

const BAND_CLASS: Record<WaitTone, string> = {
    fresh: 'bg-surface-container-high text-on-surface',
    slow: 'bg-late text-on-late',
    late: 'bg-error text-white',
};

function Ticket({ card, index, onDone, busy, ref }: { card: KitchenCard; index: number; onDone: () => void; busy: boolean; ref?: Ref<HTMLLIElement> }) {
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
            <div className={`digits flex items-end justify-between gap-3 px-4 pb-3 pt-4 transition-colors ${BAND_CLASS[waitTone(card.scanned_at, now)]}`}>
                <div>
                    <p className="text-sm font-semibold">{text.kitchen.position(index + 1)}</p>
                    <p className="call-name text-5xl">{shortCode(card.code)}</p>
                </div>
                <div className="text-right">
                    <p className="text-2xl font-extrabold leading-tight">{elapsed(card.scanned_at, now)}</p>
                    <p className="text-sm font-semibold">{text.board.sentAt(timeOnly(card.scanned_at))}</p>
                </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                    <TableBadge number={card.table_number} type={card.order_type} large />
                    <TypeBadge type={card.order_type} large />
                </div>
                <OrderCode code={card.code} />
            </div>
            <ul className="divide-y divide-dashed divide-outline-variant px-4 py-1">
                {card.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="grid grid-cols-[2.75rem_minmax(0,1fr)] py-3">
                        <span className="digits text-2xl font-extrabold leading-7">{item.qty}×</span>
                        <div className="flex min-w-0 flex-col gap-1.5 wrap-anywhere">
                            <p className="text-xl font-bold leading-7">
                                {item.name}
                                {spiceLabel(item.spice_level) && (
                                    <span className="ml-2 inline-block rounded bg-secondary-fixed px-2 text-base font-bold text-primary">{spiceLabel(item.spice_level)}</span>
                                )}
                            </p>
                            {item.addons.length > 0 && <p className="text-base font-medium">{addonText(item.addons)}</p>}
                            {item.note && (
                                <p className="flex items-start gap-1.5 rounded bg-error-container px-2 py-1.5 text-base font-bold text-on-error-container">
                                    <Icon name="sticky_note_2" />
                                    {item.note}
                                </p>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
            <div className="px-4 pb-4 pt-1">
                <button onClick={onDone} disabled={busy} className={`${buttonPrimary} h-14 w-full text-lg`}>
                    {text.common.done}
                </button>
            </div>
        </motion.li>
    );
}

export default function Kitchen() {
    const queryClient = useQueryClient();
    const queueQuery = useKitchenQueue();
    const [errorMessage, setErrorMessage] = useState('');

    const complete = useMutation({
        mutationFn: async (code: string) => (await api.post(`/internal/orders/${code}/complete`)).data.data,
        onSuccess: (_response, code) => {
            setErrorMessage('');
            // card langsung hilang tanpa menunggu polling berikutnya
            queryClient.setQueryData<KitchenCard[]>(['kitchen-queue'], (old) => old?.filter((card) => card.code !== code));
        },
        onError: (error) => setErrorMessage(friendlyError(error)),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] }),
    });

    const list = queueQuery.data ?? [];

    return (
        <div>
            <Rail as="h1" title={text.kitchen.queue} count={list.length} />
            {errorMessage && (
                <div className="mt-4">
                    <Alert>{errorMessage}</Alert>
                </div>
            )}
            {queueQuery.isLoading && <Loading />}
            {queueQuery.isError && <ErrorBox onRetry={() => queueQuery.refetch()} />}
            {/* Dipasang setelah data ada, supaya hanya tiket yang datang belakangan yang turun dari rel. */}
            {queueQuery.data && (
                <ul className="relative grid items-start gap-x-4 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
                    <AnimatePresence initial={false} mode="popLayout">
                        {list.map((card, index) => (
                            <Ticket
                                key={card.code}
                                card={card}
                                index={index}
                                busy={complete.isPending && complete.variables === card.code}
                                onDone={() => complete.mutate(card.code)}
                            />
                        ))}
                    </AnimatePresence>
                </ul>
            )}
            {queueQuery.isSuccess && list.length === 0 && <Empty icon="soup_kitchen" text={text.kitchen.empty} />}
        </div>
    );
}
