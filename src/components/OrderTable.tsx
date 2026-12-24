import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { orderTableKey } from '../hooks/useIsTableSaving';
import { api, friendlyError } from '../lib/api';
import type { CallableTable, StaffOrder } from '../lib/types';
import { TableChoices } from './TableChoices';
import { Alert, buttonGhost, Icon } from './ui';

const ERRORS = { ORDER_NOT_EDITABLE: 'Meja pesanan ini sudah tidak bisa diganti.' };

/** Kasir mengisi atau membetulkan meja pesanan makan di tempat, sampai makanannya diambil. */
export function OrderTable({ order, onChanged }: { order: StaffOrder; onChanged: (order: StaffOrder) => void }) {
    const queryClient = useQueryClient();
    const [isPicking, setIsPicking] = useState(false);
    const change = useMutation({
        mutationKey: orderTableKey(order.code),
        mutationFn: async (table: CallableTable) => (await api.put(`/internal/orders/${order.code}/table`, { dining_table_id: table.id })).data.data as StaffOrder,
        onSuccess: (updated) => {
            setIsPicking(false);
            onChanged(updated);
            queryClient.invalidateQueries({ queryKey: ['cashier-board'] });
        },
        onError: () => queryClient.invalidateQueries({ queryKey: ['waitlist', 'tables'] }),
    });
    if (order.order_type !== 'dine_in' || order.status === 'picked_up' || order.status === 'expired') return null;

    return (
        <div className="flex flex-col gap-3">
            {!order.table_number && <p className="rounded-md bg-late p-3 text-sm font-semibold text-on-late">Nomor meja belum diisi. Tanyakan ke pelanggan.</p>}
            {change.isError && <Alert>{friendlyError(change.error, ERRORS)}</Alert>}
            {isPicking && <TableChoices unavailable={order.table_number ? { [order.table_number]: 'Sekarang' } : {}} isBusy={change.isPending} onPick={(table) => change.mutate(table)} />}
            <button
                onClick={() => {
                    change.reset();
                    setIsPicking(!isPicking);
                }}
                disabled={change.isPending}
                className={buttonGhost}
            >
                {!isPicking && <Icon name="table_restaurant" />}
                {isPicking ? 'Tidak jadi' : order.table_number ? 'Ganti meja' : 'Isi nomor meja'}
            </button>
        </div>
    );
}
