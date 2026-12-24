import { useState, type Ref } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useNow } from '../hooks/useNow';
import { POLL_MS } from '../hooks/useStaffOrders';
import { api, friendlyError } from '../lib/api';
import { elapsed } from '../lib/format';
import { TICKET_MOVE } from '../lib/motion';
import type { CallableTable, WaitlistEntry } from '../lib/types';
import { TableChoices } from '../components/TableChoices';
import { Alert, btnGhost, btnPrimary, ErrorBox, Icon, Loading, Modal } from '../components/ui';

const ERRORS = { NOT_FOUND: 'Nomor ini sudah tidak ada di antrean.' };

function Countdown({ until }: { until: string }) {
    const now = useNow(1000);
    const seconds = Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000));
    return (
        <span className={`digits rounded px-2 py-1 text-lg font-extrabold ${seconds <= 60 ? 'bg-error text-white' : 'bg-late text-on-late'}`}>
            <span className="sr-only">Sisa waktu datang </span>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
        </span>
    );
}

function TablePicker({ entry, taken, onClose }: { entry: WaitlistEntry; taken: string[]; onClose: () => void }) {
    const qc = useQueryClient();
    const call = useMutation({
        mutationFn: async (table: CallableTable) => api.post(`/internal/waitlist/${entry.id}/call`, { dining_table_id: table.id }),
        onSuccess: onClose,
        onSettled: () => qc.invalidateQueries({ queryKey: ['waitlist'] }),
    });

    return (
        <Modal title={`Panggil nomor ${entry.number}`} onClose={onClose}>
            <div className="flex flex-col gap-4">
                <p className="text-[15px]">
                    <strong>{entry.customer_name}</strong>, {entry.party_size} orang. Pilih meja yang kosong dan cukup.
                </p>
                {call.isError && <Alert>{friendlyError(call.error, ERRORS)}</Alert>}
                <TableChoices unavailable={Object.fromEntries(taken.map((number) => [number, 'Ditawarkan']))} isBusy={call.isPending} onPick={(table) => call.mutate(table)} />
            </div>
        </Modal>
    );
}

function EntryCard({ entry, isBusy, onCall, onConfirm, onSkip, ref }: { entry: WaitlistEntry; isBusy: boolean; onCall: () => void; onConfirm: () => void; onSkip: () => void; ref?: Ref<HTMLLIElement> }) {
    const now = useNow();
    const isCalled = entry.status === 'called';
    return (
        <motion.li
            ref={ref}
            layout="position"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, pointerEvents: 'none', transition: { duration: 0.16 } }}
            transition={TICKET_MOVE}
            data-testid="waitlist-entry"
            className="flex flex-col gap-4 rounded-2xl bg-surface-container-lowest p-5"
        >
            <div className="flex items-start gap-4">
                <p className="call-name digits min-w-14 text-6xl">{entry.number}</p>
                <div className="min-w-0 flex-1">
                    <p className="text-lg font-bold leading-snug wrap-anywhere">{entry.customer_name}</p>
                    <p className="text-[15px] text-on-surface-variant">
                        {entry.party_size} orang, menunggu {elapsed(entry.created_at, now)}
                    </p>
                </div>
                {isCalled && entry.call_expires_at && <Countdown until={entry.call_expires_at} />}
            </div>
            {isCalled && <p className="text-[15px]">Ditawari <strong>Meja {entry.table_number}</strong>. Konfirmasi setelah orangnya datang.</p>}
            <div className="flex gap-2">
                {isCalled ? (
                    <button onClick={onConfirm} disabled={isBusy} aria-label={`Konfirmasi nomor ${entry.number}`} className={`${btnPrimary} flex-1`}>
                        Sudah datang
                    </button>
                ) : (
                    <button onClick={onCall} disabled={isBusy} aria-label={`Panggil nomor ${entry.number}`} className={`${btnPrimary} flex-1`}>
                        <Icon name="campaign" />
                        Panggil
                    </button>
                )}
                <button onClick={onSkip} disabled={isBusy} aria-label={`Lewati nomor ${entry.number}`} className={btnGhost}>
                    Lewati
                </button>
            </div>
        </motion.li>
    );
}

/** Antrean makan di tempat saat restoran penuh. */
export default function Waitlist() {
    const qc = useQueryClient();
    const [calling, setCalling] = useState<WaitlistEntry | null>(null);

    const q = useQuery({
        queryKey: ['waitlist'],
        queryFn: async () => (await api.get('/internal/waitlist')).data.data as WaitlistEntry[],
        refetchInterval: POLL_MS,
    });
    const settle = { onSettled: () => qc.invalidateQueries({ queryKey: ['waitlist'] }) };
    const confirmEntry = useMutation({ mutationFn: async (id: string) => api.post(`/internal/waitlist/${id}/confirm`), ...settle });
    const skip = useMutation({ mutationFn: async (id: string) => api.delete(`/internal/waitlist/${id}`), ...settle });
    const isBusy = confirmEntry.isPending || skip.isPending;
    const failed = confirmEntry.error ?? skip.error;

    const askSkip = (entry: WaitlistEntry) => {
        const next = entry.status === 'called' ? ` Meja ${entry.table_number} langsung ditawarkan ke nomor berikutnya.` : '';
        if (!confirm(`Lewati nomor ${entry.number} (${entry.customer_name})? Nomornya keluar dari antrean.${next}`)) return;
        confirmEntry.reset();
        skip.mutate(entry.id);
    };

    const list = q.data ?? [];
    const called = list.filter((e) => e.status === 'called');
    const waiting = list.filter((e) => e.status === 'waiting');
    const people = waiting.reduce((sum, e) => sum + e.party_size, 0);
    const sections = [
        { title: 'Sedang dipanggil', entries: called, empty: 'Belum ada nomor yang dipanggil.' },
        { title: 'Menunggu', entries: waiting, empty: 'Tidak ada yang menunggu. Pelanggan bisa mengantre saat makan di tempat ditandai penuh.' },
    ];

    return (
        <div className="flex flex-col gap-5">
            <div>
                <h1 className="call-name text-4xl">Antrean Meja</h1>
                {waiting.length > 0 && (
                    <p className="digits mt-1.5 text-[15px] text-on-surface-variant">
                        {waiting.length} nomor menunggu, {people} orang
                    </p>
                )}
            </div>
            {failed && <Alert>{friendlyError(failed, ERRORS)}</Alert>}
            {q.isLoading && <Loading />}
            {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
            {q.data &&
                sections.map((s) => (
                    <section key={s.title} aria-label={s.title}>
                        <h2 className="mb-3 text-lg font-bold">
                            {s.title} <span className="digits font-semibold text-on-surface-variant">{s.entries.length}</span>
                        </h2>
                        <ul className="relative grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                            <AnimatePresence initial={false} mode="popLayout">
                                {s.entries.map((e) => (
                                    <EntryCard
                                        key={e.id}
                                        entry={e}
                                        isBusy={isBusy}
                                        onCall={() => setCalling(e)}
                                        onConfirm={() => {
                                            skip.reset();
                                            confirmEntry.mutate(e.id);
                                        }}
                                        onSkip={() => askSkip(e)}
                                    />
                                ))}
                            </AnimatePresence>
                        </ul>
                        {s.entries.length === 0 && <p className="text-[15px] text-on-surface-variant">{s.empty}</p>}
                    </section>
                ))}
            {calling && <TablePicker entry={calling} taken={called.flatMap((e) => e.table_number ?? [])} onClose={() => setCalling(null)} />}
        </div>
    );
}
