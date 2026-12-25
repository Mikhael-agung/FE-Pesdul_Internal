import { useState } from 'react';
import { useStaff } from '../auth/StaffAuth';
import { Alert, buttonGhost, buttonPrimary, Empty, Icon, inputClass, Modal } from '../components/ui';
import { DOWN_AFTER, useFailures } from '../lib/connection';
import { rupiah, spiceLabel, typeLabel } from '../lib/format';
import { addToQueue, menusAfter, newId, nextNumber, ownerOf, removeFromQueue, syncQueue, useQueue, useSendingId, useSnapshot, type OfflineOrder } from '../lib/offline';
import { estimateTotal, hasOptions, MAX_QTY, stockLeft, type Line } from '../lib/orderEdit';
import type { CashierMenu, OrderType } from '../lib/types';
import { MenuList, Options } from './ReplaceItems';

type View = { name: 'menus' } | { name: 'options'; menu: CashierMenu; line: Line } | null;

/** Batas server per pesanan. */
const MAX_LINES = 50;
const ORDER_TYPES: OrderType[] = ['takeaway', 'dine_in'];
const stepButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-container-lowest disabled:opacity-40';
const timeLabel = (time: number | string) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(time));

const describe = (item: OfflineOrder['items'][number]) =>
    [spiceLabel(item.spice_level), ...item.addons.map((addon) => addon.name), item.note && `“${item.note}”`].filter(Boolean).join(', ');

/** Catat penjualan tunai saat server tidak bisa dihubungi. Terkirim sendiri setelah tersambung lagi. */
export default function OfflineCashier() {
    const { staff } = useStaff();
    const owner = ownerOf(staff!);
    const snapshot = useSnapshot(owner);
    const queue = useQueue(owner);
    const sendingId = useSendingId();
    const isDown = useFailures() >= DOWN_AFTER;
    const [lines, setLines] = useState<Line[]>([]);
    const [view, setView] = useState<View>(null);
    const [orderType, setOrderType] = useState<OrderType>('takeaway');
    const [table, setTable] = useState('');
    const [slip, setSlip] = useState<OfflineOrder | null>(null);
    const [errorMessage, setErrorMessage] = useState('');
    const [today] = useState(() => new Date().toDateString());

    if (!snapshot) return <Empty icon="cloud_off" text="Data menu belum tersimpan di perangkat ini. Buka halaman kasir sekali saat server bisa dihubungi." />;

    const menus = menusAfter(snapshot.menus, queue);
    const byId = new Map(menus.map((menu) => [menu.id, menu]));
    const total = estimateTotal(lines);
    const isStockEnough = lines.every((line) => byId.has(line.menuId) && stockLeft(byId.get(line.menuId)!, lines) >= 0);
    const isOldDay = new Date(snapshot.savedAt).toDateString() !== today;

    const put = (line: Line) => {
        setErrorMessage('');
        setLines((current) => (current.some((other) => other.key === line.key) ? current.map((other) => (other.key === line.key ? line : other)) : [...current, line]));
        setView(null);
    };
    const pick = (menu: CashierMenu) => {
        const line: Line = { key: Math.max(-1, ...lines.map((other) => other.key)) + 1, menuId: menu.id, name: menu.name, price: menu.price, qty: 1, spice: null, note: '', addons: [] };
        if (hasOptions(menu)) setView({ name: 'options', menu, line });
        else put(line);
    };

    const pay = () => {
        const order: OfflineOrder = {
            offline_id: newId(),
            owner,
            number: nextNumber(),
            ordered_at: new Date().toISOString(),
            order_type: orderType,
            table_number: orderType === 'dine_in' && table ? table : null,
            total,
            items: lines.map((line) => ({
                menu_id: line.menuId,
                name: line.name,
                qty: line.qty,
                unit_price: line.price,
                spice_level: line.spice,
                note: line.note.trim() || null,
                addons: line.addons.map((addon) => ({
                    addon_id: addon.id!,
                    group_name: byId.get(line.menuId)?.addon_groups.find((group) => group.addons.some((other) => other.id === addon.id))?.name ?? 'Tambahan',
                    name: addon.name,
                    price: addon.price,
                })),
            })),
        };
        try {
            addToQueue(order);
        } catch {
            setErrorMessage('Perangkat tidak bisa menyimpan pesanan ini. Catat di kertas.');
            return;
        }
        setSlip(order);
        setLines([]);
        setTable('');
    };

    const discard = (order: OfflineOrder) => {
        if (confirm(`Hapus ${order.number} (${rupiah(order.total)})? Pesanan ini tidak akan tercatat.`)) removeFromQueue(order.offline_id);
    };

    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
            <section className="flex flex-col gap-3">
                <div>
                    <h1 className="call-name text-4xl">Mode darurat</h1>
                    <p className="text-sm text-on-surface-variant">Hanya tunai. Menu dan stok per pukul {timeLabel(snapshot.savedAt)}.</p>
                </div>
                {!isDown && <Alert tone="info">Server bisa dihubungi. Pakai alur kasir biasa, kecuali memang bermasalah.</Alert>}
                {isOldDay && <Alert>Data stok ini dari hari sebelumnya. Cek dulu stok di dapur.</Alert>}

                {lines.length === 0 && <Empty icon="restaurant_menu" text="Belum ada makanan di pesanan ini." />}
                <ul className="flex flex-col gap-2">
                    {lines.map((line) => {
                        // Daftar menu bisa diperbarui selagi pesanan disusun: menunya bisa sudah tidak ada.
                        const menu = byId.get(line.menuId);
                        const left = menu ? stockLeft(menu, lines) : 0;
                        const problem = !menu ? 'Tidak dijual lagi. Hapus dari pesanan.' : left < 0 ? 'Stok tidak cukup. Kurangi jumlahnya.' : null;
                        return (
                            <li key={line.key} data-testid="offline-line" className="flex items-center gap-2 rounded-lg bg-surface-container-low p-3">
                                <div className="min-w-0 flex-1 wrap-anywhere">
                                    <p className="text-sm font-semibold">{line.name}</p>
                                    <p className="text-xs text-on-surface-variant">{[spiceLabel(line.spice), ...line.addons.map((addon) => addon.name), line.note].filter(Boolean).join(', ')}</p>
                                    {problem && <p className="text-xs font-bold text-error">{problem}</p>}
                                </div>
                                <button onClick={() => (line.qty === 1 ? setLines((current) => current.filter((other) => other.key !== line.key)) : put({ ...line, qty: line.qty - 1 }))} aria-label={`Kurangi ${line.name}`} className={stepButton}>
                                    <Icon name={line.qty === 1 ? 'delete' : 'remove'} />
                                </button>
                                <span className="w-6 text-center font-bold">{line.qty}</span>
                                <button onClick={() => put({ ...line, qty: line.qty + 1 })} disabled={line.qty >= MAX_QTY || left <= 0} aria-label={`Tambah ${line.name}`} className={stepButton}>
                                    <Icon name="add" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <button onClick={() => setView({ name: 'menus' })} disabled={lines.length >= MAX_LINES} className={buttonGhost}>
                    <Icon name="add" />
                    Tambah makanan
                </button>

                <div className="grid grid-cols-2 gap-2">
                    {ORDER_TYPES.map((type) => (
                        <button key={type} aria-pressed={orderType === type} onClick={() => setOrderType(type)} className={`h-11 rounded-md text-sm font-bold ${orderType === type ? 'bg-primary text-on-primary' : 'bg-surface-container-low'}`}>
                            {typeLabel(type)}
                        </button>
                    ))}
                </div>
                {orderType === 'dine_in' && (
                    <label className="flex flex-col gap-1.5 text-sm font-semibold">
                        Nomor meja
                        <input value={table} onChange={(event) => setTable(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10))} className={inputClass} />
                    </label>
                )}
                <div className="flex items-center justify-between font-headline text-xl font-extrabold">
                    <span>Total</span>
                    <span data-testid="offline-total">{rupiah(total)}</span>
                </div>
                {errorMessage && <Alert>{errorMessage}</Alert>}
                <button onClick={pay} disabled={!lines.length || !isStockEnough} className={`${buttonPrimary} h-14 text-lg`}>
                    Uang diterima {rupiah(total)}
                </button>
            </section>

            <section aria-labelledby="offline-queue" className="flex flex-col gap-2">
                <h2 id="offline-queue" className="font-headline font-extrabold">
                    Belum terkirim ({queue.length}) · {rupiah(queue.reduce((sum, order) => sum + order.total, 0))}
                </h2>
                {queue.length === 0 && <p className="text-sm text-on-surface-variant">Semua pesanan darurat sudah terkirim.</p>}
                <ul className="flex flex-col gap-2">
                    {queue.map((order) => (
                        <li key={order.offline_id} data-testid="offline-order" className="flex items-center gap-3 rounded-lg bg-surface-container-low p-3">
                            <div className="min-w-0 flex-1 wrap-anywhere">
                                <p className="text-sm font-bold">
                                    {order.number} · {rupiah(order.total)}
                                </p>
                                <p className={`text-xs ${order.error ? 'font-bold text-error' : 'text-on-surface-variant'}`}>{order.error ?? `Pukul ${timeLabel(order.ordered_at)}, menunggu server`}</p>
                            </div>
                            <button onClick={() => discard(order)} disabled={order.offline_id === sendingId} aria-label={`Hapus ${order.number}`} className={`${stepButton} text-error`}>
                                <Icon name="delete" />
                            </button>
                        </li>
                    ))}
                </ul>
                {queue.length > 0 && !isDown && (
                    <button onClick={() => syncQueue(owner, true)} className={buttonGhost}>
                        Kirim sekarang
                    </button>
                )}
            </section>

            {view && (
                <Modal title="Tambah makanan" onClose={() => setView(null)}>
                    {view.name === 'menus' ? (
                        <MenuList menus={menus} lines={lines} replacing={null} onPick={pick} onBack={() => setView(null)} />
                    ) : (
                        <Options menu={view.menu} line={view.line} onUse={put} onBack={() => setView({ name: 'menus' })} />
                    )}
                </Modal>
            )}

            {slip && (
                <Modal title={`Pesanan ${slip.number}`} onClose={() => setSlip(null)} persistent>
                    <div className="flex flex-col gap-3 wrap-anywhere" data-testid="offline-slip">
                        <p className="font-bold">Tulis ini di kertas untuk dapur.</p>
                        <p className="call-name text-5xl">{slip.number}</p>
                        <p className="text-sm font-semibold">
                            {typeLabel(slip.order_type)}
                            {slip.table_number && `, Meja ${slip.table_number}`}
                        </p>
                        <ul className="flex flex-col gap-1">
                            {slip.items.map((item, index) => (
                                <li key={index}>
                                    <p className="text-lg font-bold">
                                        {item.qty}× {item.name}
                                    </p>
                                    <p className="text-sm">{describe(item)}</p>
                                </li>
                            ))}
                        </ul>
                        <p className="font-headline font-extrabold">Diterima {rupiah(slip.total)}</p>
                        <button onClick={() => setSlip(null)} className={buttonPrimary}>
                            Sudah ditulis
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}
