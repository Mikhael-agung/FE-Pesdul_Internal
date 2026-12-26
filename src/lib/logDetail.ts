/** Rincian log dari server dijadikan kalimat. Isian yang tidak dikenal tetap tampil, tidak dibuang. */
import { CASHIER_PAYMENT_LABEL, dateTime, EXPORT_LABEL, REFUND_METHOD_LABEL, ROLE_LABEL, rupiah, typeLabel } from './format';
import { rangeLabel, type DateRange } from './report';
import type { CashierPayment, ExportType, OrderType, RefundMethod, StaffRole } from './types';

type Item = { name: string; qty: number; addons?: string[] };
type Contents = { total: number; items: Item[] };

const FIELD_LABEL: Record<string, string> = {
    name: 'Nama', tagline: 'Tagline', slug: 'Alamat usaha', logo_path: 'Logo', primary_color: 'Warna',
    price: 'Harga', description: 'Deskripsi', category_id: 'Kategori', photo: 'Foto', has_spice_level: 'Level pedas',
    title: 'Judul', image_path: 'Gambar', menu_id: 'Menu yang dibuka', starts_on: 'Tanggal mulai', ends_on: 'Tanggal selesai',
    address: 'Alamat', code: 'Kode', number: 'Nomor meja', order_type: 'Jenis pesanan', is_active: 'Status', role: 'Peran',
    device: 'Perangkat', enabled: 'Penanda penuh', mode: 'Nomor meja', threshold: 'Batas',
};
const CHANGE: Record<string, string> = { create: 'dibuat', update: 'diubah', delete: 'dihapus' };

const label = (field: string) => FIELD_LABEL[field] ?? field;
const fieldList = (names: string[]) => names.map((name) => label(name).toLowerCase()).join(', ');

function valueText(key: string, value: unknown): string {
    if (value === null || value === '') return 'kosong';
    if (key === 'is_active') return value === false || value === 0 || value === '0' ? 'nonaktif' : 'aktif';
    if (typeof value === 'boolean') return value ? 'ya' : 'tidak';
    if (key === 'order_type') return typeLabel(value as OrderType);
    if (key === 'role') return ROLE_LABEL[value as StaffRole] ?? String(value);
    if (key === 'mode') return value === 'auto' ? 'Otomatis dari QR' : 'Diketik pelanggan';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

const fields = (detail: object) => Object.entries(detail).map(([key, value]) => `${label(key)}: ${valueText(key, value)}`);

const contents = ({ items, total }: Contents) =>
    `${items.map((item) => `${item.qty}× ${item.name}${item.addons?.length ? ` (${item.addons.join(', ')})` : ''}`).join(', ')}. Total ${rupiah(total)}`;

const availability = (detail: { name: string; is_available: boolean }) => [`${detail.name}: ${detail.is_available ? 'dijual' : 'tidak dijual'}`];

type OfflineSale = {
    total: number;
    /** Jam server (WIB), tanpa zona: "2026-12-25 02:59:47". */
    sold_at: string;
    shortages?: { name: string; qty: number }[];
    price_differences?: { name: string; charged: number; current: number }[];
};

type RefundLog = Contents & { method: RefundMethod; reason: string; restocked?: true; approved_by?: string };

// Bentuk `detail` mengikuti ActivityLogger di BE.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SENTENCES: Record<string, (detail: any) => string[]> = {
    // null: dibayar lewat aplikasi, jadi tidak ada uang yang diterima kasir.
    scan: ({ cashier_payment, ...others }: { cashier_payment?: CashierPayment | null }) => [
        ...(cashier_payment ? [`Cara bayar: ${CASHIER_PAYMENT_LABEL[cashier_payment] ?? cashier_payment}`] : []),
        ...fields(others),
    ],
    offline_order: (sale: OfflineSale) => [
        `${rupiah(sale.total)}, dijual ${dateTime(`${sale.sold_at.replace(' ', 'T')}+07:00`)}`,
        ...(sale.shortages ?? []).map((item) => `Stok ${item.name} kurang ${item.qty}`),
        ...(sale.price_differences ?? []).map((item) => `Harga ${item.name}: diterima ${rupiah(item.charged)}, sekarang ${rupiah(item.current)}`),
    ],
    replace_items: (change: { from: Contents; to: Contents }) => [`Sebelumnya: ${contents(change.from)}`, `Menjadi: ${contents(change.to)}`],
    refund: ({ total, method, items, reason, restocked, approved_by }: RefundLog) => [
        `${rupiah(total)} lewat ${(REFUND_METHOD_LABEL[method] ?? method).toLowerCase()}: ${items.map((item) => `${item.qty}× ${item.name}`).join(', ')}`,
        `Alasan: ${reason}`,
        ...(restocked ? ['Stok dikembalikan'] : []),
        ...(approved_by ? [`Disetujui ${approved_by}`] : []),
    ],
    change_table: ({ from, to }) => [from ? `Pindah dari meja ${from} ke meja ${to}` : `Diberi meja ${to}`],
    update_stock: ({ items }: { items: { name: string; from: number; to: number }[] }) => items.map((item) => `Stok ${item.name}: ${item.from} jadi ${item.to}`),
    update_menu: (menu) => [menu.fields ? `${menu.name}: ubah ${fieldList(menu.fields)}` : `Menu ${menu.name} ${CHANGE[menu.change]}`],
    update_menu_availability: availability,
    update_addon_availability: availability,
    update_addon_group: (group) => [`Grup ${group.name} ${CHANGE[group.change]}`],
    update_category: (category) => [category.change === 'rename' ? `Kategori ${category.from} jadi ${category.to}` : `Kategori ${category.name} ${CHANGE[category.change]}`],
    update_promo: ({ change, title, fields: changed }) => [change === 'reorder' ? 'Urutan promo diubah' : changed ? `${title}: ubah ${fieldList(changed)}` : `Promo ${title} ${CHANGE[change]}`],
    update_company: (company) => [`Yang diubah: ${fieldList(company.fields)}`],
    transfer_employee: (move) => [`${move.name} pindah dari ${move.from} ke ${move.to}`, `Kode ${move.old_code} jadi ${move.new_code}`],
    call_waitlist: ({ table }) => [`Dipanggil ke meja ${table}`],
    export_report: (range: DateRange) => [`Tanggal ${rangeLabel(range)}`],
};

/** Sasaran biasanya sudah berupa nama atau kode. Jenis laporan dikirim dalam bahasa kode. */
export const targetText = (action: string, target: string | null) => (action === 'export_report' && EXPORT_LABEL[target as ExportType]) || target || '-';

export function detailLines(action: string, detail: Record<string, unknown> | null): string[] {
    if (!detail || !Object.keys(detail).length) return [];
    try {
        return SENTENCES[action]?.(detail) ?? fields(detail);
    } catch {
        return fields(detail);
    }
}
