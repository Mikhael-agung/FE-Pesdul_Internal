import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { usePrintDialog } from '../hooks/usePrintDialog';
import { qrValue, tableLabel } from '../lib/tableQr';
import { INDONESIAN } from '../lib/textIndonesian';
import type { Company, DiningTable } from '../lib/types';

export function TableQr({ company, table, size }: { company: Company; table: DiningTable; size: number }) {
    return <QRCodeSVG value={qrValue(company, table)} size={size} level="M" marginSize={2} title={`QR ${tableLabel(table)}`} data-qr={qrValue(company, table)} />;
}

/** Lembar cetak, selalu berbahasa Indonesia karena ditempel untuk pelanggan. Hanya terlihat di kertas, lalu dilepas setelah dialog cetak ditutup. */
export function QrSheet({ company, tables, onDone }: { company: Company; tables: DiningTable[]; onDone: () => void }) {
    usePrintDialog(onDone);

    return createPortal(
        <div className="print-sheet" data-testid="print-sheet">
            {tables.map((table) => (
                <section key={table.id} className="print-card">
                    <p className="text-lg font-bold">{company.name}</p>
                    <p className="call-name text-5xl">{tableLabel(table, INDONESIAN)}</p>
                    <TableQr company={company} table={table} size={230} />
                    <p className="text-base">Scan untuk pesan</p>
                </section>
            ))}
        </div>,
        document.body,
    );
}
