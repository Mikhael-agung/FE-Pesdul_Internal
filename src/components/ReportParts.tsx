import { useId, useState, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { downloadError, downloadReport } from '../lib/download';
import { exportLabels, percent, rupiah } from '../lib/format';
import { TICKET_MOVE } from '../lib/motion';
import { detailedError } from '../lib/api';
import type { DateRange } from '../lib/report';
import type { ExportType } from '../lib/types';
import { Alert, buttonGhost, ErrorBox, Icon, Loading } from './ui';
import { text } from '../lib/language';

export const cardClass = 'min-w-0 rounded-2xl bg-surface-container-lowest p-5 sm:p-6';
export const reportButton = `${buttonGhost} whitespace-nowrap max-sm:flex-auto max-sm:px-2`;

/** `name` dipakai pembaca layar kalau teks tombolnya terlalu singkat. */
type Option<Id extends string> = { id: Id; label: string; name?: string };

export function Segmented<Id extends string>({ label, options, value, onChange }: { label: string; options: Option<Id>[]; value: Id; onChange: (id: Id) => void }) {
    const layoutId = useId();
    return (
        <div role="group" aria-label={label} className="flex flex-1 rounded-xl bg-surface-container px-1">
            {options.map((option) => (
                <button
                    key={option.id}
                    aria-pressed={value === option.id}
                    aria-label={option.name}
                    onClick={() => onChange(option.id)}
                    className="relative h-12 flex-1 whitespace-nowrap rounded-lg px-1.5 text-sm font-semibold sm:px-4"
                >
                    {value === option.id && <motion.span layoutId={layoutId} transition={TICKET_MOVE} className="absolute inset-x-0 inset-y-1 rounded-lg bg-surface-container-lowest" />}
                    <span className="relative">{option.label}</span>
                </button>
            ))}
        </div>
    );
}

/** Satu bagian laporan memuat dan gagal sendiri, supaya bagian lain tetap tampil. */
export function ReportPart<Report>({ query, failed, loading, children }: { query: UseQueryResult<{ range: DateRange; report: Report }>; failed: string; loading?: string; children: (report: Report, range: DateRange) => ReactNode }) {
    if (query.isError) {
        return (
            <div className={cardClass}>
                <ErrorBox text={`${failed} ${detailedError(query.error)}`} onRetry={() => query.refetch()} />
            </div>
        );
    }
    if (!query.data) return <Loading text={loading} />;
    return <div className={`flex min-w-0 flex-col gap-4 transition-opacity ${query.isPlaceholderData ? 'opacity-70' : ''}`}>{children(query.data.report, query.data.range)}</div>;
}

function DownloadButton({ type, isBusy, onClick }: { type: ExportType; isBusy: boolean; onClick: () => void }) {
    return (
        <button onClick={onClick} disabled={isBusy} className={reportButton}>
            <Icon name="download" />
            {isBusy ? text.reports.downloading : text.reports.download(exportLabels()[type].toLowerCase())}
        </button>
    );
}

/** Keterangan tab, tautan terkait, dan unduhan untuk tanggal yang sedang dipilih. */
export function ReportTop({ note, type, range, children }: { note: string; type?: ExportType; range: DateRange; children?: ReactNode }) {
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const download = async (chosen: ExportType) => {
        setIsBusy(true);
        setError(null);
        try {
            await downloadReport(chosen, range);
        } catch (failure) {
            setError(downloadError(failure));
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="max-w-3xl flex-1 basis-72 text-sm text-on-surface-variant">
                    {note}
                    {type && text.reports.excelHint}
                </p>
                {type && (
                    <div className="flex flex-wrap gap-2 max-sm:w-full">
                        {children}
                        <DownloadButton type={type} isBusy={isBusy} onClick={() => download(type)} />
                    </div>
                )}
            </div>
            {error && <Alert>{error}</Alert>}
        </>
    );
}

/** Pembagian satu jumlah: nama, rupiah, dan persennya tertulis, batangnya hanya membantu membandingkan. */
export function ShareBars({ rows, total }: { rows: { id: string; label: string; amount: number; detail: string }[]; total: number }) {
    return (
        <ul className="mt-4 flex flex-col gap-4">
            {rows.map((row) => (
                <li key={row.id} data-testid="share-row" className="digits">
                    <p className="flex justify-between gap-3 text-[15px]">
                        <span className="min-w-0 font-semibold wrap-anywhere">{row.label}</span>
                        <span className="whitespace-nowrap font-bold">{rupiah(row.amount)}</span>
                    </p>
                    <span className="mt-1.5 block h-2 rounded-full bg-surface-container" aria-hidden>
                        <span className="block h-full rounded-full bg-primary-container" style={{ width: `${total ? (row.amount / total) * 100 : 0}%` }} />
                    </span>
                    <p className="mt-1.5 text-sm text-on-surface-variant">
                        {percent(row.amount, total)}, {row.detail}
                    </p>
                </li>
            ))}
        </ul>
    );
}

export function ExpandButton({ total, shown, isExpanded, onToggle }: { total: number; shown: number; isExpanded: boolean; onToggle: () => void }) {
    if (total <= shown) return null;
    return (
        <button onClick={onToggle} className={`${buttonGhost} mt-3 w-full`}>
            {isExpanded ? text.reports.showLess : text.reports.showAll(total)}
        </button>
    );
}
