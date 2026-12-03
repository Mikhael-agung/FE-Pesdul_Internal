import AdminShell from "../../components/AdminShell";
import { Card, EmptyState } from "../../components/ui";

export default function Menus() {
  return (
    <AdminShell title="Menu">
      <Card>
        <h2>Daftar menu</h2>
        <EmptyState>Belum ada menu yang ditambahkan.</EmptyState>
      </Card>
    </AdminShell>
  );
}
