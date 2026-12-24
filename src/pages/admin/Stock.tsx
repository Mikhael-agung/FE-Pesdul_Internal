import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError, parseError } from '../../lib/api';
import type { StockRow } from '../../lib/types';
import { Alert, buttonGhost, buttonPrimary, ErrorBox, Icon, inputClass, Loading, Toggle } from '../../components/ui';

function DineInFull() {
  const queryClient = useQueryClient();
  const settingQuery = useQuery({
    queryKey: ['dine-in-full'],
    queryFn: async () => (await api.get('/internal/settings/dine-in-full')).data.data as { enabled: boolean },
  });
  const toggleMutation = useMutation({
    mutationFn: async (enabled: boolean) => (await api.put('/internal/settings/dine-in-full', { enabled })).data.data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dine-in-full'] }),
  });
  const on = settingQuery.data?.enabled ?? false;
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface-container-lowest p-4">
      <div>
        <p className="font-headline font-bold">Makan di tempat penuh</p>
        <p className="text-xs text-on-surface-variant">
          Aktif: konsumen hanya bisa memilih takeaway. Pesanan makan di tempat yang sudah ada tetap berlaku.
        </p>
        {toggleMutation.isError && <p className="mt-1 text-xs text-error">{friendlyError(toggleMutation.error)}</p>}
      </div>
      <Toggle label="Makan di tempat penuh" checked={on} disabled={settingQuery.isLoading || toggleMutation.isPending} onChange={(isEnabled) => toggleMutation.mutate(isEnabled)} />
    </div>
  );
}

export default function Stock() {
  const queryClient = useQueryClient();
  const stockQuery = useQuery({
    queryKey: ['stocks'],
    queryFn: async () => (await api.get('/internal/stocks')).data.data as StockRow[],
  });
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [errorMessage, setErrorMessage] = useState('');
  const [saved, setSaved] = useState(false);

  const rows = stockQuery.data ?? [];
  const stockText = (row: StockRow) => draft[row.menu_id] ?? String(row.stock);
  const changed = rows.filter((row) => draft[row.menu_id] !== undefined && draft[row.menu_id] !== String(row.stock));

  const invalid = (row: StockRow) => {
    const typed = stockText(row);
    if (!/^\d+$/.test(typed)) return 'Isi angka bulat, tidak negatif.';
    if (Number(typed) < row.sold + row.held) return `Minimal ${row.sold + row.held} (terjual ${row.sold} + ditahan ${row.held}).`;
    return '';
  };

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.put('/internal/stocks', {
          items: changed.map((row) => ({ menu_id: row.menu_id, stock: Number(stockText(row)) })),
        })
      ).data.data as StockRow[],
    onSuccess: (savedRows) => {
      queryClient.setQueryData(['stocks'], savedRows);
      setDraft({});
      setErrorMessage('');
      setRowErrors({});
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
    onError: (error) => {
      setSaved(false);
      const parsedError = parseError(error);
      const per: Record<number, string> = {};
      const rest: string[] = [];
      Object.entries(parsedError.errors ?? {}).forEach(([field, messages]) => {
        // "items.N.stock" dari validasi (urutan kiriman), "menu_ID" dari STOCK_BELOW_SOLD
        const index = field.match(/^items\.(\d+)/)?.[1];
        const id = index !== undefined ? changed[Number(index)]?.menu_id : Number(field.replace('menu_', ''));
        if (id && rows.some((row) => row.menu_id === id)) per[id] = messages[0];
        else rest.push(messages[0]);
      });
      setRowErrors(per);
      setErrorMessage(rest.length ? rest.join(' ') : Object.keys(per).length ? '' : friendlyError(error));
    },
  });

  const hasInvalid = changed.some((row) => invalid(row));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">Stok Hari Ini</h1>
        <button onClick={() => stockQuery.refetch()} className={buttonGhost}>
          <Icon name="refresh" />
          Perbarui
        </button>
      </div>

      <DineInFull />

      {stockQuery.isLoading && <Loading />}
      {stockQuery.isError && <ErrorBox onRetry={() => stockQuery.refetch()} />}
      {errorMessage && <Alert>{errorMessage}</Alert>}

      {stockQuery.isSuccess && (
        <>
          <p className="text-xs text-on-surface-variant">Ditahan = pesanan QRIS yang belum dibayar. Dilepas lagi kalau tidak jadi dibayar.</p>
          <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest">
            <table className="w-full text-left text-sm">
              <thead className="text-sm text-on-surface-variant">
                <tr>
                  <th className="px-4 py-3">Menu</th>
                  <th className="px-4 py-3">Stok</th>
                  <th className="px-4 py-3 text-right">Terjual</th>
                  <th className="px-4 py-3 text-right">Ditahan</th>
                  <th className="px-4 py-3 text-right">Sisa</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const rowError = rowErrors[row.menu_id] || (draft[row.menu_id] !== undefined ? invalid(row) : '');
                  const newStock = /^\d+$/.test(stockText(row)) ? Number(stockText(row)) : row.stock;
                  const remaining = Math.max(0, newStock - row.sold - row.held);
                  return (
                    <tr key={row.menu_id} className="border-t border-surface-container-high align-top">
                      <td className="px-4 py-3 font-semibold">{row.name}</td>
                      <td className="px-4 py-2">
                        <input
                          inputMode="numeric"
                          aria-label={`Stok ${row.name}`}
                          value={stockText(row)}
                          onChange={(event) => setDraft((current) => ({ ...current, [row.menu_id]: event.target.value.trim() }))}
                          className={`${inputClass} max-w-28 ${rowError ? 'ring-2 ring-error' : ''}`}
                        />
                        {rowError && <p className="mt-1 max-w-48 text-xs text-error">{rowError}</p>}
                      </td>
                      <td className="px-4 py-3 text-right">{row.sold}</td>
                      <td className="px-4 py-3 text-right">{row.held}</td>
                      <td className="px-4 py-3 text-right">
                        {remaining === 0 ? <span className="rounded bg-error-container px-2 py-1 text-xs font-bold text-on-error-container">Habis</span> : remaining}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-end gap-3">
            {saved && <span className="text-sm font-semibold text-ready">Tersimpan</span>}
            <button onClick={() => save.mutate()} disabled={changed.length === 0 || hasInvalid || save.isPending} className={buttonPrimary}>
              {save.isPending ? 'Menyimpan...' : `Simpan${changed.length ? ` (${changed.length})` : ''}`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
