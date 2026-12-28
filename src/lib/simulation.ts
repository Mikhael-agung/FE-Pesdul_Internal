import friedRicePhoto from '../assets/landing-food-fried-rice.webp';
import chickenNoodlesPhoto from '../assets/landing-food-chicken-noodles.webp';
import soupPhoto from '../assets/landing-food-soup.webp';
import rendangPhoto from '../assets/landing-food-rendang.webp';
import mixedIcePhoto from '../assets/landing-food-mixed-ice.webp';

/** Data contoh untuk simulasi di halaman depan. Tidak ada yang dikirim ke server. */
export type AddonKey = 'egg' | 'cheese' | 'rice';
export type SampleMenu = { id: number; name: string; price: number; photo: string; isAvailable: boolean; isDrink: boolean; soldToday: number };
export type SampleOrder = { menuId: number; level: number; addons: AddonKey[]; payment: 'qris' | 'cashier' };

export const LEVELS = [1, 2, 3];
export const ADDON_PRICES: Record<AddonKey, number> = { egg: 5000, cheese: 6000, rice: 5000 };
export const ADDON_KEYS = Object.keys(ADDON_PRICES) as AddonKey[];
export const SAMPLE_MENUS: SampleMenu[] = [
    { id: 1, name: 'Nasi Goreng Spesial', price: 28_000, photo: friedRicePhoto, isAvailable: true, isDrink: false, soldToday: 31 },
    { id: 2, name: 'Mie Ayam', price: 20_000, photo: chickenNoodlesPhoto, isAvailable: true, isDrink: false, soldToday: 24 },
    { id: 3, name: 'Soto Ayam', price: 20_000, photo: soupPhoto, isAvailable: false, isDrink: false, soldToday: 20 },
    { id: 4, name: 'Nasi Rendang', price: 32_000, photo: rendangPhoto, isAvailable: true, isDrink: false, soldToday: 18 },
    { id: 5, name: 'Es Campur', price: 15_000, photo: mixedIcePhoto, isAvailable: true, isDrink: true, soldToday: 14 },
];
export const REVENUE_BEFORE = 2_640_000;
export const ORDERS_BEFORE = 69;

/** Dipakai kalau pengunjung hanya menggulir tanpa memilih. */
export const SAMPLE_ORDER: SampleOrder = { menuId: 1, level: 2, addons: ['egg'], payment: 'qris' };

export const menuOf = (order: SampleOrder) => SAMPLE_MENUS.find((menu) => menu.id === order.menuId)!;
/** Minuman tidak punya level pedas dan tambahan, jadi pilihan sebelumnya diabaikan. */
export const addonsOf = (order: SampleOrder) => (menuOf(order).isDrink ? [] : ADDON_KEYS.filter((addon) => order.addons.includes(addon)));
export const levelOf = (order: SampleOrder) => (menuOf(order).isDrink ? null : order.level);
export const totalOf = (order: SampleOrder) => menuOf(order).price + addonsOf(order).reduce((total, addon) => total + ADDON_PRICES[addon], 0);
