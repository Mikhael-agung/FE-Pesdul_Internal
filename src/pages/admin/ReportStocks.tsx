import { useState } from 'react';
import { useIsAllBranches } from '../../hooks/useBranches';
import { useReport } from '../../hooks/useReport';
import { count, percent } from '../../lib/format';
import { ROWS_SHOWN, today, type DateRange } from '../../lib/report';
import type { StockReport } from '../../lib/types';
import { cardClass, ExpandButton, ReportPart, ReportTop, Segmented } from '../../components/ReportParts';
import { Empty } from '../../components/ui';
import { text } from '../../lib/language';

type View = 'sold_out_days' | 'left_over';
const viewOptions = (): { id: View; label: string }[] => [
    { id: 'sold_out_days', label: text.stock.oftenSoldOut },
    { id: 'left_over', label: text.stock.muchLeft },
];
const emptyTexts = (): Record<View, string> => ({ sold_out_days: text.stock.noneSoldOut, left_over: text.stock.noneLeft });
const COLUMNS = '@md:grid-cols-[minmax(0,1fr)_5rem_5rem_5rem]';

function StockUse({ report }: { report: StockReport }) {
    const [view, setView] = useState<View>('sold_out_days');
    const [isExpanded, setIsExpanded] = useState(false);
    const isAllBranches = useIsAllBranches();
    const menus = report.menus.filter((menu) => menu[view] > 0).sort((first, second) => second[view] - first[view]);
    const hasOversold = menus.some((menu) => menu.sold > menu.prepared);

    return (
        <section aria-label={text.stock.usage} className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div>
                    <h2 className="text-base font-bold">{text.stock.usage}</h2>
                    <p className="digits mt-1.5 text-sm text-on-surface-variant">{text.stock.filledDays(count(report.days))}</p>
                </div>
                <div className="flex max-sm:w-full">
                    <Segmented label={text.stock.showItems} options={viewOptions()} value={view} onChange={setView} />
                </div>
            </div>
            {menus.length === 0 ? (
                <Empty icon="inventory_2" text={emptyTexts()[view]} />
            ) : (
                <div className="digits @container mt-3 text-[15px]">
                    {/* Di HP judul kolomnya ditulis di tiap menu. */}
                    <div aria-hidden className={`hidden py-2 text-sm font-semibold text-on-surface-variant @md:grid ${COLUMNS}`}>
                        <span>{text.common.menu}</span>
                        <span className="text-right">{text.common.stock}</span>
                        <span className="text-right">{text.stock.sold}</span>
                        <span className="text-right">{text.stock.left}</span>
                    </div>
                    <ul>
                        {(isExpanded ? menus : menus.slice(0, ROWS_SHOWN)).map((menu) => (
                            <li key={menu.menu_id} data-testid="stock-row" className={`grid gap-y-2.5 border-t border-surface-container-high py-3 ${COLUMNS}`}>
                                <div className="min-w-0">
                                    <p className="font-semibold wrap-anywhere">{menu.name}</p>
                                    <p className="text-sm text-on-surface-variant">
                                        {view === 'sold_out_days'
                                            ? (isAllBranches ? text.stock.soldOutTimes : text.stock.soldOutDays)(count(menu.sold_out_days), count(menu.days))
                                            : text.stock.leftShare(percent(menu.left_over, menu.prepared))}
                                    </p>
                                </div>
                                <dl className="grid grid-cols-3 @md:col-span-3 @md:grid-cols-subgrid @md:text-right">
                                    {([[text.common.stock, menu.prepared], [text.stock.sold, menu.sold], [text.stock.left, menu.left_over]] as const).map(([label, amount]) => (
                                        <div key={label}>
                                            <dt className="text-sm text-on-surface-variant @md:sr-only">{label}</dt>
                                            <dd className={label === 'Sisa' && view === 'left_over' ? 'font-bold' : ''}>{count(amount)}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <ExpandButton total={menus.length} shown={ROWS_SHOWN} isExpanded={isExpanded} onToggle={() => setIsExpanded(!isExpanded)} />
            {hasOversold && <p className="mt-3 text-sm text-on-surface-variant">{text.stock.moreThanStock}</p>}
            {isAllBranches && <p className="mt-3 text-sm text-on-surface-variant">{text.stock.perBranch}</p>}
        </section>
    );
}

export default function ReportStocks({ range }: { range: DateRange }) {
    const query = useReport<StockReport>('stocks', range);
    return (
        <>
            <ReportTop note={text.stock.todayExcluded} type="stocks" range={range} />
            <ReportPart query={query} failed={text.stock.usageFailed}>
                {(report, shownRange) =>
                    report.menus.length === 0 ? (
                        <Empty icon="inventory_2" text={shownRange.from >= today() ? text.stock.onlyToday : text.stock.noneFilled} />
                    ) : (
                        <StockUse report={report} />
                    )
                }
            </ReportPart>
        </>
    );
}
