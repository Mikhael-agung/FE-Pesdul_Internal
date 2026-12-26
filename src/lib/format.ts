import type { CashierPayment, ExportType, OrderStatus, OrderType, PaymentGroup, PaymentMethod, RefundMethod, StaffRole } from './types';

const rupiahFormat = new Intl.NumberFormat('id-ID');
export const rupiah = (amount: number) => `${amount < 0 ? '-' : ''}Rp ${rupiahFormat.format(Math.abs(amount))}`;
export const count = (amount: number) => rupiahFormat.format(amount);

const percentFormat = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });
export const percent = (part: number, total: number) => percentFormat.format(total ? part / total : 0);

export const typeLabel = (type: OrderType) => (type === 'dine_in' ? 'Makan di Tempat' : 'Takeaway');

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Menunggu pembayaran',
  paid: 'Dibayar',
  cooking: 'Dimasak',
  done: 'Selesai',
  picked_up: 'Diambil',
  refunded: 'Direfund',
  expired: 'Kedaluwarsa',
  cancelled: 'Dibatalkan',
};

const UNPAID: OrderStatus[] = ['pending_payment', 'expired', 'cancelled'];
export const isPaid = (status: OrderStatus) => !UNPAID.includes(status);

export const CASHIER_PAYMENT_LABEL: Record<CashierPayment, string> = { cash: 'Tunai', qris: 'QRIS kasir', card: 'Kartu' };

export const REFUND_METHOD_LABEL: Record<RefundMethod, string> = { cash: 'Tunai', transfer: 'Transfer', card: 'Kartu' };

export const PAYMENT_GROUP_LABEL: Record<PaymentGroup, string> = { app: 'Lewat aplikasi', ...CASHIER_PAYMENT_LABEL, unrecorded: 'Kasir, tidak tercatat' };

/** Untuk layar: QRIS aplikasi dan QRIS kasir masuk ke rekening yang berbeda. */
export const paymentLabel = (method: PaymentMethod, cashierPayment: CashierPayment | null, status: OrderStatus) => {
  if (method === 'qris') return 'QRIS aplikasi';
  if (method === 'va') return 'Virtual Account';
  if (cashierPayment) return CASHIER_PAYMENT_LABEL[cashierPayment];
  return isPaid(status) ? PAYMENT_GROUP_LABEL.unrecorded : 'Kasir';
};

export const ROLE_LABEL: Record<StaffRole, string> = {
  kasir: 'Kasir',
  dapur: 'Dapur',
  admin: 'Admin',
  super_admin: 'Super Admin',
};

export const EXPORT_LABEL: Record<ExportType, string> = { transactions: 'Transaksi', menus: 'Menu', stocks: 'Stok' };

/** Aktivitas yang tidak ada di sini ditampilkan apa adanya. */
export const ACTION_LABEL: Record<string, string> = {
  login_pin: 'Login PIN',
  login_password: 'Login email',
  change_pin: 'Ganti PIN',
  change_password: 'Ganti password',
  verify_email: 'Verifikasi email',
  end_session: 'Akhiri sesi',
  scan: 'Scan pesanan',
  replace_items: 'Ganti isi pesanan',
  change_table: 'Ganti meja pesanan',
  offline_order: 'Pesanan mode darurat',
  complete: 'Pesanan selesai',
  pickup: 'Pesanan diambil',
  refund: 'Refund',
  update_stock: 'Ubah stok',
  update_menu: 'Ubah menu',
  update_menu_availability: 'Ubah menu dijual',
  update_addon_group: 'Ubah grup add-on',
  update_addon_availability: 'Ubah add-on dijual',
  update_category: 'Ubah kategori',
  update_promo: 'Ubah promo',
  update_dine_in_full: 'Ubah penanda penuh',
  close_ordering: 'Tutup pesanan',
  open_ordering: 'Buka pesanan',
  update_opening_hours: 'Ubah jam buka',
  update_low_stock: 'Ubah batas stok sedikit',
  update_table_input: 'Ubah cara isi nomor meja',
  create_table: 'Tambah meja',
  update_table: 'Ubah meja',
  reset_table_qr: 'Ganti QR meja',
  call_waitlist: 'Panggil antrean',
  confirm_waitlist: 'Konfirmasi antrean',
  skip_waitlist: 'Lewati antrean',
  register_company: 'Daftar usaha',
  update_company: 'Ubah usaha',
  create_branch: 'Tambah cabang',
  update_branch: 'Ubah cabang',
  create_employee: 'Tambah karyawan',
  update_employee: 'Ubah karyawan',
  transfer_employee: 'Pindah cabang karyawan',
  reset_pin: 'Reset PIN',
  export_report: 'Unduh laporan',
};

export const timeZone = 'Asia/Jakarta';

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

export const timeOnly = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone });

/** "5 mnt" / "1 j 5 mnt" sejak waktu iso */
export const elapsed = (iso: string, now = Date.now()) => {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} mnt`;
  return `${Math.floor(minutes / 60)} j ${minutes % 60} mnt`;
};

/** Batas lama tunggu di dapur, dalam menit. */
const WAIT_MINUTES = { slow: 10, late: 20 };
export type WaitTone = 'fresh' | 'slow' | 'late';

export const waitTone = (iso: string, now = Date.now()): WaitTone => {
  const minutes = (now - new Date(iso).getTime()) / 60_000;
  if (minutes >= WAIT_MINUTES.late) return 'late';
  return minutes >= WAIT_MINUTES.slow ? 'slow' : 'fresh';
};

/** "PSD-251025-0007" menjadi "0007". */
export const shortCode = (code: string) => code.split('-').pop() || code;

export const spiceLabel = (level: number | null) => (level ? `Level ${level}` : null);

/** "Ukuran: Large · Topping: Boba, Keju" */
export const addonText = (addons: { group_name: string; name: string }[]) =>
  [...new Set(addons.map((addon) => addon.group_name))]
    .map((group) => `${group}: ${addons.filter((addon) => addon.group_name === group).map((addon) => addon.name).join(', ')}`)
    .join(' · ');

/** Sisa waktu tunggu, dari detik sampai jam. */
export const waitLabel = (seconds: number) => {
  if (seconds < 60) return `${seconds} detik`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} menit`;
  return `${Math.ceil(seconds / 3600)} jam`;
};
