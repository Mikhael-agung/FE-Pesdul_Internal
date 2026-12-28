import { useReport } from '../../hooks/useReport';
import { count } from '../../lib/format';
import { fillHours, minutesText, type DateRange } from '../../lib/report';
import type { KitchenReport } from '../../lib/types';
import { PeakHours, type HourBar } from '../../components/HourChart';
import { cardClass, ReportPart, ReportTop } from '../../components/ReportParts';
import { Empty } from '../../components/ui';
import { text } from '../../lib/language';

function CookingTime({ orders, usual, slow }: { orders: number; usual: number; slow: number }) {
    return (
        <section aria-label={text.cooking.time} className={cardClass}>
            <h2 className="text-base font-bold">{text.cooking.time}</h2>
            <p className="mt-4 text-sm text-on-surface-variant">{text.cooking.usually}</p>
            <p data-testid="cooking-time" className="call-name digits mt-1 text-5xl">
                {minutesText(usual)}
            </p>
            <p className="mt-2.5 text-sm text-on-surface-variant">{text.cooking.usuallyHint}</p>
            <p className="digits mt-6 border-t border-surface-container-high pt-5 text-lg font-bold">{text.cooking.nineOfTen(slow < 1 ? minutesText(slow) : text.cooking.orLess(minutesText(slow, Math.ceil)))}</p>
            <p className="digits mt-1.5 text-sm text-on-surface-variant">{text.cooking.basedOn(count(orders))}</p>
        </section>
    );
}

function SlowHours({ hours }: { hours: KitchenReport['hours'] }) {
    const bars: HourBar[] = fillHours(hours, { orders: 0, median_minutes: 0 }).map(({ hour, orders, median_minutes }) => ({
        hour,
        value: median_minutes,
        short: orders === 0 ? '' : median_minutes < 1 ? '<1' : String(Math.round(median_minutes)),
        text: orders === 0 ? text.cooking.noOrders : text.cooking.hourText(minutesText(median_minutes), count(orders)),
    }));
    const peak = bars.reduce((slowest, bar) => (bar.value > slowest.value ? bar : slowest));
    return <PeakHours title={text.cooking.slowest} caption={text.cooking.caption} bars={bars} peak={peak} note={`${peak.text[0].toUpperCase()}${peak.text.slice(1)}. ${text.cooking.hourHint}`} />;
}

export default function ReportKitchen({ range }: { range: DateRange }) {
    const query = useReport<KitchenReport>('kitchen', range);
    return (
        <>
            <ReportTop note={text.cooking.note} range={range} />
            <ReportPart query={query} failed={text.cooking.failed}>
                {({ orders, median_minutes, slow_minutes, hours }) =>
                    median_minutes === null || slow_minutes === null ? (
                        <Empty icon="skillet" text={text.cooking.none} />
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
