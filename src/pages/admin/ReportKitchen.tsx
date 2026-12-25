import { useReport } from '../../hooks/useReport';
import { count } from '../../lib/format';
import { fillHours, minutesText, type DateRange } from '../../lib/report';
import type { KitchenReport } from '../../lib/types';
import { PeakHours, type HourBar } from '../../components/HourChart';
import { cardClass, ReportPart, ReportTop } from '../../components/ReportParts';
import { Empty } from '../../components/ui';

function CookingTime({ orders, usual, slow }: { orders: number; usual: number; slow: number }) {
    return (
        <section aria-label="Waktu masak" className={cardClass}>
            <h2 className="text-base font-bold">Waktu masak</h2>
            <p className="mt-4 text-sm text-on-surface-variant">Biasanya</p>
            <p data-testid="cooking-time" className="call-name digits mt-1 text-5xl">
                {minutesText(usual)}
            </p>
            <p className="mt-2.5 text-sm text-on-surface-variant">Separuh pesanan selesai lebih cepat dari ini, separuhnya lebih lama.</p>
            <p className="digits mt-6 border-t border-surface-container-high pt-5 text-lg font-bold">9 dari 10 pesanan selesai dalam {slow < 1 ? minutesText(slow) : `${minutesText(slow, Math.ceil)} atau kurang`}.</p>
            <p className="digits mt-1.5 text-sm text-on-surface-variant">Dihitung dari {count(orders)} pesanan.</p>
        </section>
    );
}

function SlowHours({ hours }: { hours: KitchenReport['hours'] }) {
    const bars: HourBar[] = fillHours(hours, { orders: 0, median_minutes: 0 }).map(({ hour, orders, median_minutes }) => ({
        hour,
        value: median_minutes,
        short: orders === 0 ? '' : median_minutes < 1 ? '<1' : String(Math.round(median_minutes)),
        text: orders === 0 ? 'tidak ada pesanan' : `biasanya ${minutesText(median_minutes)}, dari ${count(orders)} pesanan`,
    }));
    const peak = bars.reduce((slowest, bar) => (bar.value > slowest.value ? bar : slowest));
    return <PeakHours title="Jam masak paling lama" caption="Waktu masak per jam, dalam menit" bars={bars} peak={peak} note={`${peak.text.replace('biasanya', 'Biasanya')}. Jamnya dihitung saat pesanan discan kasir.`} />;
}

export default function ReportKitchen({ range }: { range: DateRange }) {
    const query = useReport<KitchenReport>('kitchen', range);
    return (
        <>
            <ReportTop note="Waktu masak dihitung sejak pesanan discan kasir sampai ditandai selesai di dapur. Pesanan mode darurat tidak ikut." range={range} />
            <ReportPart query={query} failed="Waktu masak gagal dimuat.">
                {({ orders, median_minutes, slow_minutes, hours }) =>
                    median_minutes === null || slow_minutes === null ? (
                        <Empty icon="skillet" text="Belum ada pesanan yang selesai dimasak di rentang ini." />
                    ) : (
                        <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
                            <CookingTime orders={orders} usual={median_minutes} slow={slow_minutes} />
                            <SlowHours hours={hours} />
                        </div>
                    )
                }
            </ReportPart>
        </>
    );
}
