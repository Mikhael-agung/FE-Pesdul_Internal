import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError, parseError } from '../../lib/api';
import type { StockRow } from '../../lib/types';
import { Alert, btnGhost, btnPrimary, ErrorBox, Icon, inputCls, Loading, Toggle } from '../../components/ui';

function DineInFull() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['dine-in-full'],
    queryFn: async () => (await api.get('/internal/settings/dine-in-full')).data.data as { enabled: boolean },
  });
  const m = useMutation({
    mutationFn: async (enabled: boolean) => (await api.put('/internal/settings/dine-in-full', { enabled })).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dine-in-full'] }),
  });
  const on = q.data?.enabled ?? false;
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface-container-lowest p-4 shadow-sm">
      <div>
        <p className="font-headline font-bold">Makan di tempat penuh</p>
        <p className="text-xs text-on-surface-variant">
          Aktif: konsumen hanya bisa memilih takeaway. Pesanan makan di tempat yang sudah ada tetap berlaku.
        </p>
        {m.isError && <p className="mt-1 text-xs text-error">{friendlyError(m.error)}</p>}
      </div>
      <Toggle label="Makan di tempat penuh" checked={on} disabled={q.isLoading || m.isPending} onChange={(v) => m.mutate(v)} />
    </div>
  );
}

export default function Stock() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['stocks'],
    queryFn: async () => (await api.get('/internal/stocks')).data.data as StockRow[],
  });
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [rowErr, setRowErr] = useState<Record<number, string>>({});
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);

  const rows = q.data ?? [];
  const val = (r: StockRow) => draft[r.menu_id] ?? String(r.stock);
  const changed = rows.filter((r) => draft[r.menu_id] !== undefined && draft[r.menu_id] !== String(r.stock));

  const invalid = (r: StockRow) => {
    const v = val(r);
    if (!/^\d+$/.test(v)) return 'Isi angka bulat, tidak negatif.';
    if (Number(v) < r.sold) return `Tidak boleh kurang dari terjual (${r.sold}).`;
    return '';
  };

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.put('/internal/stocks', {
          items: changed.map((r) => ({ menu_id: r.menu_id, stock: Number(val(r)) })),
        })
      ).data.data as StockRow[],
    onSuccess: (d) => {
      qc.setQueryData(['stocks'], d);
      setDraft({});
      setErr('');
      setRowErr({});
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
    onError: (e) => {
      setSaved(false);
      const p = parseError(e);
      const per: Record<number, string> = {};
      const rest: string[] = [];
      Object.entries(p.errors ?? {}).forEach(([k, v]) => {
        // kunci bisa "items.N.stock" (indeks) atau menu_id; backend belum menetapkan formatnya
        const m = k.match(/items\.(\d+)/);
        const idx = m ? Number(m[1]) : NaN;
        const id = !isNaN(idx) ? changed[idx]?.menu_id : Number(k);
        if (id && rows.some((r) => r.menu_id === id)) per[id] = v[0];
        else rest.push(v[0]);
      });
      setRowErr(per);
      setErr(rest.length ? rest.join(' ') : Object.keys(per).length ? '' : friendlyError(e));
    },
  });

  const hasInvalid = changed.some((r) => invalid(r));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-headline text-xl font-extrabold">Stok Hari Ini</h1>
        <button onClick={() => q.refetch()} className={btnGhost}>
          <Icon name="refresh" />
          Perbarui
        </button>
      </div>

      <DineInFull />

      {q.isLoading && <Loading />}
      {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
      {err && <Alert>{err}</Alert>}

      {q.isSuccess && (
        <>
          <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-on-surface-variant">
                <tr>
                  <th className="px-4 py-3">Menu</th>
                  <th className="px-4 py-3">Stok</th>
                  <th className="px-4 py-3 text-right">Terjual</th>
                  <th className="px-4 py-3 text-right">Sisa</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const e = rowErr[r.menu_id] || (draft[r.menu_id] !== undefined ? invalid(r) : '');
                  const newStock = /^\d+$/.test(val(r)) ? Number(val(r)) : r.stock;
                  const remaining = Math.max(0, newStock - r.sold);
                  return (
                    <tr key={r.menu_id} className="border-t border-surface-container-high align-top">
                      <td className="px-4 py-3 font-semibold">{r.name}</td>
                      <td className="px-4 py-2">
                        <input
                          inputMode="numeric"
                          aria-label={`Stok ${r.name}`}
                          value={val(r)}
                          onChange={(ev) => setDraft((d) => ({ ...d, [r.menu_id]: ev.target.value.trim() }))}
                          className={`${inputCls} w-28 ${e ? 'ring-2 ring-error' : ''}`}
                        />
                        {e && <p className="mt-1 max-w-48 text-xs text-error">{e}</p>}
                      </td>
                      <td className="px-4 py-3 text-right">{r.sold}</td>
                      <td className="px-4 py-3 text-right">
                        {remaining === 0 ? <span className="rounded-full bg-error-container px-2 py-0.5 text-xs font-bold text-on-error-container">Habis</span> : remaining}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-end gap-3">
            {saved && <span className="text-sm font-semibold text-green-700">Tersimpan</span>}
            <button onClick={() => save.mutate()} disabled={changed.length === 0 || hasInvalid || save.isPending} className={btnPrimary}>
              {save.isPending ? 'Menyimpan...' : `Simpan${changed.length ? ` (${changed.length})` : ''}`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
