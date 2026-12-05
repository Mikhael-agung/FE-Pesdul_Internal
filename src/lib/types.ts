export type OrderType = 'dine_in' | 'takeaway';
export type OrderStatus = 'pending_payment' | 'paid' | 'cooking' | 'done' | 'picked_up' | 'expired';
export type StaffRole = 'kasir' | 'dapur' | 'admin';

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
    payment_method?: 'cash' | 'qris' | 'va';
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
    has_photo: boolean;
};

export type StockRow = { menu_id: number; name: string; stock: number; sold: number; remaining: number };

export type RevenuePeriod = 'daily' | 'weekly' | 'monthly';
export type RevenueReport = {
    summary: { total_revenue: number; total_orders: number };
    series: { label: string; revenue: number; orders: number }[];
};

export type ActivityAction =
    | 'login_pin'
    | 'scan'
    | 'complete'
    | 'pickup'
    | 'update_stock'
    | 'update_menu'
    | 'update_category'
    | 'update_dine_in_full';

export type ActivityLog = {
    id: number;
    role: StaffRole;
    action: ActivityAction;
    target: string | null;
    detail: Record<string, unknown> | null;
    created_at: string;
};

export type PageMeta = { current_page: number; per_page: number; total: number; last_page: number };
