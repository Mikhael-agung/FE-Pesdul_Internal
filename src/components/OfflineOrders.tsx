import { useState } from 'react';
import { useStaff } from '../auth/StaffAuth';
import { rupiah, spiceLabel, timeOnly, typeLabel } from '../lib/format';
import { removeFromQueue, syncQueue, useSendingId, type OfflineOrder } from '../lib/offline';
import { usePrinter } from '../lib/printer';
import { kitchenLines, receiptLines, receiptPayment } from '../lib/receipt';
import { PrintActions } from './Printing';
import { buttonGhost, buttonPrimary, Icon, Modal } from './ui';

const describe = (item: OfflineOrder['items'][number]) =>
    [spiceLabel(item.spice_level), ...item.addons.map((addon) => addon.name), item.note && `“${item.note}”`].filter(Boolean).join(', ');

/** Catatan untuk dapur, dicetak atau disalin ke kertas. `isReprint` saat dibuka lagi dari antrean. */
export function OfflineSlip({ order, isReprint = false, onClose }: { order: OfflineOrder; isReprint?: boolean; onClose: () => void }) {
    const { staff } = useStaff();
    const { isReady } = usePrinter();
    const [isKitchenTold, setIsKitchenTold] = useState(false);
    const receipt = {
        companyName: staff!.company.name,
        branch: staff!.branch!,
        code: order.number,
        paidAt: order.ordered_at,
        cashierName: order.cashier_name ?? staff!.name,
        orderType: order.order_type,
        tableNumber: order.table_number,
        items: order.items,
        total: order.total,
        payment: receiptPayment('cashier', 'cash'),
        isReprint,
    };

    return (
        <Modal title={`Pesanan ${order.number}`} onClose={onClose} persistent={!isReprint}>
            <div className="flex flex-col gap-3 wrap-anywhere" data-testid="offline-slip">
                <p className="font-bold">{isReady ? 'Cetak untuk dapur. Kalau printer bermasalah, tulis ini di kertas.' : 'Tulis ini di kertas untuk dapur.'}</p>
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                    <p className="call-name text-5xl">{order.number}</p>
                    <p className="font-bold">
                        {typeLabel(order.order_type)}
                        {order.table_number && `, Meja ${order.table_number}`}
                    </p>
                </div>
                <ul className="flex flex-col gap-1">
                    {order.items.map((item, index) => (
                        <li key={index}>
                            <p className="text-lg font-bold">
                                {item.qty}× {item.name}
                            </p>
                            <p className="text-sm">{describe(item)}</p>
                        </li>
                    ))}
                </ul>
                <p className="font-headline font-extrabold">Diterima {rupiah(order.total)}</p>
                <PrintActions
                    jobs={[
                        { label: 'Cetak untuk dapur', fileName: `dapur-${order.number}`, lines: (columns) => kitchenLines(receipt, columns), onPrinted: () => setIsKitchenTold(true) },
                        { label: 'Cetak struk', fileName: `struk-${order.number}`, lines: (columns) => receiptLines(receipt, columns) },
                    ]}
                />
                {!isReprint && (
                    <button onClick={onClose} className={`${buttonPrimary} h-14`}>
                        {isKitchenTold ? 'Selesai' : 'Sudah ditulis'}
                    </button>
                )}
            </div>
        </Modal>
    );
}

/** Penjualan yang belum sampai ke server. */
export function OfflineQueue({ owner, queue, canSend, onClose }: { owner: string; queue: OfflineOrder[]; canSend: boolean; onClose: () => void }) {
    const sendingId = useSendingId();
    const [reprinting, setReprinting] = useState<OfflineOrder | null>(null);
    const rejected = queue.filter((order) => order.error).length;

    const discard = (order: OfflineOrder) => {
        if (confirm(`Hapus ${order.number} (${rupiah(order.total)})? Pesanan ini tidak akan tercatat.`)) removeFromQueue(order.offline_id);
    };

    return (
        <Modal title="Belum terkirim" onClose={onClose}>
            <div className="flex flex-col gap-3">
                <p className="text-sm text-on-surface-variant">
                    {queue.length ? `${queue.length} pesanan, ${rupiah(queue.reduce((sum, order) => sum + order.total, 0))}.` : 'Semua pesanan darurat sudah terkirim.'}
                    {rejected > 0 && ` ${rejected} ditolak server, alasannya tertulis di bawah. Setelah dibereskan, tekan Kirim sekarang.`}
                    {queue.length > rejected && ` ${rejected ? 'Sisanya terkirim' : 'Terkirim'} sendiri saat server tersambung lagi.`}
                </p>
                <ul className="flex flex-col gap-2">
                    {queue.map((order) => (
                        <li key={order.offline_id} data-testid="offline-order" className="flex items-center gap-2 rounded-lg bg-surface-container-low p-3">
                            <div className="min-w-0 flex-1 wrap-anywhere">
                                <p className="digits font-bold">
                                    {order.number} · {rupiah(order.total)}
                                </p>
                                <p className={`text-sm ${order.error ? 'font-bold text-error' : 'text-on-surface-variant'}`}>{order.error ?? `Pukul ${timeOnly(order.ordered_at)}, menunggu server`}</p>
                            </div>
                            <button onClick={() => setReprinting(order)} aria-label={`Cetak ${order.number}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-container-lowest">
                                <Icon name="print" />
                            </button>
                            <button onClick={() => discard(order)} disabled={order.offline_id === sendingId} aria-label={`Hapus ${order.number}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-container-lowest text-error disabled:cursor-not-allowed disabled:opacity-40">
                                <Icon name="delete" />
                            </button>
                        </li>
                    ))}
                </ul>
                {queue.length > 0 && canSend && (
                    <button onClick={() => syncQueue(owner, true)} className={buttonGhost}>
                        Kirim sekarang
                    </button>
                )}
            </div>
            {reprinting && <OfflineSlip order={reprinting} isReprint onClose={() => setReprinting(null)} />}
        </Modal>
    );
}
