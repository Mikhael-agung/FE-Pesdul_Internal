import type { RevenuePeriod, RevenueReport } from './types';

/** Tanggal "YYYY-MM-DD", dua ujungnya ikut dihitung. */
export type DateRange = { from: string; to: string };
export type Bucket = { key: string; label: string; title: string; revenue: number; orders: number };
type Point = RevenueReport['series'][number];

export const MAX_DAYS = 366;
const DAY = 86_400_000;
const parse = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const toYmd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => toYmd(new Date(parse(ymd).getTime() + n * DAY));
const mondayOf = (ymd: string) => addDays(ymd, -((parse(ymd).getUTCDay() + 6) % 7));
const format = (ymd: string, options: Intl.DateTimeFormatOptions) => parse(ymd).toLocaleDateString('id-ID', { ...options, timeZone: 'UTC' });

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
export const daysIn = ({ from, to }: DateRange) => Math.round((parse(to).getTime() - parse(from).getTime()) / DAY) + 1;
export const lastDays = (n: number): DateRange => ({ from: addDays(today(), 1 - n), to: today() });
export const lastWeeks = (n: number): DateRange => ({ from: addDays(mondayOf(today()), -7 * (n - 1)), to: today() });
export const lastMonths = (n: number): DateRange => {
  const start = parse(`${today().slice(0, 7)}-01`);
  start.setUTCMonth(start.getUTCMonth() - (n - 1));
  return { from: toYmd(start), to: today() };
};
/** Rentang sama panjang tepat sebelumnya. */
export const previousRange = (range: DateRange): DateRange => ({ from: addDays(range.from, -daysIn(range)), to: addDays(range.from, -1) });

export const rangeLabel = ({ from, to }: DateRange) => {
  const full: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  return from === to ? format(to, full) : `${format(from, from.slice(0, 4) === to.slice(0, 4) ? { day: 'numeric', month: 'short' } : full)} – ${format(to, full)}`;
};

const eachDay = (range: DateRange) => Array.from({ length: daysIn(range) }, (_, i) => addDays(range.from, i));

const BUCKET: Record<RevenuePeriod, (ymd: string) => Omit<Bucket, 'revenue' | 'orders'>> = {
  daily: (d) => ({ key: d, label: format(d, { day: 'numeric', month: 'short' }), title: format(d, { weekday: 'long', day: 'numeric', month: 'short' }) }),
  weekly: (d) => {
    const start = mondayOf(d);
    return { key: start, label: format(start, { day: 'numeric', month: 'short' }), title: `Minggu ${rangeLabel({ from: start, to: addDays(start, 6) })}` };
  },
  monthly: (d) => ({ key: d.slice(0, 7), label: format(d, { month: 'short' }), title: format(d, { month: 'long', year: 'numeric' }) }),
};

/** BE hanya mengirim hari yang ada penjualannya. Hari kosong diisi nol supaya tren tidak melompat. */
export function toBuckets(range: DateRange, period: RevenuePeriod, daily: Point[]): Bucket[] {
  const byDay = new Map(daily.map((p) => [p.label, p]));
  const buckets = new Map<string, Bucket>();
  for (const day of eachDay(range)) {
    const info = BUCKET[period](day);
    const bucket = buckets.get(info.key) ?? { ...info, revenue: 0, orders: 0 };
    bucket.revenue += byDay.get(day)?.revenue ?? 0;
    bucket.orders += byDay.get(day)?.orders ?? 0;
    buckets.set(info.key, bucket);
  }
  const list = [...buckets.values()];
  // Minggu atau bulan yang belum selesai selalu tampak turun, jadi ditandai.
  const last = list.at(-1);
  if (last && period !== 'daily' && BUCKET[period](addDays(range.to, 1)).key === last.key) last.title += ' (belum selesai)';
  return list;
}

/** Rata-rata pendapatan per hari dalam seminggu, Senin lebih dulu. */
export function weekdayAverages(range: DateRange, daily: Point[]) {
  const byDay = new Map(daily.map((p) => [p.label, p.revenue]));
  const totals = Array.from({ length: 7 }, () => ({ sum: 0, days: 0 }));
  for (const day of eachDay(range)) {
    const slot = totals[(parse(day).getUTCDay() + 6) % 7];
    slot.sum += byDay.get(day) ?? 0;
    slot.days++;
  }
  return ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((name, i) => ({ name, average: totals[i].days ? Math.round(totals[i].sum / totals[i].days) : 0 }));
}
