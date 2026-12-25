import { isSelectionValid, pickAddons } from './addons';
import type { CashierMenu, OrderItem } from './types';

/** Satu baris pesanan yang sedang diganti kasir. */
export type Line = {
  key: number;
  menuId: number;
  name: string;
  /** Harga menu, belum termasuk add-on. */
  price: number;
  qty: number;
  spice: number | null;
  note: string;
  /** id null bila asal add-on tidak diketahui lagi. */
  addons: { id: number | null; name: string; price: number }[];
};

export const MAX_QTY = 99;

export const toLines = (items: OrderItem[]): Line[] =>
  items.map((item, index) => ({
    key: index,
    menuId: item.menu_id,
    name: item.name,
    price: item.unit_price,
    qty: item.qty,
    spice: item.spice_level,
    note: item.note ?? '',
    addons: item.addons.map((addon) => ({ id: addon.addon_id, name: addon.name, price: addon.price })),
  }));

export const toPayload = (lines: Line[]) =>
  lines.map((line) => ({
    menu_id: line.menuId,
    qty: line.qty,
    spice_level: line.spice,
    note: line.note.trim() || null,
    addon_ids: line.addons.map((addon) => addon.id),
  }));

/** Stok menu yang belum dipakai baris lain. */
export const stockLeft = (menu: CashierMenu, lines: Line[], exceptKey?: number) =>
  menu.stock_remaining - lines.filter((line) => line.menuId === menu.id && line.key !== exceptKey).reduce((sum, line) => sum + line.qty, 0);

/** Jumlah 0 berarti dihapus. */
export const putLine = (lines: Line[], changed: Line) =>
  changed.qty > 0 ? lines.map((line) => (line.key === changed.key ? changed : line)) : lines.filter((line) => line.key !== changed.key);

export const hasOptions = (menu: CashierMenu) => menu.has_spice_level || menu.addon_groups.length > 0;

/** Alasan baris ini akan ditolak BE, atau null. */
export function lineProblem(line: Line, menu: CashierMenu | undefined, lines: Line[]): string | null {
  if (!menu) return 'Tidak dijual lagi. Ganti atau hapus.';
  if (menu.stock_remaining <= 0) return 'Habis. Ganti atau hapus.';
  if (stockLeft(menu, lines) < 0) return `Stok tidak cukup, sisa ${menu.stock_remaining}.`;

  const selected = line.addons.flatMap((addon) => addon.id ?? []);
  const picked = pickAddons(menu.addon_groups, selected);
  const missing = line.addons.filter((addon) => !picked.some((available) => available.id === addon.id));
  if (missing.length > 0) return `${missing.map((addon) => addon.name).join(', ')} tidak tersedia. Ubah pilihannya.`;
  if (!isSelectionValid(menu.addon_groups, selected) || menu.has_spice_level !== (line.spice !== null)) return 'Pilihan menu ini berubah. Ubah pilihannya.';
  return null;
}

/** Aturan harga BE: menu dan add-on yang sudah ada di pesanan tetap memakai harga saat dipesan. */
export function withAgreedPrices(menus: CashierMenu[], ordered: OrderItem[]): CashierMenu[] {
  const menuPrices = new Map(ordered.map((item) => [item.menu_id, item.unit_price]));
  const addonPrices = new Map(ordered.flatMap((item) => item.addons.map((addon) => [addon.addon_id, addon.price] as const)));
  return menus.map((menu) => ({
    ...menu,
    price: menuPrices.get(menu.id) ?? menu.price,
    addon_groups: menu.addon_groups.map((group) => ({
      ...group,
      addons: group.addons.map((addon) => ({ ...addon, price: addonPrices.get(addon.id) ?? addon.price })),
    })),
  }));
}

export const estimateTotal = (lines: Line[]) =>
  lines.reduce((sum, line) => sum + line.qty * (line.price + line.addons.reduce((addonSum, addon) => addonSum + addon.price, 0)), 0);
