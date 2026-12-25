import { useQuery } from '@tanstack/react-query';
import { api, friendlyError } from '../lib/api';
import { dateTime, isPaid, paymentLabel, rupiah } from '../lib/format';
import { receiptLines, receiptPayment } from '../lib/receipt';
import type { TransactionDetail } from '../lib/types';
import { OrderItems } from '../components/OrderItems';
import { PrintActions } from '../components/Printing';
import { ErrorBox, Loading, Modal, StatusBadge, TableBadge, TypeBadge } from '../components/ui';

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
            isReprint: true,
        },
        columns,
    );

/** Rincian satu transaksi dari riwayat, sekaligus tempat mencetak ulang struknya. */
export default function TransactionDetailModal({ code, onClose }: { code: string; onClose: () => void }) {
    const detailQuery = useQuery({
        queryKey: ['transaction', code],
        queryFn: async () => (await api.get(`/internal/transactions/${encodeURIComponent(code)}`)).data.data as TransactionDetail,
    });
    const transaction = detailQuery.data;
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
        <Modal title={code} onClose={onClose}>
            {detailQuery.isLoading && <Loading />}
            {detailQuery.isError && !transaction && <ErrorBox text={friendlyError(detailQuery.error)} onRetry={() => detailQuery.refetch()} />}
            {transaction && facts && (
                <div className="flex flex-col gap-4">
                    <p className="call-name text-4xl wrap-anywhere">{transaction.customer_name ?? 'Pesanan darurat'}</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <TableBadge number={transaction.table_number} type={transaction.order_type} large />
                        <TypeBadge type={transaction.order_type} large />
                        <StatusBadge status={transaction.status} />
                    </div>
                    <OrderItems items={transaction.items} />
                    <div className="flex items-center justify-between font-headline font-extrabold">
                        <span>Total</span>
                        <span>{rupiah(transaction.total)}</span>
                    </div>
                    <dl className="grid grid-cols-2 gap-3 text-xs text-on-surface-variant">
                        {facts.map(([label, value]) => (
                            <div key={label} className="min-w-0">
                                <dt>{label}</dt>
                                <dd className="text-sm font-semibold text-on-surface wrap-anywhere">{value ?? '-'}</dd>
                            </div>
                        ))}
                    </dl>
                    {isPaid(transaction.status) && <PrintActions jobs={[{ label: 'Cetak ulang struk', fileName: `struk-${transaction.code}`, lines: (columns) => receiptOf(transaction, columns) }]} />}
                </div>
            )}
        </Modal>
    );
}
