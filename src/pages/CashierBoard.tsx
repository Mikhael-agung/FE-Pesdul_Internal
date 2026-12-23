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
import { Alert, btnGhost, btnPrimary, Empty, ErrorBox, Icon, inputCls, Loading, TableBadge, TypeBadge } from '../components/ui';
import { OrderCode, Rail } from '../components/Rail';
import OrderDetailModal from './OrderDetailModal';

const WAIT_CLS: Record<WaitTone, string> = {
    fresh: 'bg-surface-container-low text-on-surface',
    slow: 'bg-late text-on-late',
    late: 'bg-error text-white',
};

function CookingTicket({ o, isNew, onOpen }: { o: StaffOrderSummary; isNew: boolean; onOpen: () => void }) {
    const now = useNow();
    return (
        <motion.li
            layout="position"
            layoutId={o.code}
            initial={isNew ? DROP_IN : false}
            animate={{ y: 0, opacity: 1 }}
            transition={TICKET_MOVE}
            className="ticket"
            data-testid="board-card"
        >
            <button onClick={onOpen} className="press flex w-full items-start justify-between gap-3 p-4 text-left">
                <span className="flex min-w-0 flex-col items-start gap-2">
                    <span className="call-name line-clamp-2 pb-0.5 text-2xl wrap-anywhere">{o.customer_name}</span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <OrderCode code={o.code} />
                        <TableBadge number={o.table_number} type={o.order_type} />
                        <TypeBadge type={o.order_type} />
                    </span>
                </span>
                {o.scanned_at && (
                    <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className={`digits rounded px-2 py-1 text-base font-bold transition-colors ${WAIT_CLS[waitTone(o.scanned_at, now)]}`}>{elapsed(o.scanned_at, now)}</span>
                        <span className="digits text-xs text-on-surface-variant">Masuk {timeOnly(o.scanned_at)}</span>
                    </span>
                )}
            </button>
        </motion.li>
    );
}

function CookingList({ orders, onOpen }: { orders: StaffOrderSummary[]; onOpen: (code: string) => void }) {
    // Tiket yang sudah ada saat papan dibuka langsung terpasang; hanya yang datang belakangan yang turun dari rel.
    const [initialCodes] = useState(() => new Set(orders.map((o) => o.code)));
    if (orders.length === 0) return <Empty icon="skillet" text="Dapur kosong. Scan QR untuk mengirim pesanan." />;
    return (
        <ul className="flex flex-col gap-3">
            {orders.map((o) => (
                <CookingTicket key={o.code} o={o} isNew={!initialCodes.has(o.code)} onOpen={() => onOpen(o.code)} />
            ))}
        </ul>
    );
}

function ReadyTicket({ o, onOpen, action, ref }: { o: StaffOrderSummary; onOpen: () => void; action?: ReactNode; ref?: Ref<HTMLLIElement> }) {
    const now = useNow();
    return (
        <motion.li
            ref={ref}
            layout="position"
            layoutId={o.code}
            initial={false}
            animate={{ y: 0, opacity: 1 }}
            exit={TEAR_OFF}
            transition={TICKET_MOVE}
            className="ticket flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-end"
            data-testid="board-card"
        >
            <button onClick={onOpen} className="press flex min-w-0 flex-1 flex-col items-start gap-3 text-left">
                <span className="call-name line-clamp-2 pb-1 text-[clamp(2.5rem,5vw,3.75rem)] wrap-anywhere">{o.customer_name}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <OrderCode code={o.code} />
                    <TableBadge number={o.table_number} type={o.order_type} />
                    <TypeBadge type={o.order_type} />
                    {o.done_at && (
                        <span className="digits text-sm text-on-surface-variant">
                            Siap {timeOnly(o.done_at)}, {elapsed(o.done_at, now)}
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
    const nav = useNavigate();
    const qc = useQueryClient();
    const q = useCashierBoard();
    const [open, setOpen] = useState<string | null>(null);
    const [manual, setManual] = useState('');
    const [err, setErr] = useState('');

    const pickup = useMutation({
        mutationFn: async (code: string) => (await api.post(`/internal/orders/${code}/pickup`)).data.data,
        onSuccess: (_d, code) => {
            setErr('');
            // tiket langsung lepas tanpa menunggu polling berikutnya
            qc.setQueryData<Board>(['cashier-board'], (old) => old && { ...old, done: old.done.filter((o) => o.code !== code) });
            qc.invalidateQueries({ queryKey: ['cashier-board'] });
        },
        onError: (e) => {
            setErr(friendlyError(e));
            qc.invalidateQueries({ queryKey: ['cashier-board'] });
        },
    });

    const submitManual = (e: FormEvent) => {
        e.preventDefault();
        const c = manual.trim().toUpperCase();
        if (c) nav(`/kasir/scan?code=${encodeURIComponent(c)}`);
    };

    const cooking = q.data?.cooking ?? [];
    const done = q.data?.done ?? [];

    return (
        <div className="flex flex-col gap-4">
            {canAct && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Link to="/kasir/scan" className={`${btnPrimary} sm:w-56`}>
                        <Icon name="qr_code_scanner" />
                        Scan QR
                    </Link>
                    <form onSubmit={submitManual} className="flex flex-1 gap-2">
                        <input
                            value={manual}
                            onChange={(e) => setManual(e.target.value)}
                            placeholder="Kode manual, mis. PSD-251025-0007"
                            aria-label="Kode pesanan manual"
                            className={inputCls}
                            autoCapitalize="characters"
                        />
                        <button type="submit" disabled={!manual.trim()} className={btnGhost}>
                            Cari
                        </button>
                    </form>
                </div>
            )}

            {err && <Alert>{err}</Alert>}
            {q.isLoading && <Loading />}
            {q.isError && <ErrorBox onRetry={() => q.refetch()} />}

            {q.isSuccess && (
                <div className="grid items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                    {/* Di ponsel, pesanan siap didahulukan karena itu yang harus segera dipanggil. */}
                    <section aria-label="Sedang dimasak" className="max-md:order-last">
                        <Rail title="Sedang dimasak" count={cooking.length} hasHeader={!readOnly} />
                        <CookingList orders={cooking} onOpen={setOpen} />
                    </section>

                    <section aria-label="Selesai">
                        <Rail title="Siap dipanggil" count={done.length} tone="ready" hasHeader={!readOnly} />
                        <ul className="relative flex flex-col gap-3">
                            <AnimatePresence mode="popLayout">
                                {done.map((o) => (
                                    <ReadyTicket
                                        key={o.code}
                                        o={o}
                                        onOpen={() => setOpen(o.code)}
                                        action={
                                            canAct && (
                                                <button
                                                    onClick={() => pickup.mutate(o.code)}
                                                    disabled={pickup.isPending && pickup.variables === o.code}
                                                    className={`${btnPrimary} shrink-0`}
                                                >
                                                    Tandai Diambil
                                                </button>
                                            )
                                        }
                                    />
                                ))}
                            </AnimatePresence>
                        </ul>
                        {done.length === 0 && <Empty icon="notifications" text="Belum ada yang siap. Tiket pindah ke sini setelah dapur selesai." />}
                    </section>
                </div>
            )}

            <AnimatePresence>{open && <OrderDetailModal key={open} code={open} onClose={() => setOpen(null)} />}</AnimatePresence>
        </div>
    );
}
