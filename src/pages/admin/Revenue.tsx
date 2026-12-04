import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, friendlyError } from '../../lib/api';
import { rupiah } from '../../lib/format';
import type { RevenuePeriod, RevenueReport } from '../../lib/types';
import { Alert, btnGhost, Empty, Icon, inputCls, Loading } from '../../components/ui';

const PERIODS: { id: RevenuePeriod; label: string }[] = [
  { id: 'daily', label: 'Harian' },
  { id: 'weekly', label: 'Mingguan' },
  { id: 'monthly', label: 'Bulanan' },
];

function Chart({ series }: { series: RevenueReport['series'] }) {
  const W = 720;
  const H = 240;
  const pad = { l: 8, r: 8, t: 12, b: 28 };
  const max = Math.max(1, ...series.map((s) => s.revenue));
  const bw = (W - pad.l - pad.r) / series.length;
  const every = Math.ceil(series.length / 8);
  const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} jt` : n >= 1000 ? `${Math.round(n / 1000)} rb` : String(n));

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[480px] w-full" role="img" aria-label="Grafik pendapatan">
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const y = pad.t + (H - pad.t - pad.b) * (1 - f);
          return (
            <g key={f}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="var(--color-surface-container-high)" />
              <text x={W - pad.r} y={y - 3} textAnchor="end" fontSize="10" fill="var(--color-outline)">
                {compact(max * f)}
              </text>
            </g>
          );
        })}
        {series.map((s, i) => {
          const h = ((H - pad.t - pad.b) * s.revenue) / max;
          const x = pad.l + i * bw;
          return (
            <g key={s.label}>
              <rect x={x + bw * 0.15} y={H - pad.b - h} width={bw * 0.7} height={h} rx={3} fill="var(--color-primary-container)">
                <title>{`${s.label}: ${rupiah(s.revenue)} (${s.orders} pesanan)`}</title>
              </rect>
              {i % every === 0 && (
                <text x={x + bw / 2} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--color-on-surface-variant)">
                  {s.label.length > 10 ? s.label.slice(5) : s.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function Revenue() {
  const [period, setPeriod] = useState<RevenuePeriod>('daily');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const q = useQuery({
    queryKey: ['revenue', period, from, to],
    queryFn: async () =>
      (await api.get('/internal/reports/revenue', { params: { period, from: from || undefined, to: to || undefined } })).data.data as RevenueReport,
  });

  const d = q.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-headline text-xl font-extrabold">Laporan Pendapatan</h1>
        <button onClick={() => q.refetch()} className={btnGhost}>
          <Icon name="refresh" />
          Perbarui
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex rounded-xl bg-surface-container-high p-1" role="tablist">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`rounded-lg px-4 py-2 text-sm ${period === p.id ? 'bg-surface-container-lowest font-bold text-primary shadow-sm' : 'font-semibold text-on-surface-variant'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Dari
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} w-40`} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Sampai
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${inputCls} w-40`} />
        </label>
        {(from || to) && (
          <button
            onClick={() => {
              setFrom('');
              setTo('');
            }}
            className={btnGhost}
          >
            Reset
          </button>
        )}
      </div>

      {q.isLoading && <Loading />}
      {q.isError && <Alert>{friendlyError(q.error)}</Alert>}

      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-surface-container-lowest p-4 shadow-sm">
              <p className="text-xs font-semibold text-on-surface-variant">Total pendapatan</p>
              <p data-testid="total-revenue" className="font-headline text-2xl font-extrabold text-primary">
                {rupiah(d.summary.total_revenue)}
              </p>
            </div>
            <div className="rounded-2xl bg-surface-container-lowest p-4 shadow-sm">
              <p className="text-xs font-semibold text-on-surface-variant">Jumlah pesanan</p>
              <p className="font-headline text-2xl font-extrabold">{d.summary.total_orders}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-surface-container-lowest p-4 shadow-sm">
            {d.series.length === 0 ? <Empty icon="bar_chart" text="Belum ada data pada periode ini." /> : <Chart series={d.series} />}
          </div>

          {d.series.length > 0 && (
            <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">Periode</th>
                    <th className="px-4 py-3 text-right">Pesanan</th>
                    <th className="px-4 py-3 text-right">Pendapatan</th>
                  </tr>
                </thead>
                <tbody>
                  {[...d.series].reverse().map((s) => (
                    <tr key={s.label} className="border-t border-surface-container-high">
                      <td className="px-4 py-2.5 font-semibold">{s.label}</td>
                      <td className="px-4 py-2.5 text-right">{s.orders}</td>
                      <td className="px-4 py-2.5 text-right">{rupiah(s.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
