import { useState } from 'react';
import { keepPreviousData, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { useStaff } from '../../auth/StaffAuth';
import { useBranches } from '../../hooks/useBranches';
import { api, detailedError } from '../../lib/api';
import { rupiah } from '../../lib/format';
import { EASE_OUT, TICKET_MOVE } from '../../lib/motion';
import { daysIn, lastDays, lastMonths, lastWeeks, MAX_DAYS, previousRange, rangeLabel, toBuckets, today, weekdayAverages, type Bucket, type DateRange } from '../../lib/report';
import type { Branch, RevenuePeriod, RevenueReport } from '../../lib/types';
import { CountUp } from '../../components/CountUp';
import { RevenueChart } from '../../components/RevenueChart';
import { Alert, buttonGhost, Icon, inputClass, Loading } from '../../components/ui';

type PresetId = '7d' | '30d' | '12w' | '12m';
const PRESETS: { id: PresetId; label: string; period: RevenuePeriod; range: () => DateRange }[] = [
  { id: '7d', label: '7 hari', period: 'daily', range: () => lastDays(7) },
  { id: '30d', label: '30 hari', period: 'daily', range: () => lastDays(30) },
  { id: '12w', label: '12 minggu', period: 'weekly', range: () => lastWeeks(12) },
  { id: '12m', label: '12 bulan', period: 'monthly', range: () => lastMonths(12) },
];
const PERIOD_LABEL: Record<RevenuePeriod, string> = { daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan' };
const ROWS_SHOWN = 10;
const count = (amount: number) => amount.toLocaleString('id-ID');

/** Selalu diminta per hari; minggu dan bulan dijumlahkan di sini dari data yang sama. */
const useReport = (range: DateRange, enabled: boolean) =>
  useQuery({
    queryKey: ['revenue', range.from, range.to],
    enabled,
    placeholderData: keepPreviousData,
    // Rentang ikut disimpan, supaya data lama tidak digambar di atas tanggal yang baru dipilih.
    queryFn: async () => ({
      range,
      report: (await api.get('/internal/reports/revenue', { params: { period: 'daily', from: range.from, to: range.to } })).data.data as RevenueReport,
    }),
  });

function Delta({ now, before }: { now: number; before: number | undefined }) {
  if (!before) return null;
  const percent = Math.round(((now - before) / before) * 100);
  const tone = percent > 0 ? 'bg-[#1f7a4d] text-white' : percent < 0 ? 'bg-error text-white' : 'bg-white/15 text-white';
  return (
    <span className={`digits inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-sm font-bold ${tone}`}>
      {percent !== 0 && <Icon name={percent > 0 ? 'arrow_upward' : 'arrow_downward'} size={15} />}
      <span className="sr-only">{percent > 0 ? 'Naik' : percent < 0 ? 'Turun' : 'Tetap'} </span>
      {count(Math.abs(percent))}%
    </span>
  );
}

function BusiestDays({ days }: { days: { name: string; average: number }[] }) {
  const max = Math.max(...days.map((day) => day.average));
  const best = days.find((day) => day.average === max);
  return (
    <section className="flex flex-col rounded-2xl bg-surface-container-lowest p-5 sm:p-6">
      <h2 className="text-base font-bold">Hari paling ramai</h2>
      <p className="call-name mt-2 text-4xl">{best?.name}</p>
      <p className="mt-1.5 text-sm text-on-surface-variant">Rata-rata {rupiah(max)} per hari</p>
      <ul className="mt-5 flex flex-1 flex-col justify-between gap-2.5">
        {days.map((day, index) => (
          <li key={day.name} className="grid grid-cols-[3.75rem_minmax(0,1fr)_6rem] items-center gap-3 text-sm">
            <span className={day === best ? 'font-bold' : ''}>{day.name}</span>
            <span className="h-3 overflow-hidden rounded-full bg-surface-container">
              <motion.span
                className={`block h-full rounded-full ${day === best ? 'bg-primary-container' : 'bg-outline-variant'}`}
                style={{ width: `${max ? (day.average / max) * 100 : 0}%`, originX: 0 }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.5, delay: index * 0.04, ease: EASE_OUT }}
              />
            </span>
            <span className="digits whitespace-nowrap text-right font-semibold">{rupiah(day.average)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Saat Super Admin melihat semua cabang: pendapatan yang sama dipecah per cabang. */
function PerBranch({ range, branches }: { range: DateRange; branches: Branch[] }) {
  const queries = useQueries({
    queries: branches.map((branch) => ({
      queryKey: ['revenue', range.from, range.to, branch.code],
      queryFn: async () =>
        (await api.get('/internal/reports/revenue', { params: { period: 'daily', from: range.from, to: range.to }, headers: { 'X-Branch': branch.code } })).data.data as RevenueReport,
    })),
  });
  const failed = queries.find((query) => query.isError);
  const rows = branches
    .map((branch, index) => ({ branch, summary: queries[index].data?.summary }))
    .sort((a, b) => (b.summary?.total_revenue ?? 0) - (a.summary?.total_revenue ?? 0));
  const revenue = rows.reduce((sum, row) => sum + (row.summary?.total_revenue ?? 0), 0);
  const orders = rows.reduce((sum, row) => sum + (row.summary?.total_orders ?? 0), 0);
  const isReady = rows.every((row) => row.summary);

  return (
    <section aria-label="Pendapatan per cabang" className="rounded-2xl bg-surface-container-lowest p-5 sm:p-6">
      <h2 className="text-base font-bold">Pendapatan per cabang</h2>
      {failed && <Alert>{detailedError(failed.error)}</Alert>}
      {!failed && !isReady && <Loading />}
      {isReady && (
        <table className="digits mt-3 w-full text-left text-[15px]">
          <thead className="text-sm text-on-surface-variant">
            <tr>
              <th className="py-2 pr-3 font-semibold">Cabang</th>
              <th className="px-3 py-2 text-right font-semibold">Pesanan</th>
              <th className="py-2 pl-3 text-right font-semibold">Pendapatan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ branch, summary }) => (
              <tr key={branch.id} data-testid="branch-revenue" className="border-t border-surface-container-high">
                <td className="py-3 pr-3 font-semibold wrap-anywhere">
                  {branch.name}
                  {!branch.is_active && ' (nonaktif)'}
                  <span className="mt-1.5 block h-2 rounded-full bg-primary-container" style={{ width: `${revenue ? (summary!.total_revenue / revenue) * 100 : 0}%` }} aria-hidden />
                </td>
                <td className="px-3 py-3 text-right">{count(summary!.total_orders)}</td>
                <td className="whitespace-nowrap py-3 pl-3 text-right font-bold">{rupiah(summary!.total_revenue)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-outline-variant font-extrabold">
              <td className="py-3 pr-3">Semua cabang</td>
              <td className="px-3 py-3 text-right">{count(orders)}</td>
              <td className="whitespace-nowrap py-3 pl-3 text-right">{rupiah(revenue)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

function Breakdown({ buckets, period }: { buckets: Bucket[]; period: RevenuePeriod }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const newestFirst = [...buckets].reverse();
  const rows = isExpanded ? newestFirst : newestFirst.slice(0, ROWS_SHOWN);
  const max = Math.max(...buckets.map((bucket) => bucket.revenue));
  return (
    <section className="rounded-2xl bg-surface-container-lowest p-5 sm:p-6">
      <h2 className="text-base font-bold">Rincian {PERIOD_LABEL[period].toLowerCase()}</h2>
      <table className="digits mt-3 w-full text-left text-[15px]">
        <thead className="text-sm text-on-surface-variant">
          <tr>
            <th className="py-2 pr-3 font-semibold">Periode</th>
            <th className="hidden w-2/5 py-2 font-semibold lg:table-cell">
              <span className="sr-only">Perbandingan</span>
            </th>
            <th className="px-3 py-2 text-right font-semibold">Pesanan</th>
            <th className="py-2 pl-3 text-right font-semibold">Pendapatan</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((bucket) => (
            <tr key={bucket.key} data-testid="revenue-row" className={`border-t border-surface-container-high ${bucket.orders ? '' : 'text-on-surface-variant'}`}>
              <td className="py-3 pr-3 font-semibold">{bucket.title}</td>
              <td className="hidden py-3 lg:table-cell" aria-hidden>
                <span className="block h-2 rounded-full bg-primary-container" style={{ width: `${max ? (bucket.revenue / max) * 100 : 0}%` }} />
              </td>
              <td className="px-3 py-3 text-right">{count(bucket.orders)}</td>
              <td className="whitespace-nowrap py-3 pl-3 text-right font-bold">{rupiah(bucket.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {buckets.length > ROWS_SHOWN && (
        <button onClick={() => setIsExpanded(!isExpanded)} className={`${buttonGhost} mt-3 w-full`}>
          {isExpanded ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${buckets.length})`}
        </button>
      )}
    </section>
  );
}

export default function Revenue() {
  const [preset, setPreset] = useState<PresetId | 'custom'>('30d');
  const [custom, setCustom] = useState<DateRange>(() => lastDays(30));
  const [customPeriod, setCustomPeriod] = useState<RevenuePeriod>('daily');
  const { staff, branch } = useStaff();
  const { data: branches = [] } = useBranches();
  const queryClient = useQueryClient();
  const isAllBranches = staff?.role === 'super_admin' && !branch && branches.length > 1;

  const chosen = PRESETS.find((option) => option.id === preset);
  const range = chosen ? chosen.range() : custom;
  const period = chosen?.period ?? customPeriod;
  const isComplete = !!range.from && !!range.to && range.from <= range.to;
  const isTooLong = isComplete && daysIn(range) > MAX_DAYS;
  const canLoad = isComplete && !isTooLong;

  const current = useReport(range, canLoad);
  const previous = useReport(canLoad ? previousRange(range) : range, canLoad);

  const currentData = current.data;
  // Pembanding hanya dipakai bila memang untuk rentang yang sedang tampil.
  const previousData = currentData && previous.data && !previous.isPlaceholderData && previous.data.range.to === previousRange(currentData.range).to ? previous.data : undefined;
  const now = currentData?.report.summary;
  const before = previousData?.report.summary;
  const average = (summary: RevenueReport['summary'] | undefined) => (summary?.total_orders ? Math.round(summary.total_revenue / summary.total_orders) : 0);
  const buckets = currentData ? toBuckets(currentData.range, period, currentData.report.series) : [];
  const hasSales = !!now && now.total_orders > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="call-name text-4xl">Laporan</h1>
          {canLoad && <p className="mt-1.5 text-[15px] text-on-surface-variant">{rangeLabel(range)}</p>}
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div role="group" aria-label="Rentang laporan" className="flex flex-1 rounded-xl bg-surface-container p-1">
            {[...PRESETS, { id: 'custom' as const, label: 'Pilih' }].map((option) => (
              <button
                key={option.id}
                aria-pressed={preset === option.id}
                aria-label={option.id === 'custom' ? 'Pilih tanggal' : undefined}
                onClick={() => {
                  if (option.id === 'custom' && chosen) setCustom(chosen.range());
                  setPreset(option.id);
                }}
                className="relative h-10 flex-1 whitespace-nowrap rounded-lg px-1.5 text-sm font-semibold sm:px-4"
              >
                {preset === option.id && <motion.span layoutId="report-range" transition={TICKET_MOVE} className="absolute inset-0 rounded-lg bg-surface-container-lowest" />}
                <span className="relative">{option.label}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => queryClient.invalidateQueries({ queryKey: ['revenue'] })}
            disabled={!canLoad}
            aria-label="Perbarui laporan"
            className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface-container hover:bg-surface-container-high disabled:opacity-50"
          >
            <Icon name="refresh" />
          </button>
        </div>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-surface-container-lowest p-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Dari
            <input type="date" value={custom.from} max={custom.to || today()} onChange={(event) => setCustom({ ...custom, from: event.target.value })} className={`${inputClass} w-40`} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Sampai
            <input type="date" value={custom.to} min={custom.from || undefined} max={today()} onChange={(event) => setCustom({ ...custom, to: event.target.value })} className={`${inputClass} w-40`} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Kelompokkan
            <select value={customPeriod} onChange={(event) => setCustomPeriod(event.target.value as RevenuePeriod)} className={`${inputClass} w-40`}>
              {(Object.keys(PERIOD_LABEL) as RevenuePeriod[]).map((id) => (
                <option key={id} value={id}>
                  {PERIOD_LABEL[id]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {!isComplete && <Alert>Isi tanggal awal dan akhir. Tanggal awal tidak boleh melewati tanggal akhir.</Alert>}
      {isTooLong && <Alert>Rentang paling panjang {MAX_DAYS} hari.</Alert>}
      {canLoad && current.isLoading && <Loading text="Menghitung pendapatan..." />}
      {canLoad && current.isError && <Alert>{detailedError(current.error)}</Alert>}

      {canLoad && !current.isError && currentData && now && (
        <>
          <div className={`grid gap-4 ${hasSales ? 'xl:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
            <section aria-label="Pendapatan" className={`min-w-0 overflow-hidden rounded-2xl bg-night text-white transition-opacity ${current.isPlaceholderData ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5 p-5 sm:p-7">
                <div>
                  <h2 className="text-[15px] font-semibold text-white/75">Pendapatan</h2>
                  <p data-testid="total-revenue" className="call-name digits mt-2 text-[clamp(2.75rem,6vw,4.5rem)]">
                    <CountUp value={now.total_revenue} format={rupiah} />
                  </p>
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-white/75">
                    <Delta now={now.total_revenue} before={before?.total_revenue} />
                    {before && (before.total_revenue > 0 ? `dibanding ${daysIn(currentData.range)} hari sebelumnya (${rupiah(before.total_revenue)})` : `Tidak ada penjualan di ${daysIn(currentData.range)} hari sebelumnya.`)}
                  </p>
                </div>
                <dl className="flex gap-8">
                  <div>
                    <dt className="text-[15px] font-semibold text-white/75">Pesanan</dt>
                    <dd className="mt-2 flex flex-col items-start gap-2">
                      <span className="call-name digits text-3xl">
                        <CountUp value={now.total_orders} format={count} />
                      </span>
                      <Delta now={now.total_orders} before={before?.total_orders} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[15px] font-semibold text-white/75">Rata-rata per pesanan</dt>
                    <dd className="mt-2 flex flex-col items-start gap-2">
                      <span className="call-name digits text-3xl">
                        <CountUp value={average(now)} format={rupiah} />
                      </span>
                      <Delta now={average(now)} before={average(before)} />
                    </dd>
                  </div>
                </dl>
              </div>
              {hasSales ? (
                <div className="pb-4 sm:px-3">
                  <RevenueChart data={buckets} previous={period === 'daily' && previousData ? toBuckets(previousData.range, 'daily', previousData.report.series) : undefined} />
                  {period === 'daily' && previousData && (
                    <p className="flex gap-5 px-5 pt-2 text-sm text-white/75">
                      <span className="flex items-center gap-2">
                        <span className="h-[3px] w-5 rounded-full bg-ember" /> Periode ini
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="w-5 border-t-2 border-dashed border-white/50" /> Sebelumnya
                      </span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="px-5 pb-12 pt-6 text-center sm:px-7">
                  <p className="text-lg font-bold">Belum ada data pada periode ini.</p>
                  <p className="mt-1 text-white/75">Coba rentang yang lebih panjang. Pesanan yang sudah dibayar akan muncul di sini.</p>
                </div>
              )}
            </section>
            {hasSales && <BusiestDays days={weekdayAverages(currentData.range, currentData.report.series)} />}
          </div>
          {isAllBranches && <PerBranch range={currentData.range} branches={branches} />}
          {hasSales && <Breakdown buckets={buckets} period={period} />}
        </>
      )}
    </div>
  );
}
