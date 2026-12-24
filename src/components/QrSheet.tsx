import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { qrValue, tableLabel } from '../lib/tableQr';
import type { Company, DiningTable } from '../lib/types';

export function TableQr({ company, table, size }: { company: Company; table: DiningTable; size: number }) {
    return <QRCodeSVG value={qrValue(company, table)} size={size} level="M" marginSize={2} title={`QR ${tableLabel(table)}`} data-qr={qrValue(company, table)} />;
}

/** Lembar cetak. Hanya terlihat di kertas, lalu dilepas setelah dialog cetak ditutup. */
export function QrSheet({ company, tables, onDone }: { company: Company; tables: DiningTable[]; onDone: () => void }) {
    const onDoneRef = useRef(onDone);
    useEffect(() => {
        onDoneRef.current = onDone;
    });
    useEffect(() => {
        const finish = () => onDoneRef.current();
        window.addEventListener('afterprint', finish);
        // Ditunda supaya lembarnya sudah tergambar, dan StrictMode tidak membuka dialog cetak dua kali.
        const timer = setTimeout(() => window.print());
        return () => {
            clearTimeout(timer);
            window.removeEventListener('afterprint', finish);
        };
    }, []);

    return createPortal(
        <div className="print-sheet" data-testid="print-sheet">
            {tables.map((table) => (
                <section key={table.id} className="print-card">
                    <p className="text-lg font-bold">{company.name}</p>
                    <p className="call-name text-5xl">{tableLabel(table)}</p>
                    <TableQr company={company} table={table} size={230} />
                    <p className="text-base">Scan untuk pesan</p>
                </section>
            ))}
        </div>,
        document.body,
    );
}
