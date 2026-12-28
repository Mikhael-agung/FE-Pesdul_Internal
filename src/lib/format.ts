import type { CashierPayment, ExportType, OrderStatus, OrderType, PaymentGroup, PaymentMethod, RefundMethod, StaffRole } from './types';
import { dateLocale, isEnglish, text } from './language';
import { englishDevice } from './serverText';

const rupiahFormat = new Intl.NumberFormat('id-ID');
export const rupiah = (amount: number) => `${amount < 0 ? '-' : ''}Rp ${rupiahFormat.format(Math.abs(amount))}`;
export const count = (amount: number) => rupiahFormat.format(amount);

const percentFormat = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });
export const percent = (part: number, total: number) => percentFormat.format(total ? part / total : 0);

export const typeLabel = (type: OrderType) => (type === 'dine_in' ? text.order.dineIn : text.order.takeaway);

export const statusLabels = (): Record<OrderStatus, string> => ({
  pending_payment: text.status.pending_payment,
  paid: text.status.paid,
  cooking: text.status.cooking,
  done: text.status.done,
  picked_up: text.status.picked_up,
  refunded: text.status.refunded,
  expired: text.status.expired,
  cancelled: text.status.cancelled,
});

const UNPAID: OrderStatus[] = ['pending_payment', 'expired', 'cancelled'];
export const isPaid = (status: OrderStatus) => !UNPAID.includes(status);

export const cashierPaymentLabels = (): Record<CashierPayment, string> => ({ cash: text.payment.cash, qris: text.payment.cashierQris, card: text.payment.card });

export const refundMethodLabels = (): Record<RefundMethod, string> => ({ cash: text.payment.cash, transfer: text.payment.transfer, card: text.payment.card });

export const paymentGroupLabels = (): Record<PaymentGroup, string> => ({ app: text.payment.app, ...cashierPaymentLabels(), unrecorded: text.payment.unrecorded });

/** Untuk layar: QRIS aplikasi dan QRIS kasir masuk ke rekening yang berbeda. */
export const paymentLabel = (method: PaymentMethod, cashierPayment: CashierPayment | null, status: OrderStatus) => {
  if (method === 'qris') return text.payment.appQris;
  if (method === 'va') return 'Virtual Account';
  if (cashierPayment) return cashierPaymentLabels()[cashierPayment];
  return isPaid(status) ? paymentGroupLabels().unrecorded : text.payment.cashier;
};

export const roleLabels = (): Record<StaffRole, string> => ({
  kasir: text.role.cashier,
  dapur: text.common.kitchen,
  admin: 'Admin',
  super_admin: 'Super Admin',
});

export const exportLabels = (): Record<ExportType, string> => ({ transactions: text.nav.transactions, menus: text.common.menu, stocks: text.common.stock });

/** Aktivitas yang tidak ada di sini ditampilkan apa adanya. */
export const actionLabels = (): Record<string, string> => ({
  login_pin: text.action.loginPin,
  login_password: text.action.loginEmail,
  change_pin: text.account.changePin,
  change_password: text.account.changePassword,
  verify_email: text.action.verifyEmail,
  end_session: text.action.endSession,
  scan: text.action.scan,
  replace_items: text.action.replaceItems,
  change_table: text.action.changeTable,
  offline_order: text.action.offlineOrder,
  complete: text.action.complete,
  pickup: text.action.pickup,
  refund: text.common.refund,
  update_stock: text.action.updateStock,
  update_menu: text.action.updateMenu,
  update_menu_availability: text.action.updateMenuAvailability,
  update_addon_group: text.action.updateAddonGroup,
  update_addon_availability: text.action.updateAddonAvailability,
  update_category: text.action.updateCategory,
  update_promo: text.action.updatePromo,
  update_dine_in_full: text.action.updateDineInFull,
  close_ordering: text.ordering.close,
  open_ordering: text.ordering.open,
  update_opening_hours: text.action.updateOpeningHours,
  update_low_stock: text.action.updateLowStock,
  update_table_input: text.action.updateTableInput,
  create_table: text.action.createTable,
  update_table: text.action.updateTable,
  reset_table_qr: text.action.resetTableQr,
  call_waitlist: text.action.callWaitlist,
  confirm_waitlist: text.action.confirmWaitlist,
  skip_waitlist: text.action.skipWaitlist,
  register_company: text.action.registerCompany,
  update_company: text.action.updateCompany,
  create_branch: text.action.createBranch,
  update_branch: text.action.updateBranch,
  create_employee: text.action.createEmployee,
  update_employee: text.action.updateEmployee,
  transfer_employee: text.action.transferEmployee,
  reset_pin: text.common.resetPin,
  export_report: text.action.exportReport,
});

export const timeZone = 'Asia/Jakarta';

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString(dateLocale(), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

export const timeOnly = (iso: string) =>
  new Date(iso).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit', timeZone });

/** "08:00" ditulis "08.00" dalam bahasa Indonesia. */
export const clock = (time: string) => (isEnglish() ? time : time.replace(':', '.'));

export const deviceName = (device: string) => (isEnglish() ? englishDevice(device) : device);

/** "5 mnt" / "1 j 5 mnt" sejak waktu iso */
export const elapsed = (iso: string, now = Date.now()) => {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return text.time.justNow;
  if (minutes < 60) return text.time.minutesShort(minutes);
  return text.time.hoursShort(Math.floor(minutes / 60), minutes % 60);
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
  if (seconds < 60) return text.time.seconds(seconds);
  if (seconds < 3600) return text.time.minutes(Math.ceil(seconds / 60));
  return text.time.hours(Math.ceil(seconds / 3600));
};
