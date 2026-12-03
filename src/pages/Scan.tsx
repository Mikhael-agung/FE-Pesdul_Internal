import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Scanner } from '@yudiel/react-qr-scanner';
import { api, friendlyError } from '../lib/api';
import type { StaffOrder } from '../lib/types';
import { rupiah, spiceLabel } from '../lib/format';
import { Alert, btnGhost, btnPrimary, Icon, inputCls, TypeBadge } from '../components/ui';

type Ref = { qr_token: string } | { code: string };

/** I-03: lookup (pratinjau) -> konfirmasi scan. Lookup tidak mengubah status. */
export default function Scan() {
    const [params] = useSearchParams();
    const qc = useQueryClient();
    const [ref, setRef] = useState<Ref | null>(null);
    const [preview, setPreview] = useState<StaffOrder | null>(null);
    const [err, setErr] = useState('');
    const [camErr, setCamErr] = useState('');
    const [manual, setManual] = useState(params.get('code') ?? '');
    const [accepted, setAccepted] = useState<StaffOrder | null>(null);
    const busyLookup = useRef(false);
    const lastScan = useRef({ v: '', t: 0 });

    const lookup = useMutation({
        mutationFn: async (r: Ref) => (await api.get('/internal/orders/lookup', { params: r })).data.data as StaffOrder,
        onSuccess: (o, r) => {
            setPreview(o);
            setRef(r);
            setErr('');
        },
        onError: (e) => {
            setPreview(null);
            setErr(friendlyError(e));
        },
        onSettled: () => {
            busyLookup.current = false;
        },
    });

    const confirm = useMutation({
        mutationFn: async (r: Ref) => (await api.post('/internal/orders/scan', r)).data.data as StaffOrder,
        onSuccess: (o) => {
            setAccepted(o);
            setPreview(null);
            setErr('');
            qc.invalidateQueries({ queryKey: ['cashier-board'] });
        },
        onError: (e) => {
            setPreview(null);
            setErr(friendlyError(e));
        },
    });

    const doLookup = (r: Ref) => {
        if (busyLookup.current) return;
        busyLookup.current = true;
        setAccepted(null);
        lookup.mutate(r);
    };

    // Kode dari papan kasir (?code=) langsung dicari sekali.
    useEffect(() => {
        const c = params.get('code');
        if (c) doLookup({ code: c });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const reset = () => {
        setPreview(null);
        setRef(null);
        setErr('');
        setAccepted(null);
        setManual('');
    };

    const submitManual = (e: FormEvent) => {
        e.preventDefault();
        const c = manual.trim().toUpperCase();
        if (c) doLookup({ code: c });
    };

    const scanning = !preview && !accepted;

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
                                        const v = codes[0]?.rawValue;
                                        if (!v) return;
                                        // QR yang sama tetap di depan kamera: jangan kirim ulang tiap frame.
                                        const now = Date.now();
                                        if (v === lastScan.current.v && now - lastScan.current.t < 4000) return;
                                        lastScan.current = { v, t: now };
                                        doLookup({ qr_token: v });
                                    }}
                                    onError={(e) => {
                                        setCamErr(
                                            e.kind === 'permission-denied'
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
                                onChange={(e) => setManual(e.target.value)}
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
                        {preview.items.map((it, i) => (
                            <li key={i} className="py-3 text-sm">
                                <p className="font-semibold">
                                    {it.qty}× {it.name}
                                    {spiceLabel(it.spice_level) && (
                                        <span className="ml-2 rounded bg-secondary-fixed px-1.5 py-0.5 text-[11px] font-bold text-primary">{spiceLabel(it.spice_level)}</span>
                                    )}
                                </p>
                                {it.note && <p className="mt-0.5 text-xs italic text-on-surface-variant">“{it.note}”</p>}
                            </li>
                        ))}
                    </ul>
                    <p className="text-right font-headline font-extrabold">{rupiah(preview.total)}</p>
                    <div className="grid grid-cols-2 gap-2">
                        <button onClick={reset} className={btnGhost} disabled={confirm.isPending}>
                            Batal
                        </button>
                        <button onClick={() => confirm.mutate(ref)} className={btnPrimary} disabled={confirm.isPending}>
                            {confirm.isPending ? 'Memproses...' : 'Konfirmasi, kirim ke dapur'}
                        </button>
                    </div>
                </div>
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
