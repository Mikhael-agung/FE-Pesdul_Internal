import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFocusOnMount } from '../hooks/useFocusOnMount';
import { api, friendlyError } from '../lib/api';
import { dateTime, isPaid, paymentLabel, REFUND_METHOD_LABEL, rupiah } from '../lib/format';
import { newId } from '../lib/offline';
import { receiptLines, receiptPayment } from '../lib/receipt';
import type { Refund, TransactionDetail } from '../lib/types';
import { OrderItems } from '../components/OrderItems';
import { PrintActions } from '../components/Printing';
import { buttonGhost, ErrorBox, Icon, Loading, Modal, StatusBadge, TableBadge, TypeBadge } from '../components/ui';
import { RefundForm } from './RefundForm';

const receiptOf = (transaction: TransactionDetail, columns: number) =>
    receiptLines(
        {
            companyName: transaction.company_name,
            branch: transaction.branch,
            code: transaction.code,
            paidAt: transaction.paid_at,
            cashierName: transaction.cashier_name,
            orderType: transaction.order_type,
            tableNumber: transaction.table_number,
            items: transaction.items,
            total: transaction.total,
            payment: receiptPayment(transaction.payment_method, transaction.cashier_payment),
            refundedTotal: transaction.refunded_total,
            isReprint: true,
        },
        columns,
    );

function RefundRecorded() {
    const ref = useFocusOnMount<HTMLParagraphElement>();
    return (
        <p ref={ref} role="status" tabIndex={-1} className="rounded-md bg-ready-container p-3 text-sm font-semibold text-ready focus:outline-none">
            Refund tercatat. Pastikan uangnya sudah diterima pelanggan.
        </p>
    );
}

function RefundHistory({ refunds }: { refunds: Refund[] }) {
    return (
        <section aria-label="Riwayat refund" className="flex flex-col gap-2">
            <h3 className="font-bold">Riwayat refund</h3>
            <ul className="divide-y divide-surface-container-high rounded-lg bg-surface-container-low px-4">
                {refunds.map((refund) => (
                    <li key={refund.request_id} className="py-3 text-sm wrap-anywhere">
                        <p className="digits flex justify-between gap-3 font-semibold">
                            <span>
                                {REFUND_METHOD_LABEL[refund.method]}, {dateTime(refund.refunded_at)}
                            </span>
                            <span className="shrink-0">{rupiah(refund.amount)}</span>
                        </p>
                        <p className="mt-1">{refund.items.map((item) => `${item.qty}× ${item.name}`).join(', ')}</p>
                        <p className="mt-1 text-on-surface-variant">Alasan: {refund.reason}</p>
                        <p className="text-on-surface-variant">
                            Oleh {refund.staff_name}
                            {refund.approver_name !== refund.staff_name && `, disetujui ${refund.approver_name}`}
                            {refund.is_restocked && '. Stoknya dikembalikan'}
                        </p>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Rincian satu transaksi dari riwayat, sekaligus tempat mencetak ulang struknya dan mencatat refund. */
export default function TransactionDetailModal({ code, onClose }: { code: string; onClose: () => void }) {
    const detailQuery = useQuery({
        queryKey: ['transaction', code],
        queryFn: async () => (await api.get(`/internal/transactions/${encodeURIComponent(code)}`)).data.data as TransactionDetail,
    });
    const transaction = detailQuery.data;
    const [requestId, setRequestId] = useState<string | null>(null);
    const [wantsRefund, setWantsRefund] = useState(false);
    // Dibaca dari rinciannya, jadi refund yang jawabannya hilang di jalan tetap dikenali.
    const isRecorded = !!transaction?.refunds.some((refund) => refund.request_id === requestId);
    const canRefund = !!transaction && isPaid(transaction.status) && transaction.status !== 'refunded';
    const isRefunding = wantsRefund && canRefund && !isRecorded;
    const startRefund = () => {
        if (!requestId || isRecorded) setRequestId(newId());
        setWantsRefund(true);
    };
    const facts = transaction && [
        ['Cara bayar', paymentLabel(transaction.payment_method, transaction.cashier_payment, transaction.status)],
        ['Kasir', transaction.cashier_name],
        ['Cabang', transaction.branch.name],
        ['Dipesan', dateTime(transaction.created_at)],
        ['Dibayar', transaction.paid_at && dateTime(transaction.paid_at)],
        ['Discan', transaction.scanned_at && dateTime(transaction.scanned_at)],
        ['Selesai', transaction.done_at && dateTime(transaction.done_at)],
        ['Diambil', transaction.picked_up_at && dateTime(transaction.picked_up_at)],
    ];

    return (
        <Modal title={isRefunding ? `Refund ${code}` : code} onClose={onClose} persistent={isRefunding}>
            {detailQuery.isLoading && <Loading />}
            {detailQuery.isError && !transaction && <ErrorBox text={friendlyError(detailQuery.error)} onRetry={() => detailQuery.refetch()} />}
            {isRefunding && requestId && <RefundForm key={requestId} transaction={transaction} requestId={requestId} onBack={() => setWantsRefund(false)} />}
            {transaction && facts && !isRefunding && (
                <div className="flex flex-col gap-4">
                    {isRecorded && <RefundRecorded />}
                    <p className="call-name text-4xl wrap-anywhere">{transaction.customer_name ?? 'Pesanan darurat'}</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <TableBadge number={transaction.table_number} type={transaction.order_type} large />
                        <TypeBadge type={transaction.order_type} large />
                        <StatusBadge status={transaction.status} />
                    </div>
                    <OrderItems items={transaction.items} />
                    <div className="digits flex flex-col gap-1">
                        <p className="flex items-center justify-between font-headline font-extrabold">
                            <span>Total</span>
                            <span>{rupiah(transaction.total)}</span>
                        </p>
                        {transaction.refunded_total > 0 && (
                            <>
                                <p className="flex items-center justify-between font-semibold text-error">
                                    <span>Direfund</span>
                                    <span>{rupiah(-transaction.refunded_total)}</span>
                                </p>
                                <p className="flex items-center justify-between font-headline font-extrabold">
                                    <span>Setelah refund</span>
                                    <span>{rupiah(transaction.total - transaction.refunded_total)}</span>
                                </p>
                            </>
                        )}
                    </div>
                    <dl className="grid grid-cols-2 gap-3 text-xs text-on-surface-variant">
                        {facts.map(([label, value]) => (
                            <div key={label} className="min-w-0">
                                <dt>{label}</dt>
                                <dd className="text-sm font-semibold text-on-surface wrap-anywhere">{value ?? '-'}</dd>
                            </div>
                        ))}
                    </dl>
                    {transaction.refunds.length > 0 && <RefundHistory refunds={transaction.refunds} />}
                    {isPaid(transaction.status) && <PrintActions jobs={[{ label: 'Cetak ulang struk', fileName: `struk-${transaction.code}`, lines: (columns) => receiptOf(transaction, columns) }]} />}
                    {canRefund && (
                        <button onClick={startRefund} className={buttonGhost}>
                            <Icon name="undo" />
                            Refund
                        </button>
                    )}
                </div>
            )}
        </Modal>
    );
}
