import type { StaffOrder } from "../lib/types";
import { formatRupiah } from "../lib/format";

export default function OrderDetailModal({
  order,
  onClose,
}: {
  order: StaffOrder;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <section className="modal">
        <button type="button" className="modal-close" onClick={onClose}>
          ×
        </button>
        <h2>{order.code}</h2>
        <p>{order.customer_name}</p>
        {order.items.map((item) => (
          <div className="detail-row" key={item.menu_id}>
            <span>
              {item.qty}× {item.name}
            </span>
            <strong>{formatRupiah(item.qty * item.unit_price)}</strong>
          </div>
        ))}
        <div className="detail-total">
          <span>Total</span>
          <strong>{formatRupiah(order.total)}</strong>
        </div>
      </section>
    </div>
  );
}
