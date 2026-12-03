export type StaffRole = "kasir" | "dapur" | "admin";

export interface OrderItem {
  menu_id: number;
  name: string;
  qty: number;
  unit_price: number;
  spice_level?: number;
  note?: string;
}

export interface StaffOrder {
  code: string;
  customer_name?: string;
  order_type: "dine_in" | "takeaway";
  status: string;
  scanned_at: string | null;
  done_at: string | null;
  total: number;
  items: OrderItem[];
}
