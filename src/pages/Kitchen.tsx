import { api } from "../lib/api";
import type { StaffOrder } from "../lib/types";
import StaffShell from "../components/StaffShell";
import { Card, EmptyState } from "../components/ui";
import { useStaffOrders } from "../hooks/useStaffOrders";

export default function Kitchen() {
  const { data, refresh } = useStaffOrders<
    Array<Omit<StaffOrder, "customer_name" | "status" | "done_at" | "total">>
  >("/internal/kitchen/queue");
  const complete = async (code: string) => {
    await api.post(`/internal/orders/${code}/complete`);
    await refresh();
  };
  return (
    <StaffShell title="Dapur" role="Dapur">
      {!data?.length ? (
        <EmptyState>Tidak ada pesanan.</EmptyState>
      ) : (
        <div className="kitchen-grid">
          {data.map((order) => (
            <Card key={order.code} className="kitchen-card">
              <div data-testid="kitchen-card">
                <header>
                  <strong>{order.code}</strong>
                  <span>
                    {order.order_type === "dine_in" ? "Dine-in" : "Takeaway"}
                  </span>
                </header>
                {order.items.map((item, i) => (
                  <div className="kitchen-item" key={i}>
                    <strong>
                      {item.qty}× {item.name}
                    </strong>
                    {item.spice_level ? (
                      <span>Level {item.spice_level}</span>
                    ) : null}
                    {item.note && <em>{item.note}</em>}
                  </div>
                ))}
                <button
                  type="button"
                  className="primary"
                  onClick={() => complete(order.code)}
                >
                  Selesai
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </StaffShell>
  );
}
