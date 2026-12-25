import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Scanner } from '@yudiel/react-qr-scanner';
import { api, friendlyError, parseError } from '../lib/api';
import { receiptLines, receiptPayment } from '../lib/receipt';
import type { CashierPayment, OrderItem, StaffOrder } from '../lib/types';
import { addonText, rupiah, spiceLabel } from '../lib/format';
import { useStaff } from '../auth/StaffAuth';
import '../lib/scanner';
import { Alert, buttonGhost, buttonPrimary, Icon, inputClass, TableBadge, TypeBadge } from '../components/ui';
import { OrderTable } from '../components/OrderTable';
import { PrintActions } from '../components/Printing';
import { OrderCode } from '../components/Rail';
import { useIsTableSaving } from '../hooks/useIsTableSaving';
import { EASE_OUT } from '../lib/motion';
import ReplaceItems from './ReplaceItems';

type Ref = { qr_token: string } | { code: string };

const lookupOrder = async (orderRef: Ref) => (await api.post('/internal/orders/lookup', orderRef)).data.data as StaffOrder;

/** Stok satu menu dibagi semua baris menu itu. */
function stockLabel(item: OrderItem, items: OrderItem[]) {
    const remaining = item.stock_remaining ?? 0;
    if (item.available) return `Sisa ${remaining}`;
    if (remaining === 0) return 'Habis';
    const ordered = items.filter((other) => other.menu_id === item.menu_id).reduce((sum, other) => sum + other.qty, 0);
    return ordered > remaining ? `Tidak cukup, sisa ${remaining}` : 'Tidak dijual lagi';
}

const CASHIER_PAYMENTS: { id: CashierPayment; label: string }[] = [
    { id: 'cash', label: 'Tunai' },
    { id: 'qris', label: 'QRIS' },
    { id: 'card', label: 'Kartu' },
];

/** Tidak ada yang terpilih dari awal: pilihan bawaan membuat kasir lupa menggantinya. */
function PaymentChoice({ value, onChange }: { value: CashierPayment | null; onChange: (payment: CashierPayment) => void }) {
    return (
        <div className="flex flex-col gap-2">
            <p id="cashier-payment" className="font-bold">
                Uang diterima lewat apa?
            </p>
            <div role="radiogroup" aria-labelledby="cashier-payment" className="grid grid-cols-3 gap-2">
                {CASHIER_PAYMENTS.map(({ id, label }) => (
                    <label key={id} className={`flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-lg px-1 font-bold ${value === id ? 'bg-secondary-fixed ring-2 ring-primary' : 'bg-surface-container-low'}`}>
                        <input type="radio" name="cashier-payment" checked={value === id} onChange={() => onChange(id)} className="h-5 w-5 shrink-0 accent-primary" />
                        {label}
                    </label>
                ))}
            </div>
        </div>
    );
}

/** I-03: lookup (pratinjau) -> konfirmasi scan. Lookup tidak mengubah status. */
export default function Scan() {
    const [params] = useSearchParams();
    const queryClient = useQueryClient();
    const { staff } = useStaff();
    const [ref, setRef] = useState<Ref | null>(null);
    const [preview, setPreview] = useState<StaffOrder | null>(null);
    const [errorMessage, setErrorMessage] = useState('');
    const [cameraMessage, setCameraMessage] = useState('');
    const [manual, setManual] = useState(params.get('code') ?? '');
    const [accepted, setAccepted] = useState<StaffOrder | null>(null);
    const [editing, setEditing] = useState(false);
    const [cashierPayment, setCashierPayment] = useState<CashierPayment | null>(null);
    const busyLookup = useRef(false);
    const lastScan = useRef({ value: '', timestamp: 0 });
    const isTableSaving = useIsTableSaving(preview?.code);

    /** Jawaban yang datang setelah kasir menekan Batal atau membuka pesanan lain diabaikan. */
    const updatePreview = (updated: StaffOrder) => setPreview((current) => (current?.code === updated.code ? updated : current));

    const lookup = useMutation({
        mutationFn: lookupOrder,
        onSuccess: (foundOrder, orderRef) => {
            setPreview(foundOrder);
            setRef(orderRef);
            setCashierPayment(null);
            setErrorMessage('');
        },
        onError: (error) => {
            setPreview(null);
            setErrorMessage(friendlyError(error));
        },
        onSettled: () => {
            busyLookup.current = false;
        },
    });

    // Pesan error yang sedang tampil dibiarkan, supaya kasir tetap tahu kenapa pesanan ditolak.
    const refreshStock = useMutation({ mutationFn: lookupOrder, onSuccess: updatePreview, onError: (error) => setErrorMessage(friendlyError(error)) });

    const confirm = useMutation({
        mutationFn: async ({ orderRef, payment }: { orderRef: Ref; payment: CashierPayment | null }) =>
            (await api.post('/internal/orders/scan', payment ? { ...orderRef, payment_received: true, cashier_payment: payment } : orderRef)).data.data as StaffOrder,
        onSuccess: (acceptedOrder, { payment }) => {
            // Server versi lama belum mengirim balik cara bayarnya.
            setAccepted({ ...acceptedOrder, cashier_payment: acceptedOrder.cashier_payment ?? payment });
            setPreview(null);
            setErrorMessage('');
            queryClient.invalidateQueries({ queryKey: ['cashier-board'] });
        },
        // Tetap di pratinjau supaya kasir lihat alasan gagal, bukan terlempar ke kamera.
        onError: (error, { orderRef }) => {
            setErrorMessage(friendlyError(error));
            if (parseError(error).code === 'STOCK_INSUFFICIENT') refreshStock.mutate(orderRef);
        },
    });

    const doLookup = (orderRef: Ref) => {
        if (busyLookup.current) return;
        busyLookup.current = true;
        setAccepted(null);
        lookup.mutate(orderRef);
    };

    // Kode dari papan kasir (?code=) langsung dicari sekali.
    useEffect(() => {
        const codeFromBoard = params.get('code');
        if (codeFromBoard) doLookup({ code: codeFromBoard });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const reset = () => {
        setPreview(null);
        setRef(null);
        setErrorMessage('');
        setCameraMessage('');
        setAccepted(null);
        setManual('');
    };

    const submitManual = (submitEvent: FormEvent) => {
        submitEvent.preventDefault();
        const manualCode = manual.trim().toUpperCase();
        if (manualCode) doLookup({ code: manualCode });
    };

    const scanning = !preview && !accepted;
    const canEdit = preview?.payment_method === 'cashier' && !!preview.requires_payment;
    const hasUnavailable = !!preview?.items.some((item) => item.available === false);
    const isPaymentMissing = !!preview?.requires_payment && !cashierPayment;

    const receiptOf = (order: StaffOrder, columns: number) =>
        receiptLines(
            {
                companyName: staff!.company.name,
                branch: staff!.branch!,
                code: order.code,
                paidAt: order.paid_at ?? order.scanned_at ?? new Date().toISOString(),
                cashierName: order.cashier_name ?? staff!.name,
                orderType: order.order_type,
                tableNumber: order.table_number,
                items: order.items,
                total: order.total,
                payment: receiptPayment(order.payment_method, order.cashier_payment),
            },
            columns,
        );

    return (
        <div className="mx-auto flex max-w-xl flex-col gap-4">
            <div className="flex items-center gap-2">
                <Link to="/kasir" aria-label="Kembali" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-container-high">
                    <Icon name="arrow_back" />
                </Link>
                <h1 className="font-headline text-xl font-extrabold">Scan QR Pesanan</h1>
            </div>

            {errorMessage && <Alert>{errorMessage}</Alert>}

            {scanning && (
                <>
                    <div className="overflow-hidden rounded-lg bg-inverse-surface">
                        {cameraMessage ? (
                            <div className="flex aspect-square flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white">
                                <Icon name="no_photography" size={40} />
                                {cameraMessage}
                                {/* Pesannya dihapus = pemindai dipasang ulang dan kamera dibuka lagi. */}
                                <button onClick={() => setCameraMessage('')} className={`${buttonGhost} mt-2`}>
                                    <Icon name="refresh" />
                                    Coba lagi
                                </button>
                            </div>
                        ) : (
                            <div className="relative aspect-square">
                                <Scanner
                                    paused={lookup.isPending}
                                    constraints={{ facingMode: 'environment' }}
                                    formats={['qr_code']}
                                    components={{ finder: false }}
                                    onScan={(codes) => {
                                        const scannedValue = codes[0]?.rawValue;
                                        if (!scannedValue) return;
                                        // QR yang sama tetap di depan kamera: jangan kirim ulang tiap frame.
                                        const now = Date.now();
                                        if (scannedValue === lastScan.current.value && now - lastScan.current.timestamp < 4000) return;
                                        lastScan.current = { value: scannedValue, timestamp: now };
                                        doLookup({ qr_token: scannedValue });
                                    }}
                                    onError={(cameraError) => {
                                        setCameraMessage(
                                            cameraError.kind === 'permission-denied'
                                                ? 'Akses kamera ditolak. Izinkan kamera di browser lalu coba lagi, atau pakai kode manual di bawah.'
                                                : 'Kamera tidak bisa dibuka. Coba lagi, atau pakai kode manual di bawah.',
                                        );
                                    }}
                                />
                                <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 text-white" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden>
                                    <path d="M18 30V18h12M70 18h12v12M82 70v12H70M30 82H18V70" />
                                </svg>
                            </div>
                        )}
                    </div>
                    {lookup.isPending && <p className="text-center text-sm text-on-surface-variant">Memeriksa pesanan...</p>}

                    <form onSubmit={submitManual} className="flex flex-col gap-2 rounded-lg bg-surface-container-lowest p-3">
                        <label htmlFor="manual-code" className="text-sm font-semibold">
                            Kode manual (cadangan)
                        </label>
                        <div className="flex gap-2">
                            <input
                                id="manual-code"
                                value={manual}
                                onChange={(changeEvent) => setManual(changeEvent.target.value)}
                                placeholder="PSD-251025-0007"
                                className={inputClass}
                                autoCapitalize="characters"
                            />
                            <button type="submit" disabled={!manual.trim() || lookup.isPending} className={buttonPrimary}>
                                Cari
                            </button>
                        </div>
                    </form>
                </>
            )}

            {preview && ref && (
                <div className="ticket flex flex-col gap-4 p-5" data-testid="scan-preview">
                    <div>
                        <OrderCode code={preview.code} />
                        <p className="call-name mt-1.5 text-4xl wrap-anywhere">{preview.customer_name}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <TableBadge number={preview.table_number} type={preview.order_type} large />
                        <TypeBadge type={preview.order_type} large />
                    </div>
                    <OrderTable order={preview} onChanged={updatePreview} />
                    <ul className="divide-y divide-surface-container-high rounded-lg bg-surface-container-low px-4">
                        {preview.items.map((orderItem, itemIndex) => (
                            <li key={itemIndex} className="py-3 text-sm wrap-anywhere">
                                <p className="font-semibold">
                                    {orderItem.qty}× {orderItem.name}
                                    {spiceLabel(orderItem.spice_level) && (
                                        <span className="ml-2 rounded bg-secondary-fixed px-1.5 py-0.5 text-[11px] font-bold text-primary">{spiceLabel(orderItem.spice_level)}</span>
                                    )}
                                </p>
                                {orderItem.addons.length > 0 && <p className="mt-0.5 text-xs text-on-surface-variant">{addonText(orderItem.addons)}</p>}
                                {orderItem.note && <p className="mt-0.5 text-xs italic text-on-surface-variant">“{orderItem.note}”</p>}
                                {orderItem.available !== undefined && (
                                    <p className={`mt-1 text-xs font-bold ${orderItem.available ? 'text-ready' : 'text-error'}`}>{stockLabel(orderItem, preview.items)}</p>
                                )}
                            </li>
                        ))}
                    </ul>
                    {hasUnavailable && <Alert>Ada makanan yang habis atau stoknya kurang. Ganti dulu sebelum menerima uang.</Alert>}
                    {canEdit && (
                        <div className="flex flex-wrap gap-2">
                            <button onClick={() => setEditing(true)} disabled={confirm.isPending || isTableSaving} className={`${buttonGhost} flex-1`}>
                                <Icon name="swap_horiz" />
                                Ganti makanan
                            </button>
                            {hasUnavailable && (
                                <button
                                    onClick={() => {
                                        setErrorMessage('');
                                        refreshStock.mutate(ref);
                                    }}
                                    disabled={refreshStock.isPending || isTableSaving}
                                    className={`${buttonGhost} flex-1`}
                                >
                                    <Icon name="refresh" />
                                    Cek ulang stok
                                </button>
                            )}
                        </div>
                    )}
                    {preview.requires_payment ? (
                        <>
                            <div className="rounded-lg bg-secondary-fixed p-4 text-center" data-testid="scan-amount-due">
                                <p className="text-xs text-on-surface-variant">Bayar di kasir. Terima pembayaran:</p>
                                <p className="font-headline text-2xl font-extrabold">{rupiah(preview.amount_due ?? preview.total)}</p>
                            </div>
                            <PaymentChoice value={cashierPayment} onChange={setCashierPayment} />
                            {isPaymentMissing && (
                                <p id="payment-hint" className="text-sm text-on-surface-variant">
                                    Pilih Tunai, QRIS, atau Kartu dulu, baru pesanan bisa dikirim ke dapur.
                                </p>
                            )}
                        </>
                    ) : (
                        <p className="text-right font-headline font-extrabold">{rupiah(preview.total)}</p>
                    )}
                    {/* Tulisan tombolnya panjang, jadi di HP masing-masing selebar layar. */}
                    <div className="flex flex-col-reverse gap-2 sm:grid sm:grid-cols-2">
                        <button onClick={reset} className={buttonGhost} disabled={confirm.isPending}>
                            Batal
                        </button>
                        <button
                            onClick={() => confirm.mutate({ orderRef: ref, payment: preview.requires_payment ? cashierPayment : null })}
                            className={buttonPrimary}
                            disabled={confirm.isPending || refreshStock.isPending || isTableSaving || hasUnavailable || isPaymentMissing}
                            aria-describedby={isPaymentMissing ? 'payment-hint' : undefined}
                        >
                            {confirm.isPending ? 'Memproses...' : preview.requires_payment ? 'Uang diterima, kirim ke dapur' : 'Konfirmasi, kirim ke dapur'}
                        </button>
                    </div>
                </div>
            )}

            {preview && editing && (
                <ReplaceItems
                    order={preview}
                    onClose={() => setEditing(false)}
                    onSaved={(updatedOrder) => {
                        updatePreview(updatedOrder);
                        setErrorMessage('');
                        setEditing(false);
                    }}
                />
            )}

            {accepted && (
                <motion.div
                    initial={{ y: 24, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                    className="ticket flex flex-col items-center gap-3 p-6 text-center"
                    data-testid="scan-success"
                >
                    <svg viewBox="0 0 48 48" width={56} height={56} className="text-ready" aria-hidden>
                        <circle cx="24" cy="24" r="22" fill="currentColor" />
                        <motion.path
                            d="M14 25l7 7 13-15"
                            fill="none"
                            stroke="#fff"
                            strokeWidth="4.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={{ pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.3, delay: 0.12, ease: EASE_OUT }}
                        />
                    </svg>
                    <p className="text-2xl font-extrabold">Pesanan masuk dapur</p>
                    <p className="text-sm text-on-surface-variant">
                        {accepted.customer_name}, {accepted.code}
                    </p>
                    <div className="mt-2 w-full">
                        <PrintActions jobs={[{ label: 'Cetak struk', fileName: `struk-${accepted.code}`, lines: (columns) => receiptOf(accepted, columns) }]} />
                    </div>
                    <div className="grid w-full grid-cols-2 gap-2">
                        <Link to="/kasir" className={buttonGhost}>
                            Ke papan
                        </Link>
                        <button onClick={reset} className={buttonPrimary}>
                            Scan lagi
                        </button>
                    </div>
                </motion.div>
            )}

            {errorMessage && !scanning && (
                <button onClick={reset} className={buttonPrimary}>
                    Scan ulang
                </button>
            )}
        </div>
    );
}
