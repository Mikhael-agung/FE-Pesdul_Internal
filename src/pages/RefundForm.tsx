import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { useFocusOnMount } from '../hooks/useFocusOnMount';
import { api, detailedError, isUnanswered } from '../lib/api';
import { addonText, REFUND_METHOD_LABEL, rupiah } from '../lib/format';
import type { RefundMethod, TransactionDetail } from '../lib/types';
import { ChoiceTiles, type Choice } from '../components/ChoiceTiles';
import { Alert, buttonGhost, buttonPrimary, Icon, inputClass, stepButton } from '../components/ui';

const METHODS = (Object.keys(REFUND_METHOD_LABEL) as RefundMethod[]).map((id): Choice<RefundMethod> => ({ id, label: REFUND_METHOD_LABEL[id] }));
const MIN_CODE = 6;
const MIN_PIN = 4;
const digits = (text: string) => text.replace(/\D/g, '');

type Line = TransactionDetail['items'][number] & { left: number; price: number; chosen: number };

function RefundLine({ line, onChange }: { line: Line; onChange: (qty: number) => void }) {
    return (
        <li className="flex items-center gap-2 rounded-lg bg-surface-container-low p-3">
            <div className="min-w-0 flex-1 wrap-anywhere">
                <p className="text-sm font-semibold">{line.name}</p>
                {line.addons.length > 0 && <p className="text-xs text-on-surface-variant">{addonText(line.addons)}</p>}
                <p className="digits mt-0.5 text-xs text-on-surface-variant">
                    {rupiah(line.price)}, {line.left > 0 ? `dibeli ${line.qty}` : 'sudah direfund semua'}
                    {line.left > 0 && line.refunded_qty > 0 && `, ${line.refunded_qty} sudah direfund`}
                </p>
            </div>
            <button type="button" onClick={() => onChange(line.chosen - 1)} disabled={line.chosen === 0} aria-label={`Kurangi ${line.name}`} className={`${stepButton} bg-surface-container-lowest`}>
                <Icon name="remove" />
            </button>
            <span className="digits w-6 text-center font-bold">{line.chosen}</span>
            <button type="button" onClick={() => onChange(line.chosen + 1)} disabled={line.chosen >= line.left} aria-label={`Tambah ${line.name}`} className={`${stepButton} bg-surface-container-lowest`}>
                <Icon name="add" />
            </button>
        </li>
    );
}

/** `requestId` tetap sama sampai refundnya tercatat, jadi kiriman ulang tidak dihitung dua kali. */
export function RefundForm({ transaction, requestId, onBack }: { transaction: TransactionDetail; requestId: string; onBack: () => void }) {
    const { staff } = useStaff();
    const queryClient = useQueryClient();
    const headingRef = useFocusOnMount<HTMLHeadingElement>();
    const [picked, setPicked] = useState<Record<number, number>>({});
    const [method, setMethod] = useState<RefundMethod | null>(null);
    const [reason, setReason] = useState('');
    const [restocks, setRestocks] = useState(false);
    const [approver, setApprover] = useState({ code: '', pin: '' });

    // isPending baru berubah setelah layar digambar ulang, jadi klik ganda yang cepat masih bisa lolos.
    const isSending = useRef(false);

    const needsApproval = staff?.role === 'kasir';
    const lines = transaction.items.map((item): Line => {
        const left = item.qty - item.refunded_qty;
        return { ...item, left, price: item.subtotal / item.qty, chosen: Math.min(picked[item.id] ?? 0, left) };
    });
    const chosen = lines.filter((line) => line.chosen > 0);
    const amount = chosen.reduce((sum, line) => sum + line.chosen * line.price, 0);

    const send = useMutation({
        mutationFn: async () =>
            (
                await api.post(`/internal/transactions/${encodeURIComponent(transaction.code)}/refunds`, {
                    request_id: requestId,
                    items: chosen.map((line) => ({ order_item_id: line.id, qty: line.chosen })),
                    method,
                    reason: reason.trim(),
                    ...(restocks && transaction.can_restock && { restock: true }),
                    ...(needsApproval && { approver_code: approver.code, approver_pin: approver.pin }),
                })
            ).data.data as TransactionDetail,
        onSuccess: (updated) => {
            queryClient.setQueryData(['transaction', transaction.code], updated);
            // Daftar, laporan, stok, dan papan ikut berubah.
            return queryClient.invalidateQueries();
        },
        onError: () => {
            setApprover((current) => ({ ...current, pin: '' }));
            // Bisa jadi sudah tercatat, atau isinya sudah berubah dari perangkat lain.
            return queryClient.invalidateQueries({ queryKey: ['transaction', transaction.code] });
        },
        onSettled: () => {
            isSending.current = false;
        },
    });

    const missing = [
        [chosen.length === 0, 'Pilih makanan yang direfund.'],
        [amount === 0, 'Makanan yang dipilih gratis, jadi tidak ada uang yang dikembalikan.'],
        [!method, 'Pilih uangnya dikembalikan lewat apa.'],
        [!reason.trim(), 'Isi alasan refund.'],
        [needsApproval && (approver.code.length < MIN_CODE || approver.pin.length < MIN_PIN), 'Minta admin mengisi kode dan PIN-nya.'],
    ].find(([isMissing]) => isMissing)?.[1];

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (missing || isSending.current) return;
        isSending.current = true;
        send.mutate();
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-5">
            <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                    <h3 ref={headingRef} tabIndex={-1} className="font-bold focus:outline-none">
                        Makanan yang direfund
                    </h3>
                    <button type="button" onClick={() => setPicked(Object.fromEntries(lines.map((line) => [line.id, line.left])))} className={buttonGhost}>
                        Pilih semua
                    </button>
                </div>
                <ul className="flex flex-col gap-2">
                    {lines.map((line) => (
                        <RefundLine key={line.id} line={line} onChange={(qty) => setPicked((current) => ({ ...current, [line.id]: qty }))} />
                    ))}
                </ul>
            </section>

            <div className="flex flex-col gap-2">
                <ChoiceTiles question="Uang dikembalikan lewat apa?" options={METHODS} value={method} onChange={setMethod} />
                <p className="text-sm text-on-surface-variant">
                    {transaction.payment_method === 'cashier'
                        ? 'Aplikasi hanya mencatat. Uangnya diserahkan langsung ke pelanggan.'
                        : 'Pesanan ini dibayar lewat aplikasi, dan uangnya tidak kembali otomatis. Serahkan atau transfer sendiri ke pelanggan.'}
                </p>
            </div>

            <label className="flex flex-col gap-1.5 font-bold">
                Alasan refund
                <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} className={`${inputClass} font-normal`} />
            </label>

            {transaction.can_restock && (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
                    <input type="checkbox" checked={restocks} onChange={(event) => setRestocks(event.target.checked)} className="h-5 w-5 shrink-0 accent-primary" />
                    Belum dimasak, kembalikan stoknya
                </label>
            )}

            {needsApproval && (
                <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 font-bold">Persetujuan admin cabang</legend>
                    <div className="grid grid-cols-2 gap-3">
                        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                            Kode admin
                            <input inputMode="numeric" autoComplete="off" maxLength={20} value={approver.code} onChange={(event) => setApprover({ ...approver, code: digits(event.target.value) })} className={inputClass} />
                        </label>
                        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                            PIN admin
                            {/* one-time-code: perangkat kasir tidak ditawari menyimpan PIN milik admin. */}
                            <input type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={approver.pin} onChange={(event) => setApprover({ ...approver, pin: digits(event.target.value) })} className={inputClass} />
                        </label>
                    </div>
                </fieldset>
            )}

            {send.isError && !send.isPending && (
                <Alert>{isUnanswered(send.error) ? 'Jawaban server tidak sampai. Tekan lagi tombol refundnya. Kalau tadi sudah tercatat, tidak akan dihitung dua kali.' : detailedError(send.error)}</Alert>
            )}
            <div className="flex flex-col gap-2">
                {missing && (
                    <p id="refund-hint" className="text-sm text-on-surface-variant">
                        {missing}
                    </p>
                )}
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                    <button type="button" onClick={onBack} disabled={send.isPending} className={buttonGhost}>
                        Kembali
                    </button>
                    <button type="submit" disabled={!!missing || send.isPending} aria-describedby={missing ? 'refund-hint' : undefined} className={buttonPrimary}>
                        {send.isPending ? 'Mencatat...' : amount > 0 ? `Refund ${rupiah(amount)}` : 'Refund'}
                    </button>
                </div>
            </div>
        </form>
    );
}
