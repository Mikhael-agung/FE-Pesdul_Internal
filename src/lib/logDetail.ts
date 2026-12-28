/** Rincian log dari server dijadikan kalimat. Isian yang tidak dikenal tetap tampil, tidak dibuang. */
import { cashierPaymentLabels, deviceName, dateTime, exportLabels, refundMethodLabels, roleLabels, rupiah, typeLabel } from './format';
import { rangeLabel, type DateRange } from './report';
import type { CashierPayment, ExportType, OrderType, RefundMethod, StaffRole } from './types';
import { text } from './language';

type Item = { name: string; qty: number; addons?: string[] };
type Contents = { total: number; items: Item[] };

const fieldLabels = (): Record<string, string> => ({
    name: text.log.name, tagline: text.log.tagline, slug: text.business.address, logo_path: text.log.logo, primary_color: text.log.color,
    price: text.log.price, description: text.menu.description, category_id: text.common.category, photo: text.log.photo, has_spice_level: text.menu.spiceLevel,
    title: text.promo.titleLabel, image_path: text.promo.image, menu_id: text.log.opensMenu, starts_on: text.log.startDate, ends_on: text.log.endDate,
    address: text.log.address, code: text.log.code, number: text.common.tableNumber, order_type: text.order.type, is_active: text.common.status, role: text.log.role,
    device: text.account.devices, enabled: text.log.fullSign, mode: text.common.tableNumber, threshold: text.log.limit,
});
const changeWords = (): Record<string, string> => ({ create: text.log.created, update: text.log.changed, delete: text.log.deleted });

const label = (field: string) => fieldLabels()[field] ?? field;
const fieldList = (names: string[]) => names.map((name) => label(name).toLowerCase()).join(', ');

function valueText(key: string, value: unknown): string {
    if (value === null || value === '') return text.log.isEmpty;
    if (key === 'is_active') return value === false || value === 0 || value === '0' ? text.log.isInactive : text.log.isActive;
    if (typeof value === 'boolean') return value ? text.log.yes : text.log.no;
    if (key === 'device') return deviceName(String(value));
    if (key === 'order_type') return typeLabel(value as OrderType);
    if (key === 'role') return roleLabels()[value as StaffRole] ?? String(value);
    if (key === 'mode') return value === 'auto' ? text.tables.automatic : text.tables.typed;
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

const fields = (detail: object) => Object.entries(detail).map(([key, value]) => `${label(key)}: ${valueText(key, value)}`);

const contents = ({ items, total }: Contents) =>
    text.log.contents(items.map((item) => `${item.qty}× ${item.name}${item.addons?.length ? ` (${item.addons.join(', ')})` : ''}`).join(', '), rupiah(total));

const availability = (detail: { name: string; is_available: boolean }) => [`${detail.name}: ${detail.is_available ? text.log.onSale : text.log.notSold}`];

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
        ...(cashier_payment ? [text.log.paidWith(cashierPaymentLabels()[cashier_payment] ?? cashier_payment)] : []),
        ...fields(others),
    ],
    offline_order: (sale: OfflineSale) => [
        text.log.soldAt(rupiah(sale.total), dateTime(`${sale.sold_at.replace(' ', 'T')}+07:00`)),
        ...(sale.shortages ?? []).map((item) => text.log.stockShort(item.name, item.qty)),
        ...(sale.price_differences ?? []).map((item) => text.log.priceDifference(item.name, rupiah(item.charged), rupiah(item.current))),
    ],
    replace_items: (change: { from: Contents; to: Contents }) => [text.log.before(contents(change.from)), text.log.after(contents(change.to))],
    refund: ({ total, method, items, reason, restocked, approved_by }: RefundLog) => [
        text.log.refunded(rupiah(total), (refundMethodLabels()[method] ?? method).toLowerCase(), items.map((item) => `${item.qty}× ${item.name}`).join(', ')),
        text.refund.reasonLine(reason),
        ...(restocked ? [text.log.restocked] : []),
        ...(approved_by ? [text.log.approvedBy(approved_by)] : []),
    ],
    change_table: ({ from, to }) => [from ? text.log.movedTable(from, to) : text.log.gaveTable(to)],
    update_stock: ({ items }: { items: { name: string; from: number; to: number }[] }) => items.map((item) => text.log.stockChange(item.name, item.from, item.to)),
    update_menu: (menu) => [menu.fields ? text.log.changedFields(menu.name, fieldList(menu.fields)) : text.log.menuItem(menu.name, changeWords()[menu.change])],
    update_menu_availability: availability,
    update_addon_availability: availability,
    update_addon_group: (group) => [text.log.group(group.name, changeWords()[group.change])],
    update_category: (category) => [category.change === 'rename' ? text.log.categoryRenamed(category.from, category.to) : text.log.category(category.name, changeWords()[category.change])],
    update_promo: ({ change, title, fields: changed }) => [change === 'reorder' ? text.log.promoOrder : changed ? text.log.changedFields(title, fieldList(changed)) : text.log.promo(title, changeWords()[change])],
    update_company: (company) => [text.log.changedList(fieldList(company.fields))],
    transfer_employee: (move) => [text.log.movedBranch(move.name, move.from, move.to), text.log.codeChange(move.old_code, move.new_code)],
    call_waitlist: ({ table }) => [text.log.calledTo(table)],
    export_report: (range: DateRange) => [text.log.dates(rangeLabel(range))],
};

/** Sasaran biasanya sudah berupa nama atau kode. Jenis laporan dikirim dalam bahasa kode. */
export const targetText = (action: string, target: string | null) => (action === 'export_report' && exportLabels()[target as ExportType]) || target || '-';

export function detailLines(action: string, detail: Record<string, unknown> | null): string[] {
    if (!detail || !Object.keys(detail).length) return [];
    try {
        return SENTENCES[action]?.(detail) ?? fields(detail);
    } catch {
        return fields(detail);
    }
}
