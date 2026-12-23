export type OrderType = 'dine_in' | 'takeaway';
export type OrderStatus = 'pending_payment' | 'paid' | 'cooking' | 'done' | 'picked_up' | 'expired';
export type StaffRole = 'kasir' | 'dapur' | 'admin' | 'super_admin';

export type Employee = {
    id: string;
    name: string;
    role: StaffRole;
    employee_code: string | null;
    must_change_pin: boolean;
    branch: { id: string; code: string; name: string } | null;
    company: { name: string; slug: string; logo_url: string | null; primary_color: string | null };
};

export type Branch = { id: string; code: string; name: string; address: string | null; is_active: boolean };

export type Category = { id: number; name: string };

export type OrderItem = {
    menu_id: number;
    name: string;
    qty: number;
    unit_price: number;
    spice_level: number | null;
    note: string | null;
};

export type StaffOrderSummary = {
    code: string;
    customer_name: string;
    order_type: OrderType;
    status: OrderStatus;
    scanned_at: string | null;
    done_at: string | null;
};

export type StaffOrder = StaffOrderSummary &
{
    total: number;
    items: OrderItem[]
    payment_method?: 'cashier' | 'qris' | 'va';
    requires_payment?: boolean; 
    amount_due?: number;
};

export type KitchenCard = {
    code: string;
    order_type: OrderType;
    scanned_at: string;
    items: OrderItem[];
};

export type CashierBoard = { cooking: StaffOrderSummary[]; done: StaffOrderSummary[] };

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

export type StockRow = { menu_id: number; name: string; stock: number; sold: number; remaining: number };

export type RevenuePeriod = 'daily' | 'weekly' | 'monthly';
export type RevenueReport = {
    summary: { total_revenue: number; total_orders: number };
    series: { label: string; revenue: number; orders: number }[];
};

export type ActivityLog = {
    id: number;
    employee: { name: string; employee_code: string | null } | null;
    role: StaffRole;
    action: string;
    target: string | null;
    detail: Record<string, unknown> | null;
    created_at: string;
};

export type PageMeta = { current_page: number; per_page: number; total: number; last_page: number };
