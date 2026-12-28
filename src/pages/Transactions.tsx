import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useStaff } from '../auth/StaffAuth';
import { useIsAllBranches } from '../hooks/useBranches';
import { api, detailedError } from '../lib/api';
import { dateTime, paymentGroupLabels, paymentLabel, rupiah, timeOnly, typeLabel } from '../lib/format';
import { canLoad as isLoadable, isComplete, isTooLong, MAX_DAYS, rangeLabel, readDate, today } from '../lib/report';
import type { PageMeta, Transaction } from '../lib/types';
import { Pager } from '../components/Pager';
import { OrderCode } from '../components/Rail';
import { Alert, buttonGhost, Empty, ErrorBox, Icon, inputClass, Loading, StatusBadge } from '../components/ui';
import TransactionDetailModal from './TransactionDetailModal';
import { text } from '../lib/language';

const statusOptions = () => ({ '': text.common.all, paid: text.order.alreadyPaid, refunded: text.status.refunded, pending: text.status.pending_payment, cancelled: text.status.cancelled, expired: text.status.expired });
const paymentOptions = () => ({ '': text.common.all, ...paymentGroupLabels() });
const SEARCH_MS = 400;

type TransactionsResponse = { data: Transaction[]; summary: { total_sales: number; total_orders: number } | null; meta: PageMeta };

function Choice({ label, options, value, onChange }: { label: string; options: Record<string, string>; value: string; onChange: (value: string) => void }) {
    return (
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
            {label}
            <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
                {Object.entries(options).map(([id, text]) => (
                    <option key={id} value={id}>
                        {text}
                    </option>
                ))}
            </select>
        </label>
    );
}

/** Kartu di HP, satu baris rapat kalau wadahnya lebar. */
function TransactionRow({ transaction, isOneDay, showsBranch, onOpen }: { transaction: Transaction; isOneDay: boolean; showsBranch: boolean; onOpen: () => void }) {
    const { code, transacted_at, customer_name, branch, order_type, table_number, status, payment_method, cashier_payment, cashier_name, total, refunded_total } = transaction;
    return (
        <li>
            <button
                onClick={onOpen}
                data-testid="transaction"
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 p-4 text-left hover:bg-surface-container-low @3xl:grid-cols-[6.5rem_minmax(0,3fr)_minmax(0,4fr)_8rem_8.5rem] @3xl:py-3"
            >
                <span className="digits text-sm font-semibold">{isOneDay ? timeOnly(transacted_at) : dateTime(transacted_at)}</span>
                <span className="digits text-right font-bold @3xl:order-last">
                    {rupiah(total)}
                    {/* Yang direfund semua sudah terlihat dari statusnya. */}
                    {refunded_total > 0 && status !== 'refunded' && <span className="block text-sm font-semibold text-error">{text.refund.refundedAmount(rupiah(refunded_total))}</span>}
                </span>
                <span className="min-w-0 @max-3xl:order-1">
                    <span className="block font-bold wrap-anywhere">{customer_name ?? text.order.emergency}</span>
                    <OrderCode code={code} />
                </span>
                <span className="min-w-0 text-sm wrap-anywhere @max-3xl:order-3 @max-3xl:col-span-2">
                    <span className="block">
                        {typeLabel(order_type)}
                        {table_number && `, ${order_type === 'dine_in' ? text.common.table : text.common.point} ${table_number}`}
                        {showsBranch && `, ${branch.name}`}
                    </span>
                    <span className="block text-on-surface-variant">
                        <span className="font-semibold text-on-surface">{paymentLabel(payment_method, cashier_payment, status)}</span>
                        {cashier_name && text.order.receivedBy(cashier_name)}
                    </span>
                </span>
                <span className="@max-3xl:order-2 @max-3xl:text-right">
                    <StatusBadge status={status} />
                </span>
            </button>
        </li>
    );
}

/** Riwayat transaksi. Kasir hanya mendapat hari ini dari server, jadi tidak ada pilihan tanggalnya. */
export default function Transactions() {
    const { staff, branch } = useStaff();
    const isCashier = staff?.role === 'kasir';
    const showsBranch = useIsAllBranches();
    const [params] = useSearchParams();
    const [filters, setFilters] = useState(() => {
        // Tautan dari Laporan membawa tanggalnya.
        const linked = { from: readDate(params.get('from')), to: readDate(params.get('to')) };
        return { ...(isLoadable(linked) ? linked : { from: today(), to: today() }), status: 'paid', payment: '', search: '', page: 1 };
    });
    const [typed, setTyped] = useState('');
    const [open, setOpen] = useState<string | null>(null);

    const change = (next: Partial<typeof filters>) => setFilters((current) => ({ ...current, page: 1, ...next }));
    const search = typed.trim();
    useEffect(() => {
        const timer = setTimeout(() => setFilters((current) => (current.search === search ? current : { ...current, search, page: 1 })), SEARCH_MS);
        return () => clearTimeout(timer);
    }, [search]);

    const range = { from: filters.from, to: filters.to };
    const canLoad = isCashier || isLoadable(range);

    const transactionsQuery = useQuery({
        queryKey: ['transactions', branch, filters],
        enabled: canLoad,
        placeholderData: keepPreviousData,
        queryFn: async () => {
            const { from, to, status, payment, page } = filters;
            const params = { ...(!isCashier && { from, to }), status: status || undefined, payment: payment || undefined, search: filters.search || undefined, page, per_page: 20 };
            return (await api.get('/internal/transactions', { params })).data as TransactionsResponse;
        },
    });
    const { data: rows = [], summary, meta } = transactionsQuery.data ?? {};
    const isOneDay = isCashier || filters.from === filters.to;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="call-name text-4xl">{text.nav.transactions}</h1>
                    {canLoad && <p className="mt-1.5 text-[15px] text-on-surface-variant">{isCashier ? text.order.todayIs(rangeLabel({ from: today(), to: today() })) : rangeLabel(range)}</p>}
                </div>
                <button onClick={() => transactionsQuery.refetch()} disabled={!canLoad} className={buttonGhost}>
                    <Icon name="refresh" />
                    {text.order.refreshList}
                </button>
            </div>

            <div className="grid grid-cols-2 gap-3 md:flex md:flex-wrap md:items-end">
                <label className="col-span-2 flex flex-col gap-1.5 text-sm font-semibold md:min-w-52 md:flex-1">
                    {text.order.search}
                    <input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={50} className={inputClass} />
                </label>
                {!isCashier && (
                    <>
                        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                            {text.common.from}
                            <input type="date" value={filters.from} max={filters.to || today()} onChange={(event) => change({ from: event.target.value })} className={inputClass} />
                        </label>
                        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                            {text.common.to}
                            <input type="date" value={filters.to} min={filters.from || undefined} max={today()} onChange={(event) => change({ to: event.target.value })} className={inputClass} />
                        </label>
                    </>
                )}
                <Choice label={text.common.status} options={statusOptions()} value={filters.status} onChange={(status) => change({ status })} />
                <Choice label={text.payment.method} options={paymentOptions()} value={filters.payment} onChange={(payment) => change({ payment })} />
            </div>

            {!isCashier && !isComplete(range) && <Alert>{text.reports.invalidDates}</Alert>}
            {!isCashier && isTooLong(range) && <Alert>{text.reports.tooLong(MAX_DAYS)}</Alert>}
            {canLoad && transactionsQuery.isPending && <Loading />}
            {canLoad && transactionsQuery.isError && <ErrorBox text={detailedError(transactionsQuery.error)} onRetry={() => transactionsQuery.refetch()} />}

            {canLoad && transactionsQuery.isSuccess && (
                <div className={`flex flex-col gap-4 transition-opacity ${transactionsQuery.isPlaceholderData ? 'opacity-60' : ''}`}>
                    {summary && (
                        <dl data-testid="transaction-summary" className="flex flex-wrap gap-x-10 gap-y-3 rounded-2xl bg-surface-container-lowest p-4">
                            <div>
                                <dt className="text-sm text-on-surface-variant">{text.nav.sales}</dt>
                                <dd className="call-name digits mt-1 text-3xl">{rupiah(summary.total_sales)}</dd>
                            </div>
                            <div>
                                <dt className="text-sm text-on-surface-variant">{text.order.paidOrders}</dt>
                                <dd className="call-name digits mt-1 text-3xl">{summary.total_orders.toLocaleString('id-ID')}</dd>
                            </div>
                        </dl>
                    )}
                    {rows.length === 0 && <Empty icon="receipt_long" text={text.order.noMatch} />}
                    {rows.length > 0 && (
                        <ul className="@container divide-y divide-surface-container-high overflow-hidden rounded-2xl bg-surface-container-lowest">
                            {rows.map((transaction) => (
                                <TransactionRow key={transaction.code} transaction={transaction} isOneDay={isOneDay} showsBranch={showsBranch} onOpen={() => setOpen(transaction.code)} />
                            ))}
                        </ul>
                    )}
                    <Pager meta={meta} page={filters.page} onChange={(page) => change({ page })} />
                </div>
            )}

            <AnimatePresence>{open && <TransactionDetailModal key={open} code={open} onClose={() => setOpen(null)} />}</AnimatePresence>
        </div>
    );
}
