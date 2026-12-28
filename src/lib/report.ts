import type { RevenuePeriod, RevenueReport } from './types';
import { clock } from './format';
import { dateLocale, text } from './language';

/** Tanggal "YYYY-MM-DD", dua ujungnya ikut dihitung. */
export type DateRange = { from: string; to: string };
export type Bucket = { key: string; label: string; title: string; revenue: number; refund: number; orders: number };
type Point = RevenueReport['series'][number];

export const MAX_DAYS = 366;
/** Baris tabel sebelum tombol "Tampilkan semua". */
export const ROWS_SHOWN = 10;
export const periodLabels = (): Record<RevenuePeriod, string> => ({ daily: text.reports.daily, weekly: text.reports.weekly, monthly: text.reports.monthly });
const DAY = 86_400_000;
const parse = (dateText: string) => new Date(`${dateText}T00:00:00Z`);
const toDateText = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (dateText: string, days: number) => toDateText(new Date(parse(dateText).getTime() + days * DAY));
const mondayOf = (dateText: string) => addDays(dateText, -((parse(dateText).getUTCDay() + 6) % 7));
const format = (dateText: string, options: Intl.DateTimeFormatOptions) => parse(dateText).toLocaleDateString(dateLocale(), { ...options, timeZone: 'UTC' });

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
export const daysIn = ({ from, to }: DateRange) => Math.round((parse(to).getTime() - parse(from).getTime()) / DAY) + 1;
export const lastDays = (count: number): DateRange => ({ from: addDays(today(), 1 - count), to: today() });
export const lastWeeks = (count: number): DateRange => ({ from: addDays(mondayOf(today()), -7 * (count - 1)), to: today() });
export const lastMonths = (count: number): DateRange => {
  const start = parse(`${today().slice(0, 7)}-01`);
  start.setUTCMonth(start.getUTCMonth() - (count - 1));
  return { from: toDateText(start), to: today() };
};
/** Tanggal di alamat halaman bisa ditulis siapa saja. Yang bukan tanggal dianggap kosong. */
export const readDate = (text: string | null) => {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
  const date = parse(text);
  return !Number.isNaN(date.getTime()) && toDateText(date) === text ? text : '';
};
export const isComplete = ({ from, to }: DateRange) => !!from && !!to && from <= to;
export const isTooLong = (range: DateRange) => isComplete(range) && daysIn(range) > MAX_DAYS;
export const canLoad = (range: DateRange) => isComplete(range) && !isTooLong(range);
/** Rentang sama panjang tepat sebelumnya. */
export const previousRange = (range: DateRange): DateRange => ({ from: addDays(range.from, -daysIn(range)), to: addDays(range.from, -1) });

export const rangeLabel = ({ from, to }: DateRange) => {
  const full: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  return from === to ? format(to, full) : `${format(from, from.slice(0, 4) === to.slice(0, 4) ? { day: 'numeric', month: 'short' } : full)} – ${format(to, full)}`;
};

const eachDay = (range: DateRange) => Array.from({ length: daysIn(range) }, (_unused, index) => addDays(range.from, index));

const BUCKET: Record<RevenuePeriod, (dateText: string) => Omit<Bucket, 'revenue' | 'refund' | 'orders'>> = {
  daily: (dateText) => ({ key: dateText, label: format(dateText, { day: 'numeric', month: 'short' }), title: format(dateText, { weekday: 'long', day: 'numeric', month: 'short' }) }),
  weekly: (dateText) => {
    const start = mondayOf(dateText);
    return { key: start, label: format(start, { day: 'numeric', month: 'short' }), title: text.reports.week(rangeLabel({ from: start, to: addDays(start, 6) })) };
  },
  monthly: (dateText) => ({ key: dateText.slice(0, 7), label: format(dateText, { month: 'short' }), title: format(dateText, { month: 'long', year: 'numeric' }) }),
};

/** BE hanya mengirim hari yang ada penjualannya. Hari kosong diisi nol supaya tren tidak melompat. */
export function toBuckets(range: DateRange, period: RevenuePeriod, daily: Point[]): Bucket[] {
  const byDay = new Map(daily.map((entry) => [entry.label, entry]));
  const buckets = new Map<string, Bucket>();
  for (const day of eachDay(range)) {
    const info = BUCKET[period](day);
    const bucket = buckets.get(info.key) ?? { ...info, revenue: 0, refund: 0, orders: 0 };
    bucket.revenue += byDay.get(day)?.revenue ?? 0;
    bucket.refund += byDay.get(day)?.refund ?? 0;
    bucket.orders += byDay.get(day)?.orders ?? 0;
    buckets.set(info.key, bucket);
  }
  const list = [...buckets.values()];
  // Minggu atau bulan yang belum selesai selalu tampak turun, jadi ditandai.
  const last = list.at(-1);
  if (last && period !== 'daily' && BUCKET[period](addDays(range.to, 1)).key === last.key) last.title += text.reports.unfinished;
  return list;
}

/** Rata-rata pendapatan per hari dalam seminggu, Senin lebih dulu. */
export function weekdayAverages(range: DateRange, daily: Point[]) {
  const byDay = new Map(daily.map((entry) => [entry.label, entry.revenue]));
  const totals = Array.from({ length: 7 }, () => ({ sum: 0, days: 0 }));
  for (const day of eachDay(range)) {
    const slot = totals[(parse(day).getUTCDay() + 6) % 7];
    slot.sum += byDay.get(day) ?? 0;
    slot.days++;
  }
  return [text.day.monday, text.day.tuesday, text.day.wednesday, text.day.thursday, text.day.friday, text.day.saturday, text.day.sunday].map((name, index) => ({ name, average: totals[index].days ? Math.round(totals[index].sum / totals[index].days) : 0 }));
}

export const hourText = (hour: number) => clock(`${String(hour).padStart(2, '0')}:00`);

/** Jam tanpa data di antara jam pertama dan terakhir ikut tampil, supaya jam sepi terlihat. */
export function fillHours<Entry extends { hour: number }>(entries: Entry[], empty: Omit<Entry, 'hour'>): Entry[] {
  const byHour = new Map(entries.map((entry) => [entry.hour, entry]));
  const hours = [...byHour.keys()];
  const first = Math.min(...hours);
  return hours.length ? Array.from({ length: Math.max(...hours) - first + 1 }, (_unused, index) => byHour.get(first + index) ?? ({ ...empty, hour: first + index } as Entry)) : [];
}

/** Dibulatkan ke menit, karena "12,4 menit" sulit dibayangkan. */
export const minutesText = (minutes: number, round: (value: number) => number = Math.round) => (minutes < 1 ? text.time.underMinute : text.time.minutes(round(minutes)));
