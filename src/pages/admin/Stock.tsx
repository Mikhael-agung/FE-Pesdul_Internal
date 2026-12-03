import { useState } from "react";
import AdminShell from "../../components/AdminShell";
import { Card } from "../../components/ui";
import { api, unwrap } from "../../lib/api";
import { useStaffOrders } from "../../hooks/useStaffOrders";

interface StockItem {
  menu_id: number;
  name: string;
  stock: number;
  sold: number;
  remaining: number;
}

export default function Stock() {
  const { data, refresh } = useStaffOrders<StockItem[]>("/internal/stocks");
  const [values, setValues] = useState<Record<number, number>>({});
  const getValue = (item: StockItem) => values[item.menu_id] ?? item.stock;
  const save = async () => {
    await api.put(
      "/internal/stocks",
      Object.entries(values).map(([menu_id, stock]) => ({
        menu_id: Number(menu_id),
        stock,
      })),
    );
    setValues({});
    await refresh();
  };
  return (
    <AdminShell title="Stok">
      <Card>
        <h2>Kelola stok</h2>
        {data?.map((item) => {
          const value = getValue(item);
          const invalid = value < item.sold;
          return (
            <div className="stock-row" key={item.menu_id}>
              <div>
                <strong>{item.name}</strong>
                <p>
                  Terjual: {item.sold} · Sisa: {item.remaining}
                </p>
              </div>
              <label>
                <span className="sr-only">Stok {item.name}</span>
                <input
                  aria-label={`Stok ${item.name}`}
                  type="number"
                  value={value}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [item.menu_id]: Number(e.target.value),
                    }))
                  }
                />
              </label>
              {invalid && (
                <p className="error-text">
                  Stok tidak boleh kurang dari terjual.
                </p>
              )}
            </div>
          );
        })}
        <button
          type="button"
          className="primary"
          disabled={Object.entries(values).some(
            ([id, value]) =>
              value < (data?.find((x) => x.menu_id === Number(id))?.sold ?? 0),
          )}
          onClick={save}
        >
          Simpan
        </button>
      </Card>
    </AdminShell>
  );
}
