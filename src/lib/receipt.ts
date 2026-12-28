/** Isi struk dan catatan dapur sebagai baris teks, selalu berbahasa Indonesia seperti struk dari server. Kolomnya lurus karena huruf printer sama lebar. */
import { timeZone } from './format';
import type { CashierPayment, OrderType, PaymentMethod } from './types';
import { text } from './language';

/** Baris dengan `size` hurufnya diperbesar sekian kali dan dicetak di tengah. */
export type PrintLine = { text: string; isBold?: boolean; size?: 2 | 3 };

export type Receipt = {
    companyName: string;
    branch: { code: string; name: string; address?: string | null };
    /** Kode pesanan, atau nomor darurat seperti D-01. */
    code: string;
    paidAt: string | null;
    cashierName: string | null;
    orderType: OrderType;
    tableNumber: string | null;
    items: { name: string; qty: number; unit_price: number; spice_level: number | null; note: string | null; addons: { name: string; price: number }[] }[];
    total: number;
    payment: string;
    refundedTotal?: number;
    isReprint?: boolean;
};

const QTY_WIDTH = 3;
const PRICE_WIDTH = 8;
const AMOUNT_WIDTH = 9;
const LOOKALIKES: Record<string, string> = { '×': 'x', '“': '"', '”': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '•': '-', '⁄': '/', ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ł: 'l' };

const CASHIER_PAYMENT: Record<CashierPayment, string> = { cash: 'Tunai', qris: 'QRIS', card: 'Kartu' };
export const receiptPayment = (method: PaymentMethod | undefined, cashierPayment: CashierPayment | null | undefined) => {
    if (method === 'qris') return 'QRIS';
    if (method === 'va') return 'Virtual Account';
    return cashierPayment ? CASHIER_PAYMENT[cashierPayment] : 'Kasir';
};

/** Printer struk murah hanya mengenal ASCII: aksen dilepas, sisanya (misalnya emoji) dibuang. */
const clean = (text: string) =>
    text
        .normalize('NFKD')
        .replace(/[^\x20-\x7e\s]/g, (letter) => LOOKALIKES[letter.toLowerCase()] ?? '')
        .replace(/\s+/g, ' ')
        .trim();

/** Dipotong per kata. Kata yang lebih panjang dari kertasnya dipenggal. */
const wrap = (text: string, width: number): string[] => clean(text).match(new RegExp(`\\S.{0,${width - 1}}(?=\\s|$)|\\S{${width}}`, 'g')) ?? [];

const center = (text: string, columns: number) => wrap(text, columns).map((row) => row.padStart(Math.floor((columns + row.length) / 2)));

const indented = (text: string, columns: number, prefix = '  ') => wrap(text, columns - prefix.length).map((row, index) => (index ? ' '.repeat(prefix.length) : prefix) + row);

/** Teks kiri boleh turun baris, teks kanan selalu utuh di tepi kanan. */
function pair(left: string, right: string, columns: number, prefix = '') {
    const rows = indented(left, columns, prefix);
    if (!right) return rows;
    const last = rows.at(-1) ?? '';
    const room = columns - last.length;
    if (right.trimStart().length < room) return [...rows.slice(0, -1), last + right.padStart(room).slice(-room)];
    return [...rows, right.padStart(columns)];
}

const money = (amount: number) => amount.toLocaleString('id-ID');

/** Kolom jumlah, harga, dan hasil kalinya. Angka besar melebarkan kolomnya sendiri. */
function numbers(qty: number, unitPrice: number) {
    const [price, amount] = [money(unitPrice), money(qty * unitPrice)];
    return String(qty).padStart(QTY_WIDTH) + price.padStart(Math.max(PRICE_WIDTH, price.length + 1)) + amount.padStart(Math.max(AMOUNT_WIDTH, amount.length + 1));
}

function summary(label: string, amount: string, columns: number) {
    const row = `${label} :${amount.padStart(Math.max(AMOUNT_WIDTH, amount.length + 1))}`;
    return (row.length <= columns ? [row] : [`${label} :`, amount]).map((part) => part.padStart(columns));
}

/** "26.12.26-12:01" */
function printTime(iso: string) {
    const [year, month, day, hour, minute] = new Date(iso).toLocaleString('sv-SE', { timeZone }).split(/\D+/);
    return `${day}.${month}.${year.slice(2)}-${hour}:${minute}`;
}

const line = (text: string, style: Omit<PrintLine, 'text'> = {}): PrintLine => ({ text: text.toUpperCase(), ...style });
const plain = (rows: string[]) => rows.map((row) => line(row));

/** Struk pelanggan. Susunannya mengikuti ReceiptLayout di BE. Kode karyawan tidak dicetak karena dipakai untuk login. */
export function receiptLines(receipt: Receipt, columns: number): PrintLine[] {
    const { branch, total } = receipt;
    const rule = '-'.repeat(columns);
    const shortRule = '-'.repeat(18).padStart(columns);
    const time = receipt.paidAt ? printTime(receipt.paidAt) : '-';
    const cashier = clean(receipt.cashierName ?? '').slice(0, columns - time.length - branch.code.length - 2).trim();
    const table = receipt.orderType === 'dine_in' && receipt.tableNumber ? `/Meja ${receipt.tableNumber}` : '';

    return [
        ...center(receipt.companyName, columns).map((row) => line(row, { isBold: true })),
        ...plain(center(branch.name, columns)),
        ...plain(center(branch.address ?? '', columns)),
        line(''),
        ...(receipt.isReprint ? center('Cetak ulang', columns).map((row) => line(row, { isBold: true })) : []),
        line(rule),
        line([time, cashier, branch.code].filter(Boolean).join('/')),
        ...plain(pair(receipt.code, (receipt.orderType === 'dine_in' ? 'Dine in' : 'Takeaway') + table, columns)),
        line(rule),
        ...receipt.items.flatMap((item) =>
            plain([
                ...pair(item.name, numbers(item.qty, item.unit_price), columns),
                ...item.addons.flatMap((addon) => pair(addon.name, addon.price > 0 ? numbers(item.qty, addon.price) : '', columns, '  + ')),
                ...(item.spice_level === null ? [] : [`  Pedas lvl ${item.spice_level}`]),
                ...indented(item.note ?? '', columns),
            ]),
        ),
        line(shortRule),
        ...summary('Total belanja', money(total), columns).map((row) => line(row, { isBold: true })),
        line(shortRule),
        ...plain(summary(`${receipt.payment} (lunas)`, money(total), columns)),
        ...(receipt.refundedTotal ? summary('Direfund', `-${money(receipt.refundedTotal)}`, columns).map((row) => line(row, { isBold: true })) : []),
        line(''),
        ...plain(center('Terima kasih!', columns)),
    ];
}

/** Catatan dapur untuk mode darurat: nomor besar, tanpa harga. */
export function kitchenLines(receipt: Pick<Receipt, 'code' | 'paidAt' | 'orderType' | 'tableNumber' | 'items' | 'isReprint'>, columns: number): PrintLine[] {
    const large = (text: string) => wrap(text, columns / 2).map((row) => line(row, { isBold: true, size: 2 }));
    return [
        line(receipt.code, { isBold: true, size: 3 }),
        ...(receipt.isReprint ? large('Cetak ulang') : []),
        ...large(receipt.orderType === 'dine_in' ? 'Makan di Tempat' : 'Takeaway'),
        ...(receipt.tableNumber ? large(`Meja ${receipt.tableNumber}`) : []),
        ...plain(receipt.paidAt ? center(printTime(receipt.paidAt), columns) : []),
        line('-'.repeat(columns)),
        ...receipt.items.flatMap((item) => [
            ...indented(item.name, columns, `${item.qty}x `).map((row) => line(row, { isBold: true })),
            ...plain([
                ...item.addons.flatMap((addon) => indented(addon.name, columns, '  + ')),
                ...(item.spice_level === null ? [] : [`  Pedas lvl ${item.spice_level}`]),
                ...(item.note ? indented(`Catatan: ${item.note}`, columns) : []),
            ]),
        ]),
        line('-'.repeat(columns)),
    ];
}

/** Garisnya selebar kertas, jadi salah pilih lebar langsung terlihat. */
export const testLines = (companyName: string, columns: number): PrintLine[] => [
    ...center(companyName, columns).map((row) => line(row, { isBold: true })),
    ...plain(center(text.print.testTitle, columns)),
    line('-'.repeat(columns)),
    ...plain(pair(text.print.left, text.print.right, columns)),
    line('-'.repeat(columns)),
    ...plain(wrap(text.print.testHint, columns)),
];
