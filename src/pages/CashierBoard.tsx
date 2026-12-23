import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError } from '../lib/api';
import { useStaff } from '../auth/StaffAuth';
import { useCashierBoard } from '../hooks/useStaffOrders';
import { useNow } from '../hooks/useNow';
import { elapsed, timeOnly } from '../lib/format';
import type { StaffOrderSummary } from '../lib/types';
import { Alert, btnGhost, btnPrimary, Empty, ErrorBox, Icon, inputCls, Loading, TypeBadge } from '../components/ui';
import OrderDetailModal from './OrderDetailModal';

function Card({ o, onOpen, action, big }: { o: StaffOrderSummary; onOpen: () => void; action?: React.ReactNode; big?: boolean }) {
    const now = useNow();
    const since = o.status === 'done' ? o.done_at : o.scanned_at;
    return (
        <li className="flex items-center gap-3 rounded-2xl bg-surface-container-lowest p-3 shadow-sm" data-testid="board-card">
            <button onClick={onOpen} className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left">
                <span className={`max-w-full truncate font-headline font-extrabold ${big ? 'text-xl' : 'text-base'}`}>{o.customer_name}</span>
                <span className="text-xs text-on-surface-variant">
                    {o.code}
                    {since && ` · ${timeOnly(since)} (${elapsed(since, now)})`}
                </span>
                <TypeBadge type={o.order_type} />
            </button>
            {action}
        </li>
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
        onSuccess: () => {
            setErr('');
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
                <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-3 shadow-sm sm:flex-row sm:items-center">
                    <Link to="/kasir/scan" className={`${btnPrimary} sm:w-48`}>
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
                <div className="grid gap-4 lg:grid-cols-2">
                    <section aria-label="Sedang dimasak">
                        <h2 className="mb-2 flex items-center gap-2 font-headline text-lg font-extrabold">
                            <Icon name="skillet" />
                            Sedang dimasak
                            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-800">{cooking.length}</span>
                        </h2>
                        {cooking.length === 0 ? (
                            <Empty icon="skillet" text="Belum ada pesanan." />
                        ) : (
                            <ul className="flex flex-col gap-2">
                                {cooking.map((o) => (
                                    <Card key={o.code} o={o} onOpen={() => setOpen(o.code)} />
                                ))}
                            </ul>
                        )}
                    </section>

                    <section aria-label="Selesai">
                        <h2 className="mb-2 flex items-center gap-2 font-headline text-lg font-extrabold">
                            <Icon name="notifications_active" />
                            Selesai, siap dipanggil
                            <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">{done.length}</span>
                        </h2>
                        {done.length === 0 ? (
                            <Empty icon="notifications" text="Belum ada pesanan." />
                        ) : (
                            <ul className="flex flex-col gap-2">
                                {done.map((o) => (
                                    <Card
                                        key={o.code}
                                        o={o}
                                        big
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
                            </ul>
                        )}
                    </section>
                </div>
            )}

            {open && <OrderDetailModal code={open} onClose={() => setOpen(null)} />}
        </div>
    );
}
