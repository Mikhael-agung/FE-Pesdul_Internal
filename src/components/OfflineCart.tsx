import { rupiah, spiceLabel, typeLabel } from '../lib/format';
import { menuPhoto, showDefaultPhoto } from '../lib/menuPhotos';
import type { Draft } from '../lib/offline';
import { estimateTotal, MAX_QTY, putLine, stockLeft, type Line } from '../lib/orderEdit';
import type { CashierMenu, OrderType } from '../lib/types';
import { Alert, buttonPrimary, Empty, Icon, inputClass } from './ui';

const ORDER_TYPES: OrderType[] = ['takeaway', 'dine_in'];
const stepButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40';

function CartLine({ line, menu, lines, onChange }: { line: Line; menu: CashierMenu | undefined; lines: Line[]; onChange: (line: Line) => void }) {
    // Daftar menu bisa diperbarui selagi pesanan disusun: menunya bisa sudah tidak ada.
    const left = menu ? stockLeft(menu, lines) : 0;
    const problem = !menu ? 'Tidak dijual lagi. Hapus dari pesanan.' : left < 0 ? 'Stok tidak cukup. Kurangi jumlahnya.' : null;
    const options = [spiceLabel(line.spice), ...line.addons.map((addon) => addon.name)].filter(Boolean).join(', ');

    return (
        <li data-testid="offline-line" className="flex flex-col gap-2 rounded-xl bg-surface-container-lowest p-2.5">
            <div className="flex items-center gap-2.5">
                <img src={menuPhoto(menu?.image_url)} onError={showDefaultPhoto} alt="" width={48} height={48} className="h-12 w-12 shrink-0 self-start rounded-lg bg-surface-container-low object-cover" />
                <div className="min-w-0 flex-1 wrap-anywhere">
                    <p className="text-[15px] font-bold leading-tight">{line.name}</p>
                    {options && <p className="text-[13px] leading-snug text-on-surface-variant">{options}</p>}
                    <p className="digits text-sm font-semibold">{rupiah(estimateTotal([line]))}</p>
                </div>
                <div className="flex shrink-0 items-center">
                    <button onClick={() => onChange({ ...line, qty: line.qty - 1 })} aria-label={`Kurangi ${line.name}`} className={stepButton}>
                        <Icon name={line.qty === 1 ? 'delete' : 'remove'} />
                    </button>
                    <span className="digits w-8 text-center font-bold">{line.qty}</span>
                    <button onClick={() => onChange({ ...line, qty: line.qty + 1 })} disabled={line.qty >= MAX_QTY || left <= 0} aria-label={`Tambah ${line.name}`} className={stepButton}>
                        <Icon name="add" />
                    </button>
                </div>
            </div>
            {problem && <p className="text-sm font-bold text-error">{problem}</p>}
            <label className="flex items-center gap-2.5 text-sm font-semibold">
                <span>
                    Catatan <span className="sr-only">{line.name}</span>
                </span>
                <input value={line.note} onChange={(event) => onChange({ ...line, note: event.target.value })} maxLength={200} className={inputClass} />
            </label>
        </li>
    );
}

type Props = {
    draft: Draft;
    menusById: Map<number, CashierMenu>;
    errorMessage: string;
    onChange: (changes: Partial<Draft>) => void;
    onPay: () => void;
};

/** Isi pesanannya bergulir. Jenis pesanan, total, dan tombol bayar selalu terlihat. */
export function OfflineCart({ draft, menusById, errorMessage, onChange, onPay }: Props) {
    const { lines, orderType, table } = draft;
    const total = estimateTotal(lines);
    const isStockEnough = lines.every((line) => menusById.has(line.menuId) && stockLeft(menusById.get(line.menuId)!, lines) >= 0);

    return (
        <>
            <div className="min-h-32 flex-1 overflow-y-auto overscroll-contain">
                {lines.length === 0 && <Empty icon="shopping_basket" text="Belum ada makanan. Tekan kotak menu untuk menambahkannya." />}
                <ul className="flex flex-col gap-2">
                    {lines.map((line) => (
                        <CartLine key={line.key} line={line} menu={menusById.get(line.menuId)} lines={lines} onChange={(changed) => onChange({ lines: putLine(lines, changed) })} />
                    ))}
                </ul>
            </div>
            <div className="flex shrink-0 flex-col gap-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
                <div className="grid grid-cols-2 gap-2">
                    {ORDER_TYPES.map((type) => (
                        <button key={type} aria-pressed={orderType === type} onClick={() => onChange({ orderType: type })} className={`h-11 rounded-lg text-sm font-bold ${orderType === type ? 'bg-primary text-on-primary' : 'bg-surface-container-lowest'}`}>
                            {typeLabel(type)}
                        </button>
                    ))}
                </div>
                {orderType === 'dine_in' && (
                    <label className="flex items-center gap-3 whitespace-nowrap text-sm font-semibold">
                        Nomor meja
                        <input value={table} onChange={(event) => onChange({ table: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) })} className={inputClass} />
                    </label>
                )}
                <div className="flex items-center justify-between font-headline text-xl font-extrabold">
                    <span>Total</span>
                    <span data-testid="offline-total" className="digits">
                        {rupiah(total)}
                    </span>
                </div>
                {errorMessage && <Alert>{errorMessage}</Alert>}
                <button onClick={onPay} disabled={!lines.length || !isStockEnough} className={`${buttonPrimary} h-14 w-full text-lg`}>
                    Uang diterima {rupiah(total)}
                </button>
            </div>
        </>
    );
}
