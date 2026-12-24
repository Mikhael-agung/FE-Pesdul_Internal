import { useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { useStaffOrder } from '../hooks/useStaffOrders';
import { addonText, dateTime, rupiah, spiceLabel } from '../lib/format';
import { OrderTable } from '../components/OrderTable';
import { ErrorBox, Loading, Modal, StatusBadge, TableBadge, TypeBadge } from '../components/ui';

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
                        <p className="text-xs text-on-surface-variant">Konsumen</p>
                        <p className="call-name mt-1 text-4xl wrap-anywhere">{order.customer_name}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <TableBadge number={order.table_number} type={order.order_type} large />
                        <TypeBadge type={order.order_type} large />
                        <StatusBadge status={order.status} />
                    </div>
                    {staff?.role === 'kasir' && <OrderTable order={order} onChanged={(updated) => queryClient.setQueryData(['staff-order', code], updated)} />}
                    <ul className="divide-y divide-surface-container-high rounded-lg bg-surface-container-low px-4">
                        {order.items.map((item, itemIndex) => (
                            <li key={itemIndex} className="flex items-start justify-between gap-3 py-3 text-sm">
                                <div className="min-w-0 wrap-anywhere">
                                    <p className="font-semibold">
                                        {item.qty}× {item.name}
                                        {spiceLabel(item.spice_level) && (
                                            <span className="ml-2 rounded bg-secondary-fixed px-1.5 py-0.5 text-[11px] font-bold text-primary">{spiceLabel(item.spice_level)}</span>
                                        )}
                                    </p>
                                    {item.addons.length > 0 && <p className="mt-0.5 text-xs text-on-surface-variant">{addonText(item.addons)}</p>}
                                    {item.note && <p className="mt-0.5 text-xs italic text-on-surface-variant">“{item.note}”</p>}
                                </div>
                                <span className="shrink-0 text-on-surface-variant">{rupiah(item.subtotal)}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="flex items-center justify-between font-headline font-extrabold">
                        <span>Total</span>
                        <span>{rupiah(order.total)}</span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-xs text-on-surface-variant">
                        <div>
                            <dt>Discan</dt>
                            <dd className="font-semibold text-on-surface">{order.scanned_at ? dateTime(order.scanned_at) : '-'}</dd>
                        </div>
                        <div>
                            <dt>Selesai</dt>
                            <dd className="font-semibold text-on-surface">{order.done_at ? dateTime(order.done_at) : '-'}</dd>
                        </div>
                    </dl>
                </div>
            )}
        </Modal>
    );
}
