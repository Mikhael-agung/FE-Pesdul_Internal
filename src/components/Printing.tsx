import { useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStaff } from '../auth/StaffAuth';
import { usePrintDialog } from '../hooks/usePrintDialog';
import { connectPrinter, PRINT_WAYS, printBluetooth, printErrorText, REMEMBERS_PRINTER, savePrinter, shareReceipt, useIsPrinting, usePrinter, type Paper, type PrintWay } from '../lib/printer';
import { testLines, type PrintLine } from '../lib/receipt';
import { Alert, buttonGhost, buttonPrimary, Icon, Modal } from './ui';

export type PrintJob = {
    /** Diawali "Cetak". Kalau caranya berbagi, kata itu diganti "Bagikan". */
    label: string;
    /** Nama gambar saat dibagikan, tanpa akhiran. */
    fileName: string;
    lines: (columns: number) => PrintLine[];
    onPrinted?: () => void;
};

const ROW_MM = 2.4 * 1.4;

/** Struk di dialog cetak perangkat. Halamannya sepanjang isinya, supaya tidak terpotong jadi beberapa lembar. */
function ReceiptSheet({ lines, columns, paper, onDone }: { lines: PrintLine[]; columns: number; paper: Paper; onDone: () => void }) {
    usePrintDialog(onDone);
    const height = Math.ceil(lines.reduce((sum, { size = 1 }) => sum + size * ROW_MM, 12));

    return createPortal(
        <div className="print-sheet receipt-sheet" data-testid="receipt-sheet" style={{ width: `${columns * 1.5}mm` }}>
            {/* Tinggi minimal: halaman yang lebih lebar daripada tingginya dicetak miring. */}
            <style>{`@page { size: ${paper}mm ${Math.max(height, paper + 10)}mm; margin: 4mm 0 0; }`}</style>
            {lines.map(({ text, isBold, size }, index) => (
                <p key={index} style={{ fontWeight: isBold ? 700 : undefined, ...(size && { fontSize: `${size}em`, textAlign: 'center' }) }}>
                    {text || ' '}
                </p>
            ))}
        </div>,
        document.body,
    );
}

const WAY_TEXT: Record<PrintWay, { label: string; text: string }> = {
    bluetooth: { label: 'Printer Bluetooth', text: 'Langsung dari aplikasi ini ke printer struk.' },
    dialog: { label: 'Dialog cetak', text: 'Lewat menu cetak HP atau komputer. Untuk printer yang sudah terpasang di sana, atau aplikasi printer seperti RawBT di Android.' },
    share: { label: 'Bagikan struk', text: 'Kirim gambar struk ke aplikasi lain, misalnya aplikasi bawaan printer.' },
};
const PAPERS: Paper[] = [58, 80];
const optionClass = (isSelected: boolean) => `flex cursor-pointer items-start gap-3 rounded-lg p-3 ${isSelected ? 'bg-secondary-fixed' : 'bg-surface-container-low'}`;
const radioClass = 'mt-0.5 h-5 w-5 shrink-0 accent-primary';

function BluetoothPrinter() {
    const { device } = usePrinter();
    const isPrinting = useIsPrinting();
    const [isConnecting, setIsConnecting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const connect = async (showsAll: boolean) => {
        setErrorMessage('');
        setIsConnecting(true);
        try {
            await connectPrinter(showsAll);
        } catch (error) {
            setErrorMessage(printErrorText(error));
        } finally {
            setIsConnecting(false);
        }
    };

    return (
        <div className="flex flex-col gap-2">
            <p role="status" className="text-sm wrap-anywhere">
                {isConnecting ? 'Menghubungkan...' : device ? <>Printer: <strong>{device.name}</strong></> : 'Belum ada printer yang terhubung. Nyalakan printernya, lalu tekan tombol di bawah.'}
            </p>
            {errorMessage && <Alert>{errorMessage}</Alert>}
            <button type="button" onClick={() => void connect(false)} disabled={isPrinting} className={device ? buttonGhost : buttonPrimary}>
                <Icon name="bluetooth" />
                {device ? 'Ganti printer' : 'Hubungkan printer'}
            </button>
            <button type="button" onClick={() => void connect(true)} disabled={isPrinting} className="min-h-11 text-left text-sm font-semibold underline disabled:opacity-50">
                Tampilkan semua perangkat Bluetooth
            </button>
            <p className="text-sm text-on-surface-variant">
                Pakai ini kalau printernya tidak muncul di daftar.
                {!REMEMBERS_PRINTER && ' Browser ini meminta printer dipilih lagi setiap kali aplikasi dibuka ulang.'}
            </p>
        </div>
    );
}

/** Pengaturan printer perangkat ini. Langsung tersimpan saat diubah, tanpa server. */
export function PrinterSettings() {
    const { staff } = useStaff();
    const { way, paper, canPrint } = usePrinter();
    const id = useId();

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
                <p id={`${id}-way`} className="text-sm font-semibold">
                    Cara mencetak
                </p>
                {!PRINT_WAYS.includes('bluetooth') && (
                    <p className="text-sm text-on-surface-variant">
                        Browser ini tidak bisa menyambung langsung ke printer Bluetooth, jadi pakai dialog cetak{PRINT_WAYS.includes('share') && ' atau bagikan struk'}.
                    </p>
                )}
                <div role="radiogroup" aria-labelledby={`${id}-way`} className="flex flex-col gap-2">
                    {PRINT_WAYS.map((option) => (
                        <label key={option} className={optionClass(way === option)}>
                            <input type="radio" name={`${id}-way`} checked={way === option} onChange={() => savePrinter({ way: option })} className={radioClass} />
                            <span>
                                <span className="block font-bold">{WAY_TEXT[option].label}</span>
                                <span className="block text-sm text-on-surface-variant">{WAY_TEXT[option].text}</span>
                            </span>
                        </label>
                    ))}
                </div>
            </div>

            {way === 'bluetooth' && <BluetoothPrinter />}

            <div className="flex flex-col gap-2">
                <p id={`${id}-paper`} className="text-sm font-semibold">
                    Lebar kertas
                </p>
                <div role="radiogroup" aria-labelledby={`${id}-paper`} className="grid grid-cols-2 gap-2">
                    {PAPERS.map((option) => (
                        <label key={option} className={optionClass(paper === option)}>
                            <input type="radio" name={`${id}-paper`} checked={paper === option} onChange={() => savePrinter({ paper: option })} className={radioClass} />
                            <span className="font-bold">{option} mm</span>
                        </label>
                    ))}
                </div>
            </div>

            {canPrint && <PrintActions isInSettings jobs={[{ label: 'Cetak percobaan', fileName: 'percobaan', lines: (columns) => testLines(staff!.company.name, columns) }]} />}
        </div>
    );
}

export function PrinterDialog({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
    return (
        <Modal title="Printer struk" onClose={onClose}>
            <div className="flex flex-col gap-5">
                <PrinterSettings />
                {children}
            </div>
        </Modal>
    );
}

type Result = { tone: 'busy' | 'done' | 'error'; text: string; job: PrintJob };

/** Tombol cetak beserta pesannya. Kalau printer belum diatur, pengaturannya dibuka dulu. */
export function PrintActions({ jobs, isInSettings = false }: { jobs: PrintJob[]; isInSettings?: boolean }) {
    const { way, paper, columns, canPrint, isReady } = usePrinter();
    const isPrinting = useIsPrinting();
    const [asking, setAsking] = useState<PrintJob | null>(null);
    const [sheet, setSheet] = useState<{ openedAt: number; lines: PrintLine[] } | null>(null);
    const [result, setResult] = useState<Result | null>(null);
    const labelOf = (job: PrintJob) => (way === 'share' ? job.label.replace('Cetak', 'Bagikan') : job.label);

    const start = async (job: PrintJob) => {
        const lines = job.lines(columns);
        if (way === 'dialog') {
            // Tidak semua browser memberi tahu kapan dialognya ditutup, jadi yang ditahan hanya tekanan ganda.
            if (sheet && Date.now() - sheet.openedAt < 1000) return;
            setResult(null);
            setSheet({ openedAt: Date.now(), lines });
            job.onPrinted?.();
            return;
        }
        setResult(way === 'bluetooth' ? { tone: 'busy', text: 'Mengirim ke printer...', job } : null);
        try {
            const isSent = await (way === 'share' ? shareReceipt(lines, columns, `${job.fileName}.png`) : printBluetooth(lines));
            setResult(isSent && way === 'bluetooth' ? { tone: 'done', text: 'Sudah dikirim ke printer.', job } : null);
            if (isSent) job.onPrinted?.();
        } catch (error) {
            setResult({ tone: 'error', text: printErrorText(error), job });
        }
    };

    return (
        <div className="flex w-full flex-col gap-2 text-left">
            <div className="flex flex-wrap gap-2">
                {jobs.map((job) => (
                    <button key={job.label} type="button" onClick={() => (isReady || isInSettings ? void start(job) : setAsking(job))} disabled={isPrinting} className={`${buttonGhost} flex-1 whitespace-nowrap`}>
                        <Icon name={way === 'share' ? 'share' : 'print'} />
                        {labelOf(job)}
                    </button>
                ))}
            </div>
            <p role="status" className={`text-sm font-semibold empty:hidden ${result?.tone === 'done' ? 'text-ready' : ''}`}>
                {result && result.tone !== 'error' ? result.text : ''}
            </p>
            {result?.tone === 'error' && (
                <>
                    <Alert>{result.text}</Alert>
                    {!isInSettings && (
                        <button type="button" onClick={() => setAsking(result.job)} className="min-h-11 self-start text-sm font-semibold underline">
                            Atur printer
                        </button>
                    )}
                </>
            )}
            {asking && (
                <PrinterDialog onClose={() => setAsking(null)}>
                    <button
                        type="button"
                        onClick={() => {
                            // Pilihan bawaan ikut tersimpan, supaya berikutnya langsung mencetak.
                            savePrinter();
                            setAsking(null);
                            void start(asking);
                        }}
                        disabled={!canPrint || isPrinting}
                        className={buttonPrimary}
                    >
                        {labelOf(asking)}
                    </button>
                </PrinterDialog>
            )}
            {sheet && <ReceiptSheet key={sheet.openedAt} lines={sheet.lines} columns={columns} paper={paper} onDone={() => setSheet(null)} />}
        </div>
    );
}
