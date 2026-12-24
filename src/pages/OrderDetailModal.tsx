import { useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { useStaffOrder } from '../hooks/useStaffOrders';
import { addonText, dateTime, rupiah, spiceLabel } from '../lib/format';
import { OrderTable } from '../components/OrderTable';
import { ErrorBox, Loading, Modal, StatusBadge, TableBadge, TypeBadge } from '../components/ui';

/** Detail pesanan (FR-15): nama konsumen, item, tipe, status. */
export default function OrderDetailModal({ code, onClose }: { code: string; onClose: () => void }) {
    const { staff } = useStaff();
    const qc = useQueryClient();
    const q = useStaffOrder(code);
    const o = q.data;

    return (
        <Modal title={code} onClose={onClose}>
            {q.isLoading && <Loading />}
            {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
            {o && (
                <div className="flex flex-col gap-4">
                    <div>
                        <p className="text-xs text-on-surface-variant">Konsumen</p>
                        <p className="call-name mt-1 text-4xl wrap-anywhere">{o.customer_name}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <TableBadge number={o.table_number} type={o.order_type} large />
                        <TypeBadge type={o.order_type} large />
                        <StatusBadge status={o.status} />
                    </div>
                    {staff?.role === 'kasir' && <OrderTable order={o} onChanged={(updated) => qc.setQueryData(['staff-order', code], updated)} />}
                    <ul className="divide-y divide-surface-container-high rounded-lg bg-surface-container-low px-4">
                        {o.items.map((it, i) => (
                            <li key={i} className="flex items-start justify-between gap-3 py-3 text-sm">
                                <div className="min-w-0">
                                    <p className="font-semibold">
                                        {it.qty}× {it.name}
                                        {spiceLabel(it.spice_level) && (
                                            <span className="ml-2 rounded bg-secondary-fixed px-1.5 py-0.5 text-[11px] font-bold text-primary">{spiceLabel(it.spice_level)}</span>
                                        )}
                                    </p>
                                    {it.addons.length > 0 && <p className="mt-0.5 text-xs text-on-surface-variant">{addonText(it.addons)}</p>}
                                    {it.note && <p className="mt-0.5 text-xs italic text-on-surface-variant">“{it.note}”</p>}
                                </div>
                                <span className="shrink-0 text-on-surface-variant">{rupiah(it.subtotal)}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="flex items-center justify-between font-headline font-extrabold">
                        <span>Total</span>
                        <span>{rupiah(o.total)}</span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-xs text-on-surface-variant">
                        <div>
                            <dt>Discan</dt>
                            <dd className="font-semibold text-on-surface">{o.scanned_at ? dateTime(o.scanned_at) : '-'}</dd>
                        </div>
                        <div>
                            <dt>Selesai</dt>
                            <dd className="font-semibold text-on-surface">{o.done_at ? dateTime(o.done_at) : '-'}</dd>
                        </div>
                    </dl>
                </div>
            )}
        </Modal>
    );
}
