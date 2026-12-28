import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError, parseError } from '../../lib/api';
import { useLowStock } from '../../hooks/useLowStock';
import { rangeLabel } from '../../lib/report';
import { matchesSearch } from '../../lib/search';
import type { LastStock, StockRow } from '../../lib/types';
import { MenuSearch } from '../../components/MenuSearch';
import { OrderingControl } from '../../components/OrderingControl';
import { Alert, buttonGhost, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, Toggle } from '../../components/ui';
import { text } from '../../lib/language';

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
        <p className="font-headline font-bold">{text.stock.dineInFull}</p>
        <p className="text-xs text-on-surface-variant">
          {text.stock.dineInFullHint}
        </p>
        {toggleMutation.isError && <p className="mt-1 text-xs text-error">{friendlyError(toggleMutation.error)}</p>}
      </div>
      <Toggle label={text.stock.dineInFull} checked={on} disabled={settingQuery.isLoading || toggleMutation.isPending} onChange={(isEnabled) => toggleMutation.mutate(isEnabled)} />
    </div>
  );
}

function LowStockLimit({ threshold }: { threshold: number }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? String(threshold);
  const save = useMutation({
    mutationFn: async () => api.put('/internal/settings/low-stock', { threshold: Number(value) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['low-stock'] });
      setDraft(null);
    },
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl bg-surface-container-lowest p-4"
    >
      <div className="min-w-0 flex-1 basis-64">
        <label htmlFor="low-stock-limit" className="font-headline font-bold">
          {text.stock.lowLimit}
        </label>
        <p className="text-sm text-on-surface-variant">{text.stock.lowLimitHint}</p>
        {save.isError && <p className="mt-1 text-sm text-error">{friendlyError(save.error)}</p>}
      </div>
      <div className="flex gap-2">
        <input id="low-stock-limit" inputMode="numeric" value={value} onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))} maxLength={4} className={`${inputClass} max-w-20`} />
        <button type="submit" disabled={!value || Number(value) === threshold || save.isPending} className={buttonGhost}>
          {text.stock.changeLimit}
        </button>
      </div>
    </form>
  );
}

function BulkFill({ count, isFiltered, onFill, onCopyLast }: { count: number; isFiltered: boolean; onFill: (amount: number) => void; onCopyLast: (last: LastStock) => void }) {
  const [amount, setAmount] = useState('');
  const copyLast = useMutation({
    mutationFn: async () => (await api.get('/internal/stocks/last')).data.data as LastStock,
    onSuccess: onCopyLast,
  });
  return (
    <section aria-label={text.stock.fillAll} className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-4">
      <div>
        <h2 className="font-headline font-bold">{text.stock.fillAll}</h2>
        <p className="text-sm text-on-surface-variant">{isFiltered ? text.stock.fillShownHint : text.stock.fillAllHint}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onFill(Number(amount));
          }}
          className="flex gap-2"
        >
          <input inputMode="numeric" aria-label={text.stock.amountForAll} placeholder={text.stock.amount} value={amount} onChange={(event) => setAmount(event.target.value.replace(/\D/g, ''))} maxLength={4} className={`${inputClass} max-w-28`} />
          <button type="submit" disabled={!amount || count === 0} className={buttonGhost}>
            {text.stock.fillCount(count)}
          </button>
        </form>
        <button type="button" onClick={() => copyLast.mutate()} disabled={count === 0 || copyLast.isPending} className={buttonGhost}>
          <Icon name="history" />
          {text.stock.copyLast}
        </button>
      </div>
      {copyLast.isError && <Alert>{friendlyError(copyLast.error)}</Alert>}
    </section>
  );
}

export default function Stock() {
  const queryClient = useQueryClient();
  const stockQuery = useQuery({
    queryKey: ['stocks'],
    queryFn: async () => (await api.get('/internal/stocks')).data.data as StockRow[],
  });
  const threshold = useLowStock()[0]?.threshold;
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [errorMessage, setErrorMessage] = useState('');
  const [saved, setSaved] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');

  const rows = stockQuery.data ?? [];
  const stockText = (row: StockRow) => draft[row.menu_id] ?? String(row.stock);
  const changed = rows.filter((row) => draft[row.menu_id] !== undefined && draft[row.menu_id] !== String(row.stock));

  const invalid = (row: StockRow) => {
    const typed = stockText(row);
    if (!/^\d+$/.test(typed)) return text.stock.wholeNumber;
    if (Number(typed) < row.sold + row.held) return text.stock.minimum(row.sold + row.held, row.sold, row.held);
    return '';
  };

  const errorOf = (row: StockRow) => rowErrors[row.menu_id] || (draft[row.menu_id] !== undefined ? invalid(row) : '');
  const shown = rows.filter((row) => matchesSearch(row.name, search));
  const hiddenErrors = rows.filter((row) => !shown.includes(row) && errorOf(row)).map((row) => row.name);

  const discard = () => {
    setDraft({});
    setRowErrors({});
    setErrorMessage('');
    setNotice('');
  };

  /** Hanya mengisi kolomnya, belum disimpan. Stok tidak boleh kurang dari yang sudah terjual, jadi yang kurang dinaikkan. */
  const fill = (amounts: { row: StockRow; amount: number }[], message: string) => {
    const raisedCount = amounts.filter(({ row, amount }) => amount < row.sold + row.held).length;
    setDraft((current) => ({ ...current, ...Object.fromEntries(amounts.map(({ row, amount }) => [row.menu_id, String(Math.max(amount, row.sold + row.held))])) }));
    setRowErrors({});
    setErrorMessage('');
    setNotice(`${message}${raisedCount ? text.stock.raised(raisedCount) : ''}`);
  };
  const fillShown = (amount: number) => fill(shown.map((row) => ({ row, amount })), text.stock.filled(shown.length, amount));
  const copyLast = ({ date, items }: LastStock) => {
    if (!date) return setNotice(text.stock.noPrevious);
    const lastAmounts = new Map(items.map((item) => [item.menu_id, item.stock]));
    const amounts = shown.flatMap((row) => (lastAmounts.has(row.menu_id) ? [{ row, amount: lastAmounts.get(row.menu_id)! }] : []));
    const missingCount = shown.length - amounts.length;
    fill(amounts, `${text.stock.sameAs(amounts.length, rangeLabel({ from: date, to: date }))}${missingCount ? text.stock.missing(missingCount) : ''}`);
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
      queryClient.invalidateQueries({ queryKey: ['low-stock'] });
      discard();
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
        <h1 className="call-name text-4xl">{text.stock.today}</h1>
        <button onClick={() => stockQuery.refetch()} className={buttonGhost}>
          <Icon name="refresh" />
          {text.common.refresh}
        </button>
      </div>

      <OrderingControl editHours />
      <DineInFull />
      {threshold !== undefined && <LowStockLimit threshold={threshold} />}

      {stockQuery.isLoading && <Loading />}
      {stockQuery.isError && <ErrorBox onRetry={() => stockQuery.refetch()} />}
      {errorMessage && <Alert>{errorMessage}</Alert>}

      {stockQuery.isSuccess && (
        <>
          <BulkFill count={shown.length} isFiltered={shown.length < rows.length} onFill={fillShown} onCopyLast={copyLast} />
          <p role="status" className="text-sm font-semibold empty:hidden">
            {notice}
          </p>
          <MenuSearch value={search} onChange={setSearch} />
          {hiddenErrors.length > 0 && <Alert>{text.stock.hiddenErrors(hiddenErrors.join(', '))}</Alert>}
          <p className="text-xs text-on-surface-variant">{text.stock.heldHint}</p>
          <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest">
            <table className="w-full text-left text-sm">
              <thead className="text-sm text-on-surface-variant">
                <tr>
                  <th className="px-2 py-3 sm:px-4">{text.common.menu}</th>
                  <th className="px-2 py-3 sm:px-4">{text.common.stock}</th>
                  <th className="px-2 py-3 sm:px-4 text-right">{text.stock.sold}</th>
                  <th className="px-2 py-3 sm:px-4 text-right">{text.stock.held}</th>
                  <th className="px-2 py-3 sm:px-4 text-right">{text.stock.left}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const rowError = errorOf(row);
                  const newStock = /^\d+$/.test(stockText(row)) ? Number(stockText(row)) : row.stock;
                  const remaining = Math.max(0, newStock - row.sold - row.held);
                  return (
                    <tr key={row.menu_id} className="border-t border-surface-container-high align-top">
                      <td className="px-2 py-3 sm:px-4 font-semibold">{row.name}</td>
                      <td className="px-2 py-2 sm:px-4">
                        <input
                          inputMode="numeric"
                          aria-label={text.stock.stockOf(row.name)}
                          value={stockText(row)}
                          onChange={(event) => setDraft((current) => ({ ...current, [row.menu_id]: event.target.value.trim() }))}
                          className={`${inputClass} min-w-20 max-w-28 ${rowError ? 'ring-2 ring-error' : ''}`}
                        />
                        {rowError && <p className="mt-1 max-w-48 text-xs text-error">{rowError}</p>}
                      </td>
                      <td className="px-2 py-3 sm:px-4 text-right">{row.sold}</td>
                      <td className="px-2 py-3 sm:px-4 text-right">{row.held}</td>
                      <td className="px-2 py-3 sm:px-4 text-right">
                        {remaining === 0 ? (
                          <span className="rounded bg-error-container px-2 py-1 text-xs font-bold text-on-error-container">{text.common.soldOut}</span>
                        ) : (
                          <span className={threshold !== undefined && remaining <= threshold ? 'rounded bg-late px-2 py-1 font-bold text-on-late' : ''}>{remaining}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {shown.length === 0 && (rows.length ? <Empty icon="search_off" text={text.common.menuNotFound} /> : <Empty icon="restaurant_menu" text={text.menu.none} />)}
          </div>
          {/* Menempel di bawah layar, supaya tidak perlu menggulir melewati semua menu untuk menyimpan. */}
          <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-3 border-t border-surface-container-high bg-canvas px-4 py-3 md:-mx-8 md:px-8">
            {saved && <span className="text-sm font-semibold text-ready">{text.common.saved}</span>}
            {changed.length > 0 && (
              <>
                <span className="text-sm text-on-surface-variant">{text.stock.unsaved(changed.length)}</span>
                <button onClick={discard} disabled={save.isPending} className={buttonGhost}>
                  {text.stock.discard}
                </button>
              </>
            )}
            <button onClick={() => save.mutate()} disabled={changed.length === 0 || hasInvalid || save.isPending} className={buttonPrimary}>
              {save.isPending ? text.common.saving : text.common.save}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
