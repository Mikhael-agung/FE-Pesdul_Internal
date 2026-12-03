import { useState } from "react";
import { api, unwrap } from "../lib/api";
import type { StaffOrder } from "../lib/types";
import { formatRupiah } from "../lib/format";
import StaffShell from "../components/StaffShell";
import { Badge, Card, EmptyState } from "../components/ui";
import { useStaffOrders } from "../hooks/useStaffOrders";

export default function CashierBoard() {
  const { data, refresh } = useStaffOrders<{
    cooking: StaffOrder[];
    done: StaffOrder[];
  }>("/internal/cashier/board");
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<StaffOrder | null>(null);
  const [success, setSuccess] = useState(false);

  const lookup = async () => {
    setPreview(null);
    setSuccess(false);
    try {
      setPreview(
        unwrap(
          await api.get("/internal/orders/lookup", {
            params: { code: code.trim() },
          }),
        ),
      );
    } catch {
      setPreview(null);
    }
  };

  const confirm = async () => {
    if (!preview) return;
    await api.post("/internal/orders/scan", { code: preview.code });
    setSuccess(true);
    await refresh();
  };

  const pickup = async (order: StaffOrder) => {
    await api.post(`/internal/orders/${order.code}/pickup`);
    await refresh();
  };

  return (
    <StaffShell title="Kasir" role="Kasir">
      <div className="cashier-actions">
        <Card>
          <h2>Proses pesanan</h2>
          <label htmlFor="manual-code">Kode pesanan manual</label>
          <div className="lookup-row">
            <input
              id="manual-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="PSD-..."
            />
            <button type="button" onClick={lookup}>
              Cari
            </button>
          </div>
          {preview && (
            <div className="scan-preview" data-testid="scan-preview">
              <strong>{preview.customer_name}</strong>
              <p>
                {preview.order_type === "takeaway" ? "Takeaway" : "Dine-in"}
              </p>
              {preview.items.map((item, i) => (
                <p key={i}>
                  {item.name} × {item.qty}
                  {item.note ? ` — ${item.note}` : ""}
                  {item.spice_level ? ` — Level ${item.spice_level}` : ""}
                </p>
              ))}
              <button className="primary" type="button" onClick={confirm}>
                Konfirmasi masuk dapur
              </button>
            </div>
          )}
          {success && (
            <div className="success-box" data-testid="scan-success">
              Pesanan berhasil dimasukkan ke dapur.
            </div>
          )}
        </Card>
      </div>

      <div className="board-grid">
        <section>
          <h2>Sedang dimasak</h2>
          {data?.cooking.length ? (
            data.cooking.map((order) => (
              <Card key={order.code} className="board-card">
                <div data-testid="board-card">
                  <strong>{order.code}</strong>
                  <Badge tone="orange">Dimasak</Badge>
                  {order.items.map((item, i) => (
                    <p key={i}>
                      {item.qty}× {item.name}
                    </p>
                  ))}
                </div>
              </Card>
            ))
          ) : (
            <EmptyState>Belum ada pesanan yang dimasak.</EmptyState>
          )}
        </section>
        <section>
          <h2>Selesai</h2>
          {data?.done.length ? (
            data.done.map((order) => (
              <Card key={order.code} className="board-card">
                <div data-testid="board-card">
                  <strong>{order.code}</strong>
                  <Badge tone="green">Selesai</Badge>
                  <p>{formatRupiah(order.total)}</p>
                  <button type="button" onClick={() => pickup(order)}>
                    Tandai Diambil
                  </button>
                </div>
              </Card>
            ))
          ) : (
            <EmptyState>Tidak ada pesanan selesai.</EmptyState>
          )}
        </section>
      </div>
    </StaffShell>
  );
}
