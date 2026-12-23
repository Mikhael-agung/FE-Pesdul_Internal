import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Scanner } from '@yudiel/react-qr-scanner';
import { api, friendlyError, parseError } from '../lib/api';
import type { OrderItem, StaffOrder } from '../lib/types';
import { addonText, rupiah, spiceLabel } from '../lib/format';
import { Alert, btnGhost, btnPrimary, Icon, inputCls, TypeBadge } from '../components/ui';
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

/** I-03: lookup (pratinjau) -> konfirmasi scan. Lookup tidak mengubah status. */
export default function Scan() {
    const [params] = useSearchParams();
    const queryClient = useQueryClient();
    const [ref, setRef] = useState<Ref | null>(null);
    const [preview, setPreview] = useState<StaffOrder | null>(null);
    const [err, setErr] = useState('');
    const [camErr, setCamErr] = useState('');
    const [manual, setManual] = useState(params.get('code') ?? '');
    const [accepted, setAccepted] = useState<StaffOrder | null>(null);
    const [editing, setEditing] = useState(false);
    const busyLookup = useRef(false);
    const lastScan = useRef({ value: '', timestamp: 0 });

    const lookup = useMutation({
        mutationFn: lookupOrder,
        onSuccess: (foundOrder, orderRef) => {
            setPreview(foundOrder);
            setRef(orderRef);
            setErr('');
        },
        onError: (error) => {
            setPreview(null);
            setErr(friendlyError(error));
        },
        onSettled: () => {
            busyLookup.current = false;
        },
    });

    // Pesan error yang sedang tampil dibiarkan, supaya kasir tetap tahu kenapa pesanan ditolak.
    const refreshStock = useMutation({ mutationFn: lookupOrder, onSuccess: setPreview, onError: (error) => setErr(friendlyError(error)) });

    const confirm = useMutation({
        mutationFn: async ({ orderRef, isPaymentReceived }: { orderRef: Ref; isPaymentReceived: boolean }) =>
            (await api.post('/internal/orders/scan', isPaymentReceived ? { ...orderRef, payment_received: true } : orderRef)).data.data as StaffOrder,
        onSuccess: (acceptedOrder) => {
            setAccepted(acceptedOrder);
            setPreview(null);
            setErr('');
            queryClient.invalidateQueries({ queryKey: ['cashier-board'] });
        },
        // Tetap di pratinjau supaya kasir lihat alasan gagal, bukan terlempar ke kamera.
        onError: (error, { orderRef }) => {
            setErr(friendlyError(error));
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
        setErr('');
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

    return (
        <div className="mx-auto flex max-w-xl flex-col gap-4">
            <div className="flex items-center gap-2">
                <Link to="/kasir" aria-label="Kembali" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-container-high">
                    <Icon name="arrow_back" />
                </Link>
                <h1 className="font-headline text-xl font-extrabold">Scan QR Pesanan</h1>
            </div>

            {err && <Alert>{err}</Alert>}

            {scanning && (
                <>
                    <div className="overflow-hidden rounded-3xl bg-inverse-surface">
                        {camErr ? (
                            <div className="flex aspect-square flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white">
                                <Icon name="no_photography" size={40} />
                                {camErr}
                            </div>
                        ) : (
                            <div className="aspect-square">
                                <Scanner
                                    paused={lookup.isPending}
                                    constraints={{ facingMode: 'environment' }}
                                    formats={['qr_code']}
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
                                        setCamErr(
                                            cameraError.kind === 'permission-denied'
                                                ? 'Akses kamera ditolak. Izinkan kamera di browser, atau pakai kode manual di bawah.'
                                                : 'Kamera tidak bisa dibuka. Pakai kode manual di bawah.',
                                        );
                                    }}
                                />
                            </div>
                        )}
                    </div>
                    {lookup.isPending && <p className="text-center text-sm text-on-surface-variant">Memeriksa pesanan...</p>}

                    <form onSubmit={submitManual} className="flex flex-col gap-2 rounded-2xl bg-surface-container-lowest p-3 shadow-sm">
                        <label htmlFor="manual-code" className="text-sm font-semibold">
                            Kode manual (cadangan)
                        </label>
                        <div className="flex gap-2">
                            <input
                                id="manual-code"
                                value={manual}
                                onChange={(changeEvent) => setManual(changeEvent.target.value)}
                                placeholder="PSD-251025-0007"
                                className={inputCls}
                                autoCapitalize="characters"
                            />
                            <button type="submit" disabled={!manual.trim() || lookup.isPending} className={btnPrimary}>
                                Cari
                            </button>
                        </div>
                    </form>
                </>
            )}

            {preview && ref && (
                <div className="flex flex-col gap-4 rounded-3xl bg-surface-container-lowest p-5 shadow-sm" data-testid="scan-preview">
                    <div>
                        <p className="text-xs text-on-surface-variant">{preview.code}</p>
                        <p className="font-headline text-2xl font-extrabold">{preview.customer_name}</p>
                    </div>
                    <TypeBadge type={preview.order_type} large />
                    <ul className="divide-y divide-surface-container-high rounded-2xl bg-surface-container-low px-4">
                        {preview.items.map((orderItem, itemIndex) => (
                            <li key={itemIndex} className="py-3 text-sm">
                                <p className="font-semibold">
                                    {orderItem.qty}× {orderItem.name}
                                    {spiceLabel(orderItem.spice_level) && (
                                        <span className="ml-2 rounded bg-secondary-fixed px-1.5 py-0.5 text-[11px] font-bold text-primary">{spiceLabel(orderItem.spice_level)}</span>
                                    )}
                                </p>
                                {orderItem.addons.length > 0 && <p className="mt-0.5 text-xs text-on-surface-variant">{addonText(orderItem.addons)}</p>}
                                {orderItem.note && <p className="mt-0.5 text-xs italic text-on-surface-variant">“{orderItem.note}”</p>}
                                {orderItem.available !== undefined && (
                                    <p className={`mt-1 text-xs font-bold ${orderItem.available ? 'text-green-700' : 'text-error'}`}>{stockLabel(orderItem, preview.items)}</p>
                                )}
                            </li>
                        ))}
                    </ul>
                    {hasUnavailable && <Alert>Ada makanan yang habis atau stoknya kurang. Ganti dulu sebelum menerima uang.</Alert>}
                    {canEdit && (
                        <div className="flex flex-wrap gap-2">
                            <button onClick={() => setEditing(true)} disabled={confirm.isPending} className={`${btnGhost} flex-1`}>
                                <Icon name="swap_horiz" />
                                Ganti makanan
                            </button>
                            {hasUnavailable && (
                                <button
                                    onClick={() => {
                                        setErr('');
                                        refreshStock.mutate(ref);
                                    }}
                                    disabled={refreshStock.isPending}
                                    className={`${btnGhost} flex-1`}
                                >
                                    <Icon name="refresh" />
                                    Cek ulang stok
                                </button>
                            )}
                        </div>
                    )}
                    {preview.requires_payment ? (
                        <div className="rounded-2xl bg-secondary-fixed p-4 text-center" data-testid="scan-amount-due">
                            <p className="text-xs text-on-surface-variant">Bayar di kasir. Terima pembayaran:</p>
                            <p className="font-headline text-2xl font-extrabold">{rupiah(preview.amount_due ?? preview.total)}</p>
                        </div>
                    ) : (
                        <p className="text-right font-headline font-extrabold">{rupiah(preview.total)}</p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                        <button onClick={reset} className={btnGhost} disabled={confirm.isPending}>
                            Batal
                        </button>
                        <button
                            onClick={() => confirm.mutate({ orderRef: ref, isPaymentReceived: !!preview.requires_payment })}
                            className={btnPrimary}
                            disabled={confirm.isPending || refreshStock.isPending || hasUnavailable}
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
                        setPreview(updatedOrder);
                        setErr('');
                        setEditing(false);
                    }}
                />
            )}

            {accepted && (
                <div className="flex flex-col items-center gap-3 rounded-3xl bg-green-50 p-6 text-center" data-testid="scan-success">
                    <span className="icon text-green-700" style={{ fontSize: 48 }}>
                        check_circle
                    </span>
                    <p className="font-headline text-lg font-extrabold">Pesanan masuk dapur</p>
                    <p className="text-sm text-on-surface-variant">
                        {accepted.customer_name} · {accepted.code}
                    </p>
                    <div className="mt-2 grid w-full grid-cols-2 gap-2">
                        <Link to="/kasir" className={btnGhost}>
                            Ke papan
                        </Link>
                        <button onClick={reset} className={btnPrimary}>
                            Scan lagi
                        </button>
                    </div>
                </div>
            )}

            {err && !scanning && (
                <button onClick={reset} className={btnPrimary}>
                    Scan ulang
                </button>
            )}
        </div>
    );
}