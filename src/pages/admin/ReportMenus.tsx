import { useState } from 'react';
import { useReport } from '../../hooks/useReport';
import { count, percent, rupiah } from '../../lib/format';
import { ROWS_SHOWN, type DateRange } from '../../lib/report';
import type { MenuReport } from '../../lib/types';
import { cardClass, ExpandButton, ReportPart, ReportTop, Segmented, ShareBars } from '../../components/ReportParts';
import { Empty } from '../../components/ui';
import { text } from '../../lib/language';

type Measure = 'qty' | 'sales';
const measureOptions = (): { id: Measure; label: string }[] => [
    { id: 'qty', label: text.reports.quantitySold },
    { id: 'sales', label: text.nav.sales },
];

function BestSellers({ report }: { report: MenuReport }) {
    const [measure, setMeasure] = useState<Measure>('qty');
    const [isExpanded, setIsExpanded] = useState(false);
    const totals: Record<Measure, number> = { qty: report.menus.reduce((sum, menu) => sum + menu.qty, 0), sales: report.total_sales };
    const sorted = [...report.menus].sort((first, second) => second[measure] - first[measure]);
    const heading = (id: Measure) => ({ 'aria-sort': measure === id ? ('descending' as const) : undefined, className: `py-2 pl-3 text-right ${measure === id ? 'font-bold text-on-surface' : 'font-semibold'}` });
    const figure = (id: Measure) => `whitespace-nowrap py-3 pl-3 text-right ${measure === id ? 'font-bold' : ''}`;

    return (
        <section aria-label={text.reports.bestSellers} className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 className="text-base font-bold">{text.reports.bestSellers}</h2>
                <div className="flex max-sm:w-full">
                    <Segmented label={text.reports.sortBy} options={measureOptions()} value={measure} onChange={setMeasure} />
                </div>
            </div>
            <table className="digits mt-3 w-full text-left text-[15px]">
                <thead className="text-sm text-on-surface-variant">
                    <tr>
                        <th className="py-2 font-semibold">{text.common.menu}</th>
                        <th {...heading('qty')}>{text.stock.sold}</th>
                        <th {...heading('sales')}>{text.nav.sales}</th>
                    </tr>
                </thead>
                <tbody>
                    {(isExpanded ? sorted : sorted.slice(0, ROWS_SHOWN)).map((menu) => (
                        <tr key={menu.menu_id} data-testid="menu-row" className="border-t border-surface-container-high align-top">
                            <th scope="row" className="w-full py-3 font-normal">
                                <span className="block font-semibold wrap-anywhere">{menu.name}</span>
                                {menu.category && <span className="block text-sm text-on-surface-variant wrap-anywhere">{menu.category}</span>}
                                <span className="mt-1.5 flex items-center gap-2 text-sm">
                                    <span className="h-2 min-w-0 flex-1 rounded-full bg-surface-container max-sm:hidden" aria-hidden>
                                        <span className="block h-full rounded-full bg-primary-container" style={{ width: `${totals[measure] ? (menu[measure] / totals[measure]) * 100 : 0}%` }} />
                                    </span>
                                    <span className="sm:w-12 sm:text-right">{percent(menu[measure], totals[measure])}</span>
                                </span>
                            </th>
                            <td className={figure('qty')}>{count(menu.qty)}</td>
                            <td className={figure('sales')}>{rupiah(menu.sales)}</td>
                        </tr>
                    ))}
                </tbody>
                <tfoot>
                    <tr className="border-t-2 border-outline-variant font-extrabold">
                        <th scope="row" className="py-3">
                            {text.reports.allItems}
                        </th>
                        <td className="py-3 pl-3 text-right">{count(totals.qty)}</td>
                        <td className="whitespace-nowrap py-3 pl-3 text-right">{rupiah(totals.sales)}</td>
                    </tr>
                </tfoot>
            </table>
            <p className="mt-1 text-sm text-on-surface-variant">{measure === 'qty' ? text.reports.shareOfItems : text.reports.shareOfSales}</p>
            <ExpandButton total={sorted.length} shown={ROWS_SHOWN} isExpanded={isExpanded} onToggle={() => setIsExpanded(!isExpanded)} />
        </section>
    );
}

function FavoriteAddons({ addons }: { addons: MenuReport['addons'] }) {
    const [isExpanded, setIsExpanded] = useState(false);
    return (
        <section aria-label={text.reports.favoriteAddons} className={cardClass}>
            <h2 className="text-base font-bold">{text.reports.favoriteAddons}</h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">{text.reports.addonsIncluded}</p>
            <table className="digits mt-3 w-full text-left text-[15px]">
                <thead className="text-sm text-on-surface-variant">
                    <tr>
                        <th className="py-2 font-semibold">{text.reports.addon}</th>
                        <th className="py-2 pl-3 text-right font-semibold">{text.stock.sold}</th>
                        <th className="py-2 pl-3 text-right font-semibold">{text.nav.sales}</th>
                    </tr>
                </thead>
                <tbody>
                    {(isExpanded ? addons : addons.slice(0, ROWS_SHOWN)).map((addon) => (
                        <tr key={`${addon.group_name}/${addon.name}`} data-testid="addon-row" className="border-t border-surface-container-high align-top">
                            <th scope="row" className="py-3 font-normal">
                                <span className="block font-semibold wrap-anywhere">{addon.name}</span>
                                <span className="block text-sm text-on-surface-variant wrap-anywhere">{addon.group_name}</span>
                            </th>
                            <td className="py-3 pl-3 text-right font-bold">{count(addon.qty)}</td>
                            <td className="whitespace-nowrap py-3 pl-3 text-right">{rupiah(addon.sales)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <ExpandButton total={addons.length} shown={ROWS_SHOWN} isExpanded={isExpanded} onToggle={() => setIsExpanded(!isExpanded)} />
        </section>
    );
}

export default function ReportMenus({ range }: { range: DateRange }) {
    const query = useReport<MenuReport>('menus', range);
    return (
        <>
            <ReportTop note={text.reports.menuNote} type="menus" range={range} />
            <ReportPart query={query} failed={text.reports.menuFailed}>
                {(report) =>
                    report.menus.length === 0 ? (
                        <Empty icon="restaurant_menu" text={text.reports.noneSold} />
                    ) : (
                        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
                            <BestSellers report={report} />
                            <div className="flex min-w-0 flex-col gap-4">
                                <section aria-label={text.common.category} className={cardClass}>
                                    <h2 className="text-base font-bold">{text.common.category}</h2>
                                    <ShareBars
                                        total={report.total_sales}
                                        rows={[...report.categories]
                                            .sort((first, second) => second.sales - first.sales)
                                            .map((category) => ({ id: category.name ?? '', label: category.name ?? text.menu.noCategory, amount: category.sales, detail: text.reports.soldCount(count(category.qty)) }))}
                                    />
                                </section>
                                {report.addons.length > 0 && <FavoriteAddons addons={report.addons} />}
                            </div>
                        </div>
                    )
                }
            </ReportPart>
        </>
    );
}
