import { useId, useState, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { useSearchParams, type NavigateOptions } from 'react-router-dom';
import { TICKET_MOVE } from '../../lib/motion';
import { canLoad, isComplete, isTooLong, lastDays, lastMonths, lastWeeks, MAX_DAYS, PERIOD_LABEL, rangeLabel, readDate, today, type DateRange } from '../../lib/report';
import type { RevenuePeriod } from '../../lib/types';
import { Segmented } from '../../components/ReportParts';
import { Alert, Icon, inputClass } from '../../components/ui';
import ReportKitchen from './ReportKitchen';
import ReportMenus from './ReportMenus';
import ReportStocks from './ReportStocks';
import Revenue from './Revenue';

const TABS = [
    { id: 'pendapatan', label: 'Pendapatan' },
    { id: 'menu', label: 'Menu' },
    { id: 'dapur', label: 'Dapur' },
    { id: 'stok', label: 'Stok' },
];
const PRESETS: { id: string; label: string; period: RevenuePeriod; range: () => DateRange }[] = [
    { id: '7d', label: '7 hari', period: 'daily', range: () => lastDays(7) },
    { id: '30d', label: '30 hari', period: 'daily', range: () => lastDays(30) },
    { id: '12w', label: '12 minggu', period: 'weekly', range: () => lastWeeks(12) },
    { id: '12m', label: '12 bulan', period: 'monthly', range: () => lastMonths(12) },
];
const CUSTOM = { id: 'custom', label: 'Pilih', name: 'Pilih tanggal' };

function Tabs({ open, panelId, onOpen }: { open: string; panelId: string; onOpen: (id: string) => void }) {
    const move = (event: KeyboardEvent<HTMLDivElement>) => {
        // Dari tab yang difokus, bukan yang terbuka: alamat halaman menyusul sesaat setelah tombol panah ditekan.
        const at = TABS.findIndex((option) => (event.target as HTMLElement).id === `${panelId}-${option.id}`);
        const target = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        const next = TABS[(target + TABS.length) % TABS.length];
        onOpen(next.id);
        document.getElementById(`${panelId}-${next.id}`)?.focus();
    };
    return (
        <div role="tablist" aria-label="Bagian laporan" onKeyDown={move} className="flex border-b border-outline-variant">
            {TABS.map(({ id, label }) => (
                <button
                    key={id}
                    id={`${panelId}-${id}`}
                    role="tab"
                    aria-selected={open === id}
                    aria-controls={panelId}
                    tabIndex={open === id ? 0 : -1}
                    onClick={() => onOpen(id)}
                    className={`relative h-12 flex-auto whitespace-nowrap px-3 text-[15px] font-semibold sm:flex-none sm:px-5 ${open === id ? '' : 'text-on-surface-variant hover:text-on-surface'}`}
                >
                    {label}
                    {open === id && <motion.span layoutId={`${panelId}-line`} transition={TICKET_MOVE} className="absolute inset-x-0 -bottom-px h-[3px] rounded-t bg-primary-container" />}
                </button>
            ))}
        </div>
    );
}

function DateFields({ range, onChange }: { range: DateRange; onChange: (range: DateRange) => void }) {
    // Alamat halaman diperbarui sesaat setelah diketik. Tanpa salinan ini, tahun yang belum selesai diketik terhapus.
    const [draft, setDraft] = useState(range);
    const [seen, setSeen] = useState(range);
    if (seen.from !== range.from || seen.to !== range.to) {
        setSeen(range);
        setDraft(range);
    }
    const change = (next: DateRange) => {
        setDraft(next);
        onChange(next);
    };
    return (
        <>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Dari
                <input type="date" value={draft.from} max={draft.to || today()} onChange={(event) => change({ ...draft, from: event.target.value })} className={`${inputClass} w-40`} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Sampai
                <input type="date" value={draft.to} min={draft.from || undefined} max={today()} onChange={(event) => change({ ...draft, to: event.target.value })} className={`${inputClass} w-40`} />
            </label>
        </>
    );
}

/** Tab dan tanggal disimpan di alamat halaman, supaya tahan muat ulang, tombol kembali, dan ganti cabang. */
export default function Reports() {
    const [params, setParams] = useSearchParams();
    const queryClient = useQueryClient();
    const panelId = useId();

    const change = (next: Record<string, string | null>, options?: NavigateOptions) =>
        setParams((current) => {
            for (const [name, value] of Object.entries(next)) {
                if (value === null) current.delete(name);
                else current.set(name, value);
            }
            return current;
        }, options);

    const open = TABS.find((option) => option.id === params.get('tab'))?.id ?? TABS[0].id;
    const isCustom = params.has('from') || params.has('to');
    const preset = PRESETS.find((option) => option.id === params.get('range')) ?? PRESETS[1];
    const range = isCustom ? { from: readDate(params.get('from')), to: readDate(params.get('to')) } : preset.range();
    const group = params.get('group');
    const customPeriod = group === 'weekly' || group === 'monthly' ? group : 'daily';

    const choose = (id: string) => (id === CUSTOM.id ? change({ ...preset.range(), range: null }) : change({ range: id, from: null, to: null, group: null }));

    return (
        <div className="flex flex-col gap-4">
            {/* Di HP tombol perbarui naik ke samping judul, supaya kelima pilihan rentang muat. */}
            <div className="flex flex-wrap items-end gap-x-2 gap-y-4">
                <div className="mr-auto">
                    <h1 className="call-name text-4xl">Laporan</h1>
                    {canLoad(range) && <p className="mt-1.5 text-[15px] text-on-surface-variant">{rangeLabel(range)}</p>}
                </div>
                <div className="flex max-sm:order-last max-sm:w-full">
                    <Segmented label="Rentang laporan" options={[...PRESETS, CUSTOM]} value={isCustom ? CUSTOM.id : preset.id} onChange={choose} />
                </div>
                <button
                    onClick={() => queryClient.invalidateQueries({ queryKey: ['reports'] })}
                    disabled={!canLoad(range)}
                    aria-label="Perbarui laporan"
                    className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface-container hover:bg-surface-container-high disabled:opacity-50"
                >
                    <Icon name="refresh" />
                </button>
            </div>

            {isCustom && (
                <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-surface-container-lowest p-4">
                    <DateFields range={range} onChange={(next) => change(next, { replace: true })} />
                    {open === 'pendapatan' && (
                        <label className="flex flex-col gap-1.5 text-sm font-semibold">
                            Kelompokkan
                            <select value={customPeriod} onChange={(event) => change({ group: event.target.value }, { replace: true })} className={`${inputClass} w-40`}>
                                {Object.entries(PERIOD_LABEL).map(([id, label]) => (
                                    <option key={id} value={id}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                </div>
            )}

            <Tabs open={open} panelId={panelId} onOpen={(id) => id !== open && change({ tab: id })} />

            <div role="tabpanel" id={panelId} aria-labelledby={`${panelId}-${open}`} className="flex flex-col gap-4">
                {!isComplete(range) && <Alert>Isi tanggal awal dan akhir. Tanggal awal tidak boleh melewati tanggal akhir.</Alert>}
                {isTooLong(range) && <Alert>Rentang paling panjang {MAX_DAYS} hari.</Alert>}
                {/* Hanya tab yang terbuka yang terpasang, jadi tab lain belum meminta datanya. */}
                {canLoad(range) && open === 'pendapatan' && <Revenue range={range} period={isCustom ? customPeriod : preset.period} />}
                {canLoad(range) && open === 'menu' && <ReportMenus range={range} />}
                {canLoad(range) && open === 'dapur' && <ReportKitchen range={range} />}
                {canLoad(range) && open === 'stok' && <ReportStocks range={range} />}
            </div>
        </div>
    );
}
