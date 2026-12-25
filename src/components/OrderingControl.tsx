import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useStaff } from '../auth/StaffAuth';
import { api, friendlyError } from '../lib/api';
import type { Ordering } from '../lib/types';
import { buttonGhost, buttonPrimary, Icon, inputClass, Modal } from './ui';

const clock = (time: string) => time.replace(':', '.');

function describe({ open, reason, reopens, open_time, close_time }: Ordering) {
    if (open) return close_time ? `Tutup otomatis jam ${clock(close_time)}.` : 'Tanpa jadwal, tutup hanya lewat tombol.';
    if (reason === 'hours') return `Di luar jam buka ${clock(open_time!)} sampai ${clock(close_time!)}. Buka lagi ${reopens}.`;
    return reopens ? `Ditutup manual. Buka lagi otomatis ${reopens}.` : 'Ditutup manual sampai dibuka lagi.';
}

/** Jam buka berlaku tiap hari. Kosongkan lewat "Hapus jadwal" kalau cabang hanya mau pakai tombol. */
function OpeningHours({ status, onSaved }: { status: Ordering; onSaved: (status: Ordering) => void }) {
    const [draft, setDraft] = useState<{ open: string; close: string } | null>(null);
    const saved = { open: status.open_time ?? '', close: status.close_time ?? '' };
    const value = draft ?? saved;
    const save = useMutation({
        mutationFn: async (hours: { open_time: string | null; close_time: string | null }) =>
            (await api.put('/internal/settings/opening-hours', hours)).data.data as Ordering,
        onSuccess: (data) => {
            onSaved(data);
            setDraft(null);
        },
    });
    const isUnchanged = value.open === saved.open && value.close === saved.close;

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                save.mutate({ open_time: value.open, close_time: value.close });
            }}
            className="flex flex-wrap items-end gap-3 border-t border-current/10 pt-3"
        >
            {(['open', 'close'] as const).map((key) => (
                <label key={key} className="flex flex-col gap-1 text-sm">
                    {key === 'open' ? 'Jam buka' : 'Jam tutup'}
                    <input type="time" value={value[key]} onChange={(event) => setDraft({ ...value, [key]: event.target.value })} className={`${inputClass} w-36`} />
                </label>
            ))}
            <button type="submit" disabled={isUnchanged || !value.open || !value.close || save.isPending} className={buttonGhost}>
                Pasang jadwal
            </button>
            {saved.open && (
                <button type="button" disabled={save.isPending} onClick={() => save.mutate({ open_time: null, close_time: null })} className="h-11 px-2 text-sm font-semibold underline">
                    Hapus jadwal
                </button>
            )}
            <p className="w-full text-xs opacity-80">Berlaku tiap hari, waktu WIB. Jam tutup boleh melewati tengah malam.</p>
            {save.isError && <p role="alert" className="w-full text-sm text-error">{friendlyError(save.error)}</p>}
        </form>
    );
}

/** Tombol tutup/buka penerimaan pesanan cabang ini. */
export function OrderingControl({ editHours = false }: { editHours?: boolean }) {
    const { staff, branch } = useStaff();
    const queryClient = useQueryClient();
    const queryKey = ['ordering', branch];
    const statusQuery = useQuery({
        queryKey,
        // Super Admin di "Semua cabang" tidak punya satu cabang untuk ditutup.
        enabled: staff?.role !== 'super_admin' || !!branch,
        refetchInterval: 30_000,
        queryFn: async () => (await api.get('/internal/settings/ordering')).data.data as Ordering,
    });
    const [isAsking, setIsAsking] = useState(false);
    const setStatus = (status: Ordering) => queryClient.setQueryData(queryKey, status);
    const toggle = useMutation({
        mutationFn: async (closed: boolean) => (await api.put('/internal/settings/ordering', { closed })).data.data as Ordering,
        onSuccess: (status) => {
            setStatus(status);
            setIsAsking(false);
        },
    });
    const status = statusQuery.data;

    if (!status) return null;

    return (
        <section
            aria-label="Penerimaan pesanan"
            className={`flex flex-col gap-3 rounded-2xl p-4 transition-colors ${status.open ? 'bg-surface-container-lowest' : 'bg-error-container text-on-error-container'}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                    <Icon name={status.open ? 'storefront' : 'do_not_disturb_on'} size={28} />
                    <div className="min-w-0">
                        <p aria-live="polite" className="font-headline font-bold">{status.open ? 'Menerima pesanan' : 'Pesanan ditutup'}</p>
                        <p className="text-sm opacity-80">{describe(status)}</p>
                    </div>
                </div>
                {status.open && (
                    <button type="button" onClick={() => { toggle.reset(); setIsAsking(true); }} className={buttonGhost}>
                        Tutup pesanan
                    </button>
                )}
                {status.reason === 'manual' && (
                    <button type="button" disabled={toggle.isPending} onClick={() => toggle.mutate(false)} className={buttonPrimary}>
                        Buka pesanan
                    </button>
                )}
            </div>
            {toggle.isError && !isAsking && <p role="alert" className="text-sm text-error">{friendlyError(toggle.error)}</p>}
            {editHours && <OpeningHours status={status} onSaved={setStatus} />}

            <AnimatePresence>
                {isAsking && (
                    <Modal title="Tutup pesanan?" onClose={() => setIsAsking(false)}>
                        <p className="mb-4 text-sm text-on-surface">
                            Pelanggan tidak bisa memesan atau mengambil antrean di cabang ini. Pesanan yang sudah masuk tetap diproses.
                        </p>
                        {toggle.isError && <p role="alert" className="mb-3 text-sm text-error">{friendlyError(toggle.error)}</p>}
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setIsAsking(false)} className={buttonGhost}>Batal</button>
                            <button type="button" disabled={toggle.isPending} onClick={() => toggle.mutate(true)} className={buttonPrimary}>
                                Ya, tutup
                            </button>
                        </div>
                    </Modal>
                )}
            </AnimatePresence>
        </section>
    );
}
