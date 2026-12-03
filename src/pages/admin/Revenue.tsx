import AdminShell from "../../components/AdminShell";
import { EmptyState } from "../../components/ui";
import { useStaffOrders } from "../../hooks/useStaffOrders";

export default function Revenue() {
  const { data } = useStaffOrders<{
    summary: { total_revenue: number; total_orders: number };
    series: unknown[];
  }>("/internal/reports/revenue");
  return (
    <AdminShell title="Ringkasan">
      <div className="metrics">
        <section className="metric">
          <span>Total pendapatan</span>
          <strong>
            Rp {data?.summary.total_revenue.toLocaleString("id-ID") || 0}
          </strong>
        </section>
        <section className="metric">
          <span>Total pesanan</span>
          <strong>{data?.summary.total_orders || 0}</strong>
        </section>
      </div>
      {!data?.series.length && (
        <EmptyState>Belum ada data pada periode ini.</EmptyState>
      )}
    </AdminShell>
  );
}
