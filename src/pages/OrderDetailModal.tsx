import { useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { useStaffOrder } from '../hooks/useStaffOrders';
import { dateTime, rupiah } from '../lib/format';
import { OrderItems } from '../components/OrderItems';
import { OrderTable } from '../components/OrderTable';
import { ErrorBox, Loading, Modal, StatusBadge, TableBadge, TypeBadge } from '../components/ui';
import { text } from '../lib/language';

/** Detail pesanan (FR-15): nama konsumen, item, tipe, status. */
export default function OrderDetailModal({ code, onClose }: { code: string; onClose: () => void }) {
    const { staff } = useStaff();
    const queryClient = useQueryClient();
    const orderQuery = useStaffOrder(code);
    const order = orderQuery.data;

    return (
        <Modal title={code} onClose={onClose}>
            {orderQuery.isLoading && <Loading />}
            {orderQuery.isError && <ErrorBox onRetry={() => orderQuery.refetch()} />}
            {order && (
                <div className="flex flex-col gap-4">
                    <div>
                        <p className="text-xs text-on-surface-variant">{text.order.customer}</p>
                        <p className="call-name mt-1 text-4xl wrap-anywhere">{order.customer_name}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <TableBadge number={order.table_number} type={order.order_type} large />
                        <TypeBadge type={order.order_type} large />
                        <StatusBadge status={order.status} />
                    </div>
                    {staff?.role === 'kasir' && <OrderTable order={order} onChanged={(updated) => queryClient.setQueryData(['staff-order', code], updated)} />}
                    <OrderItems items={order.items} />
                    <div className="flex items-center justify-between font-headline font-extrabold">
                        <span>{text.common.total}</span>
                        <span>{rupiah(order.total)}</span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-xs text-on-surface-variant">
                        <div>
                            <dt>{text.order.scanned}</dt>
                            <dd className="font-semibold text-on-surface">{order.scanned_at ? dateTime(order.scanned_at) : '-'}</dd>
                        </div>
                        <div>
                            <dt>{text.common.done}</dt>
                            <dd className="font-semibold text-on-surface">{order.done_at ? dateTime(order.done_at) : '-'}</dd>
                        </div>
                    </dl>
                </div>
            )}
        </Modal>
    );
}
