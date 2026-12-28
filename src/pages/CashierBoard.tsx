import { useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { api, friendlyError } from '../lib/api';
import { useStaff } from '../auth/StaffAuth';
import { useCashierBoard } from '../hooks/useStaffOrders';
import { useNow } from '../hooks/useNow';
import { elapsed, timeOnly, waitTone, type WaitTone } from '../lib/format';
import { DROP_IN, TEAR_OFF, TICKET_MOVE } from '../lib/motion';
import type { CashierBoard as Board, StaffOrderSummary } from '../lib/types';
import { Alert, buttonGhost, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, TableBadge, TypeBadge } from '../components/ui';
import { OrderCode, Rail } from '../components/Rail';
import OrderDetailModal from './OrderDetailModal';
import { OrderingControl } from '../components/OrderingControl';
import { text } from '../lib/language';

const WAIT_CLASS: Record<WaitTone, string> = {
    fresh: 'bg-surface-container-low text-on-surface',
    slow: 'bg-late text-on-late',
    late: 'bg-error text-white',
};

function CookingTicket({ order, isNew, onOpen }: { order: StaffOrderSummary; isNew: boolean; onOpen: () => void }) {
    const now = useNow();
    return (
        <motion.li
            layout="position"
            layoutId={order.code}
            initial={isNew ? DROP_IN : false}
            animate={{ y: 0, opacity: 1 }}
            transition={TICKET_MOVE}
            className="ticket"
            data-testid="board-card"
        >
            <button onClick={onOpen} className="press flex w-full items-start justify-between gap-3 p-4 text-left">
                <span className="flex min-w-0 flex-col items-start gap-2">
                    <span className="call-name line-clamp-2 pb-0.5 text-2xl wrap-anywhere">{order.customer_name}</span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <OrderCode code={order.code} />
                        <TableBadge number={order.table_number} type={order.order_type} />
                        <TypeBadge type={order.order_type} />
                    </span>
                </span>
                {order.scanned_at && (
                    <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className={`digits rounded px-2 py-1 text-base font-bold transition-colors ${WAIT_CLASS[waitTone(order.scanned_at, now)]}`}>{elapsed(order.scanned_at, now)}</span>
                        <span className="digits text-xs text-on-surface-variant">{text.board.sentAt(timeOnly(order.scanned_at))}</span>
                    </span>
                )}
            </button>
        </motion.li>
    );
}

function CookingList({ orders, onOpen }: { orders: StaffOrderSummary[]; onOpen: (code: string) => void }) {
    // Tiket yang sudah ada saat papan dibuka langsung terpasang; hanya yang datang belakangan yang turun dari rel.
    const [initialCodes] = useState(() => new Set(orders.map((order) => order.code)));
    if (orders.length === 0) return <Empty icon="skillet" text={text.board.kitchenEmpty} />;
    return (
        <ul className="flex flex-col gap-3">
            {orders.map((order) => (
                <CookingTicket key={order.code} order={order} isNew={!initialCodes.has(order.code)} onOpen={() => onOpen(order.code)} />
            ))}
        </ul>
    );
}

function ReadyTicket({ order, onOpen, action, ref }: { order: StaffOrderSummary; onOpen: () => void; action?: ReactNode; ref?: Ref<HTMLLIElement> }) {
    const now = useNow();
    return (
        <motion.li
            ref={ref}
            layout="position"
            layoutId={order.code}
            initial={false}
            animate={{ y: 0, opacity: 1 }}
            exit={TEAR_OFF}
            transition={TICKET_MOVE}
            className="ticket flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-end"
            data-testid="board-card"
        >
            <button onClick={onOpen} className="press flex min-w-0 flex-1 flex-col items-start gap-3 text-left">
                <span className="call-name line-clamp-2 pb-1 text-[clamp(2.5rem,5vw,3.75rem)] wrap-anywhere">{order.customer_name}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <OrderCode code={order.code} />
                    <TableBadge number={order.table_number} type={order.order_type} />
                    <TypeBadge type={order.order_type} />
                    {order.done_at && (
                        <span className="digits text-sm text-on-surface-variant">
                            {text.board.readyAt(timeOnly(order.done_at), elapsed(order.done_at, now))}
                        </span>
                    )}
                </span>
            </button>
            {action}
        </motion.li>
    );
}

export default function CashierBoard({ readOnly = false }: { readOnly?: boolean }) {
    const { staff } = useStaff();
    const canAct = staff?.role === 'kasir' && !readOnly;
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const boardQuery = useCashierBoard();
    const [open, setOpen] = useState<string | null>(null);
    const [manual, setManual] = useState('');
    const [errorMessage, setErrorMessage] = useState('');

    const pickup = useMutation({
        mutationFn: async (code: string) => (await api.post(`/internal/orders/${code}/pickup`)).data.data,
        onSuccess: (_response, code) => {
            setErrorMessage('');
            // tiket langsung lepas tanpa menunggu polling berikutnya
            queryClient.setQueryData<Board>(['cashier-board'], (old) => old && { ...old, done: old.done.filter((order) => order.code !== code) });
            queryClient.invalidateQueries({ queryKey: ['cashier-board'] });
        },
        onError: (error) => {
            setErrorMessage(friendlyError(error));
            queryClient.invalidateQueries({ queryKey: ['cashier-board'] });
        },
    });

    const submitManual = (event: FormEvent) => {
        event.preventDefault();
        const orderCode = manual.trim().toUpperCase();
        if (orderCode) navigate(`/kasir/scan?code=${encodeURIComponent(orderCode)}`);
    };

    const cooking = boardQuery.data?.cooking ?? [];
    const done = boardQuery.data?.done ?? [];

    return (
        <div className="flex flex-col gap-4">
            {canAct && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Link to="/kasir/scan" className={`${buttonPrimary} sm:w-56`}>
                        <Icon name="qr_code_scanner" />
                        {text.board.scanQr}
                    </Link>
                    <form onSubmit={submitManual} className="flex flex-1 gap-2">
                        <input
                            value={manual}
                            onChange={(event) => setManual(event.target.value)}
                            placeholder={text.board.codePlaceholder}
                            aria-label={text.board.manualCode}
                            className={inputClass}
                            autoCapitalize="characters"
                        />
                        <button type="submit" disabled={!manual.trim()} className={buttonGhost}>
                            {text.common.search}
                        </button>
                    </form>
                </div>
            )}

            <OrderingControl />

            {errorMessage && <Alert>{errorMessage}</Alert>}
            {boardQuery.isLoading && <Loading />}
            {boardQuery.isError && <ErrorBox onRetry={() => boardQuery.refetch()} />}

            {boardQuery.isSuccess && (
                <div className="grid items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                    {/* Di ponsel, pesanan siap didahulukan karena itu yang harus segera dipanggil. */}
                    <section aria-label={text.board.cookingNow} className="max-md:order-last">
                        <Rail title={text.board.cookingNow} count={cooking.length} hasHeader={!readOnly} />
                        <CookingList orders={cooking} onOpen={setOpen} />
                    </section>

                    <section aria-label={text.common.done}>
                        <Rail title={text.board.readyToCall} count={done.length} tone="ready" hasHeader={!readOnly} />
                        <ul className="relative flex flex-col gap-3">
                            <AnimatePresence mode="popLayout">
                                {done.map((order) => (
                                    <ReadyTicket
                                        key={order.code}
                                        order={order}
                                        onOpen={() => setOpen(order.code)}
                                        action={
                                            canAct && (
                                                <button
                                                    onClick={() => pickup.mutate(order.code)}
                                                    disabled={pickup.isPending && pickup.variables === order.code}
                                                    className={`${buttonPrimary} shrink-0`}
                                                >
                                                    {text.board.markPickedUp}
                                                </button>
                                            )
                                        }
                                    />
                                ))}
                            </AnimatePresence>
                        </ul>
                        {done.length === 0 && <Empty icon="notifications" text={text.board.nothingReady} />}
                    </section>
                </div>
            )}

            <AnimatePresence>{open && <OrderDetailModal key={open} code={open} onClose={() => setOpen(null)} />}</AnimatePresence>
        </div>
    );
}
