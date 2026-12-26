export type OrderType = 'dine_in' | 'takeaway';
export type OrderStatus = 'pending_payment' | 'paid' | 'cooking' | 'done' | 'picked_up' | 'refunded' | 'expired' | 'cancelled';
export type PaymentMethod = 'cashier' | 'qris' | 'va';
/** Cara uang diterima di kasir. `qris` di sini QRIS milik toko, bukan QRIS aplikasi. */
export type CashierPayment = 'cash' | 'qris' | 'card';
/** Cara uang dikembalikan ke pelanggan. */
export type RefundMethod = 'cash' | 'transfer' | 'card';
export type StaffRole = 'kasir' | 'dapur' | 'admin' | 'super_admin';

export type Company = { name: string; tagline?: string | null; slug: string; logo_url: string | null; primary_color: string | null };

export type Employee = {
    id: string;
    name: string;
    role: StaffRole;
    employee_code: string | null;
    must_change_pin: boolean;
    /** Terisi selama pemilik usaha baru belum memverifikasi emailnya. */
    email_to_verify?: string | null;
    /** Alamat tidak ada di sesi yang tersimpan sebelum struk bisa dicetak. */
    branch: { id: string; code: string; name: string; address?: string | null } | null;
    company: Company;
};

/** Karyawan di panel admin. */
export type ManagedEmployee = Employee & { joined_year: number; is_active: boolean };
export type EmployeeWithPin = { employee: ManagedEmployee; initial_pin: string };

export type Branch = { id: string; code: string; name: string; address: string | null; is_active: boolean };

export type Category = { id: number; name: string };

/** is_available null bila Super Admin belum memilih cabang. */
export type Addon = { id: number; name: string; price: number; is_available: boolean | null };
export type AddonGroup = { id: number; name: string; min_select: number; max_select: number; addons: Addon[] };
export type AdminAddonGroup = AddonGroup & { menu_ids: number[] };

export type KitchenItem = {
    menu_id: number;
    name: string;
    qty: number;
    spice_level: number | null;
    note: string | null;
    addons: { group_name: string; name: string }[];
};

/** addon_id bisa menunjuk add-on yang sudah dihapus. */
export type OrderAddon = { addon_id: number | null; group_name: string; name: string; price: number };

export type OrderItem = Omit<KitchenItem, 'addons'> & {
    /** Harga menu, belum termasuk add-on. */
    unit_price: number;
    addons: OrderAddon[];
    subtotal: number;
    /** Dua field ini hanya ada untuk pesanan kasir yang belum dibayar. */
    stock_remaining?: number;
    available?: boolean;
    /** Hanya ada di rincian pesanan. */
    refunded_qty?: number;
};

export type StaffOrderSummary = {
    code: string;
    customer_name: string;
    order_type: OrderType;
    table_number: string | null;
    status: OrderStatus;
    scanned_at: string | null;
    done_at: string | null;
};

export type StaffOrder = StaffOrderSummary &
{
    total: number;
    items: OrderItem[]
    payment_method?: PaymentMethod;
    requires_payment?: boolean; 
    amount_due?: number;
    cashier_payment?: CashierPayment | null;
    cashier_name?: string | null;
    paid_at?: string | null;
};

/** Satu baris riwayat transaksi. customer_name null untuk pesanan darurat. */
export type Transaction = {
    code: string;
    transacted_at: string;
    customer_name: string | null;
    branch: { code: string; name: string };
    order_type: OrderType;
    table_number: string | null;
    status: OrderStatus;
    payment_method: PaymentMethod;
    /** null: dibayar lewat aplikasi, belum dibayar, atau tidak tercatat. */
    cashier_payment: CashierPayment | null;
    cashier_name: string | null;
    is_offline: boolean;
    total: number;
    refunded_total: number;
};

export type Refund = {
    /** Nomor dari perangkat yang mengirimnya, supaya kiriman ulang bisa dikenali. */
    request_id: string;
    refunded_at: string;
    amount: number;
    method: RefundMethod;
    reason: string;
    is_restocked: boolean;
    staff_name: string;
    approver_name: string;
    items: { name: string; qty: number; amount: number }[];
};

export type TransactionDetail = Transaction & {
    company_name: string;
    branch: { address: string | null };
    created_at: string;
    paid_at: string | null;
    scanned_at: string | null;
    done_at: string | null;
    picked_up_at: string | null;
    can_restock: boolean;
    items: (Pick<OrderItem, 'name' | 'qty' | 'unit_price' | 'spice_level' | 'note' | 'subtotal'> & { id: number; refunded_qty: number; addons: Omit<OrderAddon, 'addon_id'>[] })[];
    refunds: Refund[];
};

export type KitchenCard = {
    code: string;
    order_type: OrderType;
    table_number: string | null;
    scanned_at: string;
    items: KitchenItem[];
};

export type CashierBoard = { cooking: StaffOrderSummary[]; done: StaffOrderSummary[] };

/** Menu cabang ini, untuk memilih pengganti di kasir. */
export type CashierMenu = {
    id: number;
    name: string;
    price: number;
    has_spice_level: boolean;
    spice_levels: number[];
    stock_remaining: number;
    addon_groups: AddonGroup[];
    /** Dua isian ini kosong di menu yang disimpan perangkat sebelum mode darurat memakainya. */
    category?: Category | null;
    image_url?: string;
};

/** Banner di halaman menu pelanggan. Tanggal "YYYY-MM-DD", null berarti tanpa batas. */
export type Promo = {
    id: number;
    title: string;
    image_url: string;
    menu_id: number | null;
    starts_on: string | null;
    ends_on: string | null;
    is_active: boolean;
};

export type AdminMenu = {
    id: number;
    name: string;
    price: number;
    image_url: string;
    category: Category | null;
    description: string | null;
    has_spice_level: boolean;
    spice_levels: number[];
    stock_remaining: number;
    is_available: boolean;
    is_active: boolean;
    /** null bila Super Admin belum memilih cabang. */
    is_available_in_branch: boolean | null;
    has_photo: boolean;
};

/** `date` null bila belum pernah diisi sebelum hari ini. */
export type LastStock = { date: string | null; items: { menu_id: number; stock: number }[] };
export type LowStock = { date: string; threshold: number; needs_stock: boolean; items: { menu_id: number; name: string; stock: number; remaining: number }[] };
export type StockRow = { menu_id: number; name: string; stock: number; sold: number; held: number; remaining: number };

export type RevenuePeriod = 'daily' | 'weekly' | 'monthly';
/** `revenue` belum dikurangi `refund`. Refund dihitung di hari uangnya keluar, bukan di hari pesanannya. */
export type RevenueReport = {
    summary: { total_revenue: number; total_refund: number; total_orders: number };
    series: { label: string; revenue: number; refund: number; orders: number }[];
};

/** Asal uangnya: aplikasi, atau cara bayar di kasir. `unrecorded`: dibayar di kasir sebelum cara bayarnya dicatat. */
export type PaymentGroup = 'app' | CashierPayment | 'unrecorded';
/** Rincian hanya berisi yang ada penjualannya, jadi jam yang kosong tidak dikirim. */
export type SalesReport = {
    summary: { total_sales: number; total_orders: number; average_order: number; items_per_order: number };
    closed: { created: number; cancelled: number; expired: number };
    payments: { payment: PaymentGroup; total: number; orders: number }[];
    order_types: { order_type: OrderType; total: number; orders: number }[];
    hours: { hour: number; total: number; orders: number }[];
    refunds: { total: number; count: number; methods: { method: RefundMethod; total: number; count: number }[] };
};
/** `sales` menu sudah termasuk add-on-nya, jadi `addons` tidak boleh ditambahkan lagi. */
export type MenuReport = {
    total_sales: number;
    menus: { menu_id: number; name: string; category: string | null; qty: number; sales: number }[];
    categories: { name: string | null; qty: number; sales: number }[];
    addons: { group_name: string; name: string; qty: number; sales: number }[];
};
export type KitchenReport = {
    orders: number;
    median_minutes: number | null;
    /** 90% pesanan selesai dalam waktu ini. */
    slow_minutes: number | null;
    hours: { hour: number; orders: number; median_minutes: number }[];
};
/** Hanya hari yang sudah lewat. Tanpa cabang, `days` per menu dihitung per cabang. */
export type StockReport = {
    days: number;
    menus: { menu_id: number; name: string; days: number; prepared: number; sold: number; sold_out_days: number; left_over: number }[];
};
export type ExportType = 'transactions' | 'menus' | 'stocks';

export type ActivityLog = {
    id: number;
    employee: { name: string; employee_code: string | null } | null;
    role: StaffRole;
    /** Nama cabang. null: aksi tingkat usaha. */
    branch?: string | null;
    action: string;
    target: string | null;
    detail: Record<string, unknown> | null;
    created_at: string;
};

export type PageMeta = { current_page: number; per_page: number; total: number; last_page: number };

/** Meja, atau titik QR takeaway. */
export type DiningTable = { id: string; number: string; order_type: OrderType; is_active: boolean; qr_token: string };

/** Meja yang bisa dipilih kasir. Tanpa token QR, karena kasir ikut memakainya. */
export type CallableTable = Pick<DiningTable, 'id' | 'number'> & { is_offered: boolean };

export type WaitlistEntry = {
    id: string;
    number: number;
    party_size: number;
    status: 'waiting' | 'called';
    table_number: string | null;
    call_expires_at: string | null;
    customer_name: string;
    created_at: string;
};

export type DeviceSession = { id: number; device: string; is_current: boolean; logged_in_at: string; last_used_at: string | null };

/** reason `hours`: di luar jam buka. `manual`: ditutup lewat tombol. */
export type Ordering = {
  open: boolean;
  reason: 'hours' | 'manual' | null;
  reopens: string | null;
  open_time: string | null;
  close_time: string | null;
};
