import type { ActivityAction, OrderStatus, OrderType, StaffRole } from './types';

const idr = new Intl.NumberFormat('id-ID');
export const rupiah = (n: number) => `Rp ${idr.format(n)}`;

export const typeLabel = (t: OrderType) => (t === 'dine_in' ? 'Makan di Tempat' : 'Takeaway');

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Menunggu pembayaran',
  paid: 'Dibayar',
  cooking: 'Dimasak',
  done: 'Selesai',
  picked_up: 'Diambil',
  expired: 'Kedaluwarsa',
};

export const ROLE_LABEL: Record<StaffRole, string> = {
  kasir: 'Kasir',
  dapur: 'Dapur',
  admin: 'Admin',
};

export const ACTION_LABEL: Record<ActivityAction, string> = {
  login_pin: 'Login PIN',
  scan: 'Scan pesanan',
  complete: 'Pesanan selesai',
  pickup: 'Pesanan diambil',
  update_stock: 'Ubah stok',
  update_menu: 'Ubah menu',
  update_category: 'Ubah kategori',
  update_dine_in_full: 'Ubah penanda penuh',
};

const tz = 'Asia/Jakarta';

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: tz,
  });

export const timeOnly = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: tz });

/** "5 mnt" / "1 j 5 mnt" sejak waktu iso */
export const elapsed = (iso: string, now = Date.now()) => {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} mnt`;
  return `${Math.floor(m / 60)} j ${m % 60} mnt`;
};

export const spiceLabel = (l: number | null) => (l ? `Level ${l}` : null);
