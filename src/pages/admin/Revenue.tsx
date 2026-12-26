import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { useBranches, useIsAllBranches } from '../../hooks/useBranches';
import { fetchReport, useReport } from '../../hooks/useReport';
import { detailedError } from '../../lib/api';
import { count, PAYMENT_GROUP_LABEL, percent, REFUND_METHOD_LABEL, rupiah, typeLabel } from '../../lib/format';
import { EASE_OUT } from '../../lib/motion';
import { daysIn, fillHours, PERIOD_LABEL, previousRange, ROWS_SHOWN, toBuckets, weekdayAverages, type Bucket, type DateRange } from '../../lib/report';
import type { Branch, RevenuePeriod, RevenueReport, SalesReport } from '../../lib/types';
import { CountUp } from '../../components/CountUp';
import { PeakHours, type HourBar } from '../../components/HourChart';
import { cardClass, ExpandButton, reportButton, ReportPart, ReportTop, ShareBars } from '../../components/ReportParts';
import { RevenueChart } from '../../components/RevenueChart';
import { Alert, Icon, Loading } from '../../components/ui';

const average = (summary: RevenueReport['summary'] | undefined) => (summary?.total_orders ? Math.round(summary.total_revenue / summary.total_orders) : 0);
/** Uang yang benar-benar masuk: penjualan dikurangi refund. */
const netOf = (summary: RevenueReport['summary'] | undefined) => (summary ? summary.total_revenue - summary.total_refund : 0);
const itemCount = (amount: number) => amount.toLocaleString('id-ID', { maximumFractionDigits: 1 });

function Delta({ now, before }: { now: number; before: number | undefined }) {
  if (!before) return null;
  const change = Math.round(((now - before) / before) * 100);
  const tone = change > 0 ? 'bg-[#1f7a4d] text-white' : change < 0 ? 'bg-error text-white' : 'bg-white/15 text-white';
  return (
    <span className={`digits inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-sm font-bold ${tone}`}>
      {change !== 0 && <Icon name={change > 0 ? 'arrow_upward' : 'arrow_downward'} size={15} />}
      <span className="sr-only">{change > 0 ? 'Naik' : change < 0 ? 'Turun' : 'Tetap'} </span>
      {count(Math.abs(change))}%
    </span>
  );
}

/** Jumlah bersih. Refundnya hanya disebut kalau memang ada. */
function NetAmount({ net, refund }: { net: number; refund: number }) {
  return (
    <>
      {rupiah(net)}
      {refund > 0 && <span className="block text-sm font-normal text-on-surface-variant">Refund {rupiah(refund)}</span>}
    </>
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
      queryKey: ['reports', 'revenue', range.from, range.to, branch.code],
      queryFn: () => fetchReport<RevenueReport>('revenue', range, branch.code),
    })),
  });
  const failed = queries.find((query) => query.isError);
  const rows = branches
    .map((branch, index) => ({ branch, summary: queries[index].data?.summary }))
    .sort((first, second) => netOf(second.summary) - netOf(first.summary));
  const revenue = rows.reduce((sum, row) => sum + netOf(row.summary), 0);
  const refund = rows.reduce((sum, row) => sum + (row.summary?.total_refund ?? 0), 0);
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
                  <span className="mt-1.5 block h-2 rounded-full bg-primary-container" style={{ width: `${revenue > 0 ? Math.min(100, Math.max(0, (netOf(summary) / revenue) * 100)) : 0}%` }} aria-hidden />
                </td>
                <td className="px-3 py-3 text-right">{count(summary!.total_orders)}</td>
                <td className="whitespace-nowrap py-3 pl-3 text-right font-bold">
                  <NetAmount net={netOf(summary)} refund={summary!.total_refund} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-outline-variant font-extrabold">
              <td className="py-3 pr-3">Semua cabang</td>
              <td className="px-3 py-3 text-right">{count(orders)}</td>
              <td className="whitespace-nowrap py-3 pl-3 text-right">
                <NetAmount net={revenue} refund={refund} />
              </td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

function Breakdown({ buckets, period }: { buckets: Bucket[]; period: RevenuePeriod }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const title = `Rincian ${PERIOD_LABEL[period].toLowerCase()}`;
  const newestFirst = [...buckets].reverse();
  const rows = isExpanded ? newestFirst : newestFirst.slice(0, ROWS_SHOWN);
  const max = Math.max(...buckets.map((bucket) => bucket.revenue));
  return (
    <section aria-label={title} className={cardClass}>
      <h2 className="text-base font-bold">{title}</h2>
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
            <tr key={bucket.key} data-testid="revenue-row" className={`border-t border-surface-container-high ${bucket.orders || bucket.refund ? '' : 'text-on-surface-variant'}`}>
              <td className="py-3 pr-3 font-semibold">{bucket.title}</td>
              <td className="hidden py-3 lg:table-cell" aria-hidden>
                <span className="block h-2 rounded-full bg-primary-container" style={{ width: `${max ? (bucket.revenue / max) * 100 : 0}%` }} />
              </td>
              <td className="px-3 py-3 text-right">{count(bucket.orders)}</td>
              <td className="whitespace-nowrap py-3 pl-3 text-right font-bold">
                <NetAmount net={bucket.revenue - bucket.refund} refund={bucket.refund} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ExpandButton total={buckets.length} shown={ROWS_SHOWN} isExpanded={isExpanded} onToggle={() => setIsExpanded(!isExpanded)} />
    </section>
  );
}

function Refunds({ refunds }: { refunds: SalesReport['refunds'] }) {
  return (
    <section aria-label="Refund" className={cardClass}>
      <h2 className="text-base font-bold">Refund</h2>
      <p className="digits mt-1.5 text-sm text-on-surface-variant">
        {count(refunds.count)} refund, {rupiah(refunds.total)}. Dihitung di hari uangnya dikembalikan.
      </p>
      <ShareBars total={refunds.total} rows={[...refunds.methods].sort((first, second) => second.total - first.total).map(({ method, total, count: times }) => ({ id: method, label: REFUND_METHOD_LABEL[method], amount: total, detail: `${count(times)} refund` }))} />
    </section>
  );
}

/** Pesanan yang masuk tetapi tidak pernah dibayar. */
function LostOrders({ closed }: { closed: SalesReport['closed'] }) {
  return (
    <section aria-label="Pesanan yang tidak jadi" className={cardClass}>
      <h2 className="text-base font-bold">Pesanan yang tidak jadi</h2>
      <p className="digits mt-1.5 text-sm text-on-surface-variant">Dari {count(closed.created)} pesanan yang masuk di rentang ini.</p>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
        {([['Dibatalkan', closed.cancelled], ['Tidak dibayar sampai batas waktunya', closed.expired]] as const).map(([label, amount]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="mt-1.5 text-sm text-on-surface-variant">{label}</dt>
            <dd className="digits flex flex-wrap items-baseline gap-x-2">
              <span className="call-name text-3xl">{count(amount)}</span> <span className="text-sm font-semibold">{percent(amount, closed.created)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function BusyHours({ hours }: { hours: SalesReport['hours'] }) {
  const bars: HourBar[] = fillHours(hours, { orders: 0, total: 0 }).map(({ hour, orders, total }) => ({
    hour,
    value: orders,
    short: orders ? count(orders) : '',
    text: orders ? `${count(orders)} pesanan, ${rupiah(total)}` : '0 pesanan',
  }));
  const peak = bars.reduce((busiest, bar) => (bar.value > busiest.value ? bar : busiest));
  return <PeakHours title="Jam paling ramai" caption="Jumlah pesanan menurut jam bayar" bars={bars} peak={peak} note={peak.text} />;
}

function SalesDetails({ report }: { report: SalesReport }) {
  const { summary, closed, payments, order_types, hours, refunds } = report;
  const detail = (orders: number) => `${count(orders)} pesanan`;
  const lostOrders = closed.created > 0 && <LostOrders closed={closed} />;
  const refundPart = refunds.count > 0 && <Refunds refunds={refunds} />;
  if (!summary.total_orders) {
    return (
      <>
        {refundPart}
        {lostOrders}
      </>
    );
  }
  return (
    <>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <BusyHours hours={hours} />
        <section aria-label="Cara bayar" className={cardClass}>
          <h2 className="text-base font-bold">Cara bayar</h2>
          <ShareBars total={summary.total_sales} rows={[...payments].sort((first, second) => second.total - first.total).map(({ payment, total, orders }) => ({ id: payment, label: PAYMENT_GROUP_LABEL[payment], amount: total, detail: detail(orders) }))} />
          {payments.some(({ payment }) => payment === 'unrecorded') && <p className="mt-4 text-sm text-on-surface-variant">Tidak tercatat: dibayar sebelum kasir bisa mencatat cara bayar.</p>}
        </section>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-4">
        <section aria-label="Jenis pesanan" className={cardClass}>
          <h2 className="text-base font-bold">Jenis pesanan</h2>
          <ShareBars total={summary.total_sales} rows={order_types.map(({ order_type, total, orders }) => ({ id: order_type, label: typeLabel(order_type), amount: total, detail: detail(orders) }))} />
        </section>
        {lostOrders}
        {refundPart}
      </div>
    </>
  );
}

type Shown = { range: DateRange; report: RevenueReport };

function Total({ shown: { range, report }, period, previous, itemsPerOrder }: { shown: Shown; period: RevenuePeriod; previous: Shown | undefined; itemsPerOrder: number | undefined }) {
  const now = report.summary;
  const before = previous?.report.summary;
  const hasSales = now.total_orders > 0;
  return (
    <div className={`grid gap-4 ${hasSales ? 'xl:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
      <section aria-label="Pendapatan" className="min-w-0 overflow-hidden rounded-2xl bg-night text-white">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5 p-5 sm:p-7">
          <div>
            <h2 className="text-[15px] font-semibold text-white/75">Pendapatan</h2>
            <p data-testid="total-revenue" className="call-name digits mt-2 text-[clamp(2.75rem,6vw,4.5rem)]">
              <CountUp value={netOf(now)} format={rupiah} />
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-white/75">
              {netOf(before) > 0 && <Delta now={netOf(now)} before={netOf(before)} />}
              {before && (before.total_revenue > 0 ? `dibanding ${daysIn(range)} hari sebelumnya (${rupiah(netOf(before))})` : `Tidak ada penjualan di ${daysIn(range)} hari sebelumnya.`)}
            </p>
            {now.total_refund > 0 && (
              <p className="digits mt-2 text-sm">
                Penjualan {rupiah(now.total_revenue)} dikurangi refund {rupiah(now.total_refund)}.
              </p>
            )}
            <p className="mt-2 text-sm text-white/75">Belum dikurangi modal bahan dan pengeluaran lain.</p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-5">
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
            <div>
              <dt className="text-[15px] font-semibold text-white/75">Item per pesanan</dt>
              <dd className="call-name digits mt-2 text-3xl">{itemsPerOrder === undefined ? '-' : itemCount(itemsPerOrder)}</dd>
            </div>
          </dl>
        </div>
        {hasSales ? (
          <div className="pb-4 sm:px-3">
            <RevenueChart data={toBuckets(range, period, report.series)} previous={period === 'daily' && previous ? toBuckets(previous.range, 'daily', previous.report.series) : undefined} />
            {now.total_refund > 0 && <p className="px-5 pt-2 text-sm text-white/75">Grafik ini penjualan sebelum dikurangi refund.</p>}
            {period === 'daily' && previous && (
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
            <p className="text-lg font-bold">{now.total_refund > 0 ? 'Tidak ada penjualan pada periode ini, hanya refund.' : 'Belum ada data pada periode ini.'}</p>
            <p className="mt-1 text-white/75">Coba rentang yang lebih panjang. Pesanan yang sudah dibayar akan muncul di sini.</p>
          </div>
        )}
      </section>
      {hasSales && <BusiestDays days={weekdayAverages(range, report.series)} />}
    </div>
  );
}

export default function Revenue({ range, period }: { range: DateRange; period: RevenuePeriod }) {
  const { data: branches = [] } = useBranches();
  const isAllBranches = useIsAllBranches();
  const current = useReport<RevenueReport>('revenue', range);
  const previous = useReport<RevenueReport>('revenue', previousRange(range));
  const sales = useReport<SalesReport>('sales', range);

  const shown = current.data;
  // Angka dari jawaban lain hanya dipakai bila memang untuk rentang yang sedang tampil.
  const previousShown = shown && !previous.isPlaceholderData && previous.data?.range.to === previousRange(shown.range).to ? previous.data : undefined;
  const isSameRange = shown?.range.from === sales.data?.range.from && shown?.range.to === sales.data?.range.to;

  return (
    <>
      <ReportTop note="Penjualan dihitung di hari pesanannya dibayar, refund di hari uangnya dikembalikan." type="transactions" range={range}>
        <Link to={`/admin/transaksi?from=${range.from}&to=${range.to}`} className={reportButton}>
          <Icon name="receipt_long" />
          Lihat transaksi
        </Link>
      </ReportTop>
      <ReportPart query={current} failed="Pendapatan gagal dimuat." loading="Menghitung pendapatan...">
        {(report, shownRange) => <Total shown={{ report, range: shownRange }} period={period} previous={previousShown} itemsPerOrder={isSameRange ? sales.data?.report.summary.items_per_order : undefined} />}
      </ReportPart>
      <ReportPart query={sales} failed="Rincian penjualan gagal dimuat." loading="Memuat rincian penjualan...">
        {(report) => <SalesDetails report={report} />}
      </ReportPart>
      {isAllBranches && <PerBranch range={shown?.range ?? range} branches={branches} />}
      {!current.isError && shown && (shown.report.summary.total_orders > 0 || shown.report.summary.total_refund > 0) && <Breakdown buckets={toBuckets(shown.range, period, shown.report.series)} period={period} />}
    </>
  );
}
