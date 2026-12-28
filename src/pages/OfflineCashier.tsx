import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { LanguageButton } from '../components/LanguageButton';
import { BrandMark } from '../components/BrandMark';
import { StrandedNotice } from '../components/ConnectionBanner';
import { OfflineCart } from '../components/OfflineCart';
import { OfflineMenu } from '../components/OfflineMenu';
import { OfflineQueue, OfflineSlip } from '../components/OfflineOrders';
import { PrinterDialog } from '../components/Printing';
import { Alert, buttonGhost, Empty, Icon, Modal } from '../components/ui';
import { useConnection } from '../hooks/useConnection';
import { useIsConnected } from '../lib/connection';
import { rupiah, timeOnly } from '../lib/format';
import { addToQueue, EMPTY_DRAFT, menusAfter, newId, nextNumber, readDraft, saveDraft, useSnapshot, type Draft, type OfflineOrder, type Snapshot } from '../lib/offline';
import { estimateTotal, hasOptions, putLine, type Line } from '../lib/orderEdit';
import type { CashierMenu } from '../lib/types';
import { Options } from './ReplaceItems';
import { text } from '../lib/language';

/** Batas server per pesanan. */
const MAX_LINES = 50;
type PageState = { showsQueue?: boolean; isCartOpen?: boolean } | null;

/** Menu yang sama tanpa catatan cukup ditambah jumlahnya, tidak perlu baris baru. */
const isSameItem = (line: Line, other: Line) =>
    line.menuId === other.menuId && line.spice === other.spice && !line.note && !other.note && line.addons.map((addon) => addon.id).join() === other.addons.map((addon) => addon.id).join();

function OrderScreen({ owner, cashierName, snapshot, queue, onPaid }: { owner: string; cashierName: string; snapshot: Snapshot; queue: OfflineOrder[]; onPaid: (order: OfflineOrder) => void }) {
    const navigate = useNavigate();
    // Hanya berpengaruh di layar sempit. Disimpan di riwayat browser, supaya tombol kembali HP menutup keranjang, bukan halamannya.
    const isCartOpen = (useLocation().state as PageState)?.isCartOpen === true;
    const [draft, setDraft] = useState<Draft>(() => readDraft(owner));
    const [choosing, setChoosing] = useState<{ menu: CashierMenu; line: Line } | null>(null);
    const [errorMessage, setErrorMessage] = useState('');
    const [today] = useState(() => new Date().toDateString());
    /** Pesanan berikutnya mulai dari daftar menu yang utuh: pencarian, kategori, dan gulirannya kembali ke awal. */
    const [turn, setTurn] = useState(0);
    const cartHeading = useRef<HTMLHeadingElement>(null);

    useEffect(() => saveDraft(owner, draft), [owner, draft]);
    useEffect(() => {
        if (isCartOpen) cartHeading.current?.focus();
    }, [isCartOpen]);

    const { lines, orderType, table } = draft;
    const menus = menusAfter(snapshot.menus, queue);
    const menusById = new Map(menus.map((menu) => [menu.id, menu]));
    const total = estimateTotal(lines);
    const count = lines.reduce((sum, line) => sum + line.qty, 0);
    const isFull = lines.length >= MAX_LINES;

    const change = (changes: Partial<Draft>) => {
        setErrorMessage('');
        setDraft((current) => ({ ...current, ...changes }));
    };
    const put = (line: Line) => {
        const same = lines.find((other) => isSameItem(line, other));
        change({ lines: same ? putLine(lines, { ...same, qty: same.qty + 1 }) : [...lines, line] });
        setChoosing(null);
    };
    const add = (menu: CashierMenu) => {
        const line: Line = { key: Math.max(-1, ...lines.map((other) => other.key)) + 1, menuId: menu.id, name: menu.name, price: menu.price, qty: 1, spice: null, note: '', addons: [] };
        if (hasOptions(menu)) setChoosing({ menu, line });
        else put(line);
    };
    /** Pilihan menunya bisa berbeda-beda: yang terakhir ditambahkan yang dikurangi. */
    const takeOne = (menu: CashierMenu) => {
        const last = lines.filter((line) => line.menuId === menu.id).at(-1);
        if (last) change({ lines: putLine(lines, { ...last, qty: last.qty - 1 }) });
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
            cashier_name: cashierName,
            items: lines.map((line) => ({
                menu_id: line.menuId,
                name: line.name,
                qty: line.qty,
                unit_price: line.price,
                spice_level: line.spice,
                note: line.note.trim() || null,
                addons: line.addons.map((addon) => ({
                    addon_id: addon.id!,
                    group_name: menusById.get(line.menuId)?.addon_groups.find((group) => group.addons.some((other) => other.id === addon.id))?.name ?? text.emergency.extras,
                    name: addon.name,
                    price: addon.price,
                })),
            })),
        };
        try {
            addToQueue(order);
        } catch {
            setErrorMessage(text.emergency.cantStore);
            return;
        }
        // Langsung, tanpa menunggu gambar ulang: kalau halaman ditutup sekarang, pesanan ini tidak boleh terjual dua kali.
        saveDraft(owner, EMPTY_DRAFT);
        change(EMPTY_DRAFT);
        setTurn(turn + 1);
        if (isCartOpen) navigate(-1);
        onPaid(order);
    };

    return (
        <main className="mx-auto grid min-h-0 w-full max-w-7xl flex-1 grid-rows-[minmax(0,1fr)] px-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
            {/* invisible, bukan hidden: posisi guliran daftar menunya tidak hilang. */}
            <section aria-label={text.common.menu} className={`flex min-h-0 min-w-0 flex-col max-lg:[grid-area:1/1] ${isCartOpen ? 'max-lg:invisible' : ''}`}>
                <OfflineMenu key={turn} menus={menus} lines={lines} isFull={isFull} onAdd={add} onTakeOne={takeOne}>
                    <p className="text-sm text-on-surface-variant">{text.emergency.cashOnly(timeOnly(new Date(snapshot.savedAt).toISOString()))}</p>
                    {new Date(snapshot.savedAt).toDateString() !== today && <Alert>{text.emergency.oldStock}</Alert>}
                    {isFull && <Alert>{text.emergency.maxLines(MAX_LINES)}</Alert>}
                </OfflineMenu>
                {count > 0 && (
                    <div className="pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 lg:hidden">
                        <button onClick={() => navigate('.', { state: { isCartOpen: true } satisfies PageState })} className="press flex h-14 w-full items-center justify-between gap-3 rounded-xl bg-primary-container px-4 text-left text-on-primary">
                            <span className="leading-tight">
                                <span className="block text-[13px] font-semibold">{text.common.menuCount(count)}</span>
                                <span className="digits block text-lg font-extrabold">{rupiah(total)}</span>
                            </span>
                            <span className="flex items-center gap-2 font-bold">
                                {text.emergency.viewCart}
                                <Icon name="shopping_basket" />
                            </span>
                        </button>
                    </div>
                )}
            </section>

            <section aria-labelledby="offline-cart" className={`flex min-h-0 min-w-0 flex-col overflow-y-auto max-lg:[grid-area:1/1] ${isCartOpen ? '' : 'max-lg:hidden'}`}>
                <div className="flex h-14 shrink-0 items-center justify-between gap-2">
                    <h2 id="offline-cart" ref={cartHeading} tabIndex={-1} className="font-headline text-lg font-extrabold outline-none">
                        {text.emergency.cart}
                    </h2>
                    <button onClick={() => navigate(-1)} className={`${buttonGhost} lg:hidden`}>
                        <Icon name="arrow_back" />
                        {text.emergency.backToMenu}
                    </button>
                </div>
                <OfflineCart draft={draft} menusById={menusById} errorMessage={errorMessage} onChange={change} onPay={pay} />
            </section>

            {choosing && (
                <Modal title={text.emergency.options} onClose={() => setChoosing(null)}>
                    <Options menu={choosing.menu} line={choosing.line} onUse={put} onBack={() => setChoosing(null)} isNew />
                </Modal>
            )}
        </main>
    );
}

/** Layar kasir saat server mati: catat penjualan tunai dari menu yang tersimpan. Terkirim sendiri setelah tersambung lagi. */
export default function OfflineCashier() {
    const { staff } = useStaff();
    const state = useLocation().state as PageState;
    const { isDown, owner, queue } = useConnection();
    const isConnected = useIsConnected();
    const snapshot = useSnapshot(owner);
    const [wasDown, setWasDown] = useState(isDown);
    const [slip, setSlip] = useState<OfflineOrder | null>(null);
    const [showsQueue, setShowsQueue] = useState(state?.showsQueue === true);
    const [showsPrinter, setShowsPrinter] = useState(false);
    if (isDown && !wasDown) setWasDown(true);

    return (
        <div className="flex h-dvh flex-col">
            {/* Gelap, supaya sekilas terlihat bahwa ini bukan layar kasir biasa. */}
            <header className="shrink-0 bg-inverse-surface text-white">
                <div className="mx-auto flex h-16 max-w-7xl items-center gap-1.5 px-3 sm:gap-2 sm:px-4">
                    <BrandMark company={staff!.company} className="max-sm:max-w-8" />
                    <div className="min-w-0 flex-1">
                        <h1 className="call-name truncate text-lg leading-tight sm:text-2xl">{text.emergency.title}</h1>
                        <p className="truncate text-[13px]">{text.emergency.cashierName(staff!.name)}</p>
                    </div>
                    <button onClick={() => setShowsQueue(true)} className={`digits h-11 shrink-0 rounded-md px-2 text-[13px] font-bold max-sm:w-min max-sm:leading-tight sm:px-3 sm:text-sm ${queue.length ? 'bg-late text-on-late' : 'bg-white/10'}`}>
                        {text.emergency.unsentCount(queue.length)}
                    </button>
                    <LanguageButton className="rounded-md bg-white/10" />
                    <button onClick={() => setShowsPrinter(true)} aria-label={text.print.settings} className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-md bg-white/10 px-2 text-sm font-bold lg:px-3">
                        <Icon name="print" />
                        <span className="max-lg:hidden">{text.print.settings}</span>
                    </button>
                </div>
            </header>
            <StrandedNotice owner={owner} />
            {isConnected && (
                <div role="status" className="shrink-0 bg-ready-container text-ready">
                    <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 text-sm font-bold">
                        <span className="flex items-center gap-2 leading-tight">
                            <Icon name="cloud_done" />
                            {wasDown ? text.connection.back : text.connection.reachable}
                        </span>
                        <Link to="/kasir" className="press flex h-11 shrink-0 items-center rounded-lg bg-surface-container-lowest px-4 text-on-surface">
                            {text.connection.backToCashier}
                        </Link>
                    </div>
                </div>
            )}

            {snapshot ? (
                <OrderScreen key={owner} owner={owner} cashierName={staff!.name} snapshot={snapshot} queue={queue} onPaid={setSlip} />
            ) : (
                <main className="mx-auto max-w-md px-4">
                    <Empty icon="cloud_off" text={text.emergency.noMenuData} />
                </main>
            )}

            {showsQueue && <OfflineQueue owner={owner} queue={queue} canSend={isConnected} onClose={() => setShowsQueue(false)} />}
            {showsPrinter && <PrinterDialog onClose={() => setShowsPrinter(false)} />}
            {slip && <OfflineSlip order={slip} onClose={() => setSlip(null)} />}
        </div>
    );
}
