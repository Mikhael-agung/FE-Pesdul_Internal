import { useQuery } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { api } from '../lib/api';
import type { CallableTable } from '../lib/types';
import { Empty, ErrorBox, Loading } from './ui';
import { text } from '../lib/language';

/** Tombol meja makan yang aktif di cabang ini. `unavailable`: nomor meja yang tidak bisa dipilih, beserta alasannya. Meja yang sedang ditawarkan ke antrean selalu tidak bisa dipilih. */
export function TableChoices({ unavailable, isBusy, onPick }: { unavailable: Record<string, string>; isBusy: boolean; onPick: (table: CallableTable) => void }) {
    const { staff } = useStaff();
    const tablesQuery = useQuery({
        queryKey: ['waitlist', 'tables'],
        queryFn: async () => (await api.get('/internal/waitlist/tables')).data.data as CallableTable[],
    });
    if (tablesQuery.isLoading) return <Loading />;
    if (tablesQuery.isError) return <ErrorBox onRetry={() => tablesQuery.refetch()} />;
    if (!tablesQuery.data?.length)
        return <Empty icon="table_restaurant" text={staff?.role === 'kasir' ? text.tables.noneAskAdmin : text.tables.noneAddThere} />;

    return (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {tablesQuery.data.map((table) => {
                const reason = unavailable[table.number] ?? (table.is_offered ? text.tables.offered : undefined);
                return (
                    <li key={table.id}>
                        <button
                            onClick={() => onPick(table)}
                            disabled={!!reason || isBusy}
                            aria-label={text.tables.choice(table.number, reason ? `, ${reason.toLowerCase()}` : '')}
                            className="press flex h-20 w-full flex-col items-center justify-center rounded-lg bg-surface-container-high hover:bg-outline-variant disabled:opacity-45"
                        >
                            <span className="call-name digits text-3xl">{table.number}</span>
                            {reason && <span className="text-xs">{reason}</span>}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}
