import { useState } from 'react';
import { useIsAllBranches } from '../../hooks/useBranches';
import { useReport } from '../../hooks/useReport';
import { count, percent } from '../../lib/format';
import { ROWS_SHOWN, today, type DateRange } from '../../lib/report';
import type { StockReport } from '../../lib/types';
import { cardClass, ExpandButton, ReportPart, ReportTop, Segmented } from '../../components/ReportParts';
import { Empty } from '../../components/ui';

type View = 'sold_out_days' | 'left_over';
const VIEWS: { id: View; label: string }[] = [
    { id: 'sold_out_days', label: 'Sering habis' },
    { id: 'left_over', label: 'Banyak sisa' },
];
const EMPTY: Record<View, string> = { sold_out_days: 'Tidak ada menu yang habis di rentang ini.', left_over: 'Tidak ada stok yang tersisa di rentang ini.' };
const COLUMNS = '@md:grid-cols-[minmax(0,1fr)_5rem_5rem_5rem]';

function StockUse({ report }: { report: StockReport }) {
    const [view, setView] = useState<View>('sold_out_days');
    const [isExpanded, setIsExpanded] = useState(false);
    const isAllBranches = useIsAllBranches();
    const menus = report.menus.filter((menu) => menu[view] > 0).sort((first, second) => second[view] - first[view]);
    const hasOversold = menus.some((menu) => menu.sold > menu.prepared);

    return (
        <section aria-label="Pemakaian stok" className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div>
                    <h2 className="text-base font-bold">Pemakaian stok</h2>
                    <p className="digits mt-1.5 text-sm text-on-surface-variant">Stok diisi pada {count(report.days)} hari di rentang ini.</p>
                </div>
                <div className="flex max-sm:w-full">
                    <Segmented label="Tampilkan menu yang" options={VIEWS} value={view} onChange={setView} />
                </div>
            </div>
            {menus.length === 0 ? (
                <Empty icon="inventory_2" text={EMPTY[view]} />
            ) : (
                <div className="digits @container mt-3 text-[15px]">
                    {/* Di HP judul kolomnya ditulis di tiap menu. */}
                    <div aria-hidden className={`hidden py-2 text-sm font-semibold text-on-surface-variant @md:grid ${COLUMNS}`}>
                        <span>Menu</span>
                        <span className="text-right">Stok</span>
                        <span className="text-right">Terjual</span>
                        <span className="text-right">Sisa</span>
                    </div>
                    <ul>
                        {(isExpanded ? menus : menus.slice(0, ROWS_SHOWN)).map((menu) => (
                            <li key={menu.menu_id} data-testid="stock-row" className={`grid gap-y-2.5 border-t border-surface-container-high py-3 ${COLUMNS}`}>
                                <div className="min-w-0">
                                    <p className="font-semibold wrap-anywhere">{menu.name}</p>
                                    <p className="text-sm text-on-surface-variant">
                                        {view === 'sold_out_days'
                                            ? `Habis ${count(menu.sold_out_days)} dari ${count(menu.days)} ${isAllBranches ? 'kali diisi' : 'hari'}`
                                            : `Sisa ${percent(menu.left_over, menu.prepared)} dari stok`}
                                    </p>
                                </div>
                                <dl className="grid grid-cols-3 @md:col-span-3 @md:grid-cols-subgrid @md:text-right">
                                    {([['Stok', menu.prepared], ['Terjual', menu.sold], ['Sisa', menu.left_over]] as const).map(([label, amount]) => (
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
            {hasOversold && <p className="mt-3 text-sm text-on-surface-variant">Terjual bisa melebihi stok karena pesanan mode darurat.</p>}
            {isAllBranches && <p className="mt-3 text-sm text-on-surface-variant">Stok tiap cabang dihitung sendiri: diisi di dua cabang pada tanggal yang sama berarti dua kali diisi.</p>}
        </section>
    );
}

export default function ReportStocks({ range }: { range: DateRange }) {
    const query = useReport<StockReport>('stocks', range);
    return (
        <>
            <ReportTop note="Hari ini belum dihitung karena masih berjalan." type="stocks" range={range} />
            <ReportPart query={query} failed="Pemakaian stok gagal dimuat.">
                {(report, shownRange) =>
                    report.menus.length === 0 ? (
                        <Empty icon="inventory_2" text={shownRange.from >= today() ? 'Rentang ini baru berisi hari ini. Pilih rentang yang mencakup kemarin atau sebelumnya.' : 'Belum ada stok yang diisi di rentang ini.'} />
                    ) : (
                        <StockUse report={report} />
                    )
                }
            </ReportPart>
        </>
    );
}
