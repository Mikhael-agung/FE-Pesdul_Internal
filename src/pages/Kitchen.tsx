import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, friendlyError } from '../lib/api';
import { useKitchenQueue } from '../hooks/useStaffOrders';
import { useNow } from '../hooks/useNow';
import { addonText, elapsed, spiceLabel, timeOnly } from '../lib/format';
import { Alert, btnPrimary, Empty, ErrorBox, Icon, Loading, TypeBadge } from '../components/ui';
import type { KitchenCard } from '../lib/types';

function Card({ c, index, onDone, busy }: { c: KitchenCard; index: number; onDone: () => void; busy: boolean }) {
    const now = useNow();
    const dine = c.order_type === 'dine_in';
    return (
        <li
            data-testid="kitchen-card"
            className={`flex flex-col gap-3 rounded-3xl border-l-8 bg-surface-container-lowest p-4 shadow-sm ${dine ? 'border-primary' : 'border-inverse-surface'}`}
        >
            <div className="flex items-start justify-between gap-2">
                <div>
                    <p className="text-xs font-semibold text-on-surface-variant">Antrean #{index + 1}</p>
                    <p className="font-headline text-lg font-extrabold">{c.code}</p>
                </div>
                <TypeBadge type={c.order_type} large />
            </div>
            <ul className="flex flex-col gap-2">
                {c.items.map((it, i) => (
                    <li key={i} className="rounded-xl bg-surface-container-low px-3 py-2">
                        <p className="text-base font-bold">
                            <span className="mr-1 text-primary">{it.qty}×</span>
                            {it.name}
                            {spiceLabel(it.spice_level) && (
                                <span className="ml-2 rounded bg-secondary-fixed px-2 py-0.5 text-xs font-bold text-primary">{spiceLabel(it.spice_level)}</span>
                            )}
                        </p>
                        {it.addons.length > 0 && <p className="mt-1 text-sm font-semibold">{addonText(it.addons)}</p>}
                        {it.note && (
                            <p className="mt-1 flex items-start gap-1 text-sm font-semibold text-error">
                                <Icon name="sticky_note_2" size={16} />
                                {it.note}
                            </p>
                        )}
                    </li>
                ))}
            </ul>
            <div className="mt-auto flex items-center justify-between gap-3">
                <p className="text-xs text-on-surface-variant">
                    Masuk {timeOnly(c.scanned_at)} · {elapsed(c.scanned_at, now)}
                </p>
                <button onClick={onDone} disabled={busy} className={btnPrimary}>
                    <Icon name="done_all" />
                    Selesai
                </button>
            </div>
        </li>
    );
}

export default function Kitchen() {
    const qc = useQueryClient();
    const q = useKitchenQueue();
    const [err, setErr] = useState('');

    const complete = useMutation({
        mutationFn: async (code: string) => (await api.post(`/internal/orders/${code}/complete`)).data.data,
        onSuccess: (_d, code) => {
            setErr('');
            // card langsung hilang tanpa menunggu polling berikutnya
            qc.setQueryData<KitchenCard[]>(['kitchen-queue'], (old) => old?.filter((c) => c.code !== code));
        },
        onError: (e) => setErr(friendlyError(e)),
        onSettled: () => qc.invalidateQueries({ queryKey: ['kitchen-queue'] }),
    });

    const list = q.data ?? [];

    return (
        <div className="flex flex-col gap-4">
            <h1 className="flex items-center gap-2 font-headline text-xl font-extrabold">
                <Icon name="skillet" />
                Antrean Dapur
                <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-sm font-bold text-orange-800">{list.length}</span>
            </h1>
            {err && <Alert>{err}</Alert>}
            {q.isLoading && <Loading />}
            {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
            {q.isSuccess && list.length === 0 && <Empty icon="soup_kitchen" text="Tidak ada pesanan." />}
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {list.map((c, i) => (
                    <Card key={c.code} c={c} index={i} busy={complete.isPending && complete.variables === c.code} onDone={() => complete.mutate(c.code)} />
                ))}
            </ul>
        </div>
    );
}
