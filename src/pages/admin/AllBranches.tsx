/** Tampilan "Semua cabang" untuk halaman yang datanya per cabang. Hanya untuk dilihat; mengubahnya setelah cabang dipilih. */
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { buttonGhost, ErrorBox, Loading } from '../../components/ui';
import { MenuSearch } from '../../components/MenuSearch';
import { useBranches } from '../../hooks/useBranches';
import { api } from '../../lib/api';
import { typeLabel } from '../../lib/format';
import { matchesSearch } from '../../lib/search';
import type { Branch, DiningTable, OrderType, StockRow, WaitlistEntry } from '../../lib/types';

type Sections<Data> = { title: string; toolbar?: ReactNode; queryKey: string; url: string; refetchInterval?: number; children: (data: Data) => ReactNode };

function BranchSection<Data>({ branch, queryKey, url, refetchInterval, children }: Omit<Sections<Data>, 'title' | 'toolbar'> & { branch: Branch }) {
    const { setBranch } = useStaff();
    const query = useQuery({
        queryKey: [queryKey, branch.code],
        refetchInterval,
        queryFn: async () => (await api.get(url, { headers: { 'X-Branch': branch.code } })).data.data as Data,
    });
    return (
        <section aria-label={branch.name} className="flex flex-col gap-3 border-t-4 border-outline-variant pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="min-w-0 text-2xl font-extrabold wrap-anywhere">
                    {branch.name}
                    {!branch.is_active && <span className="text-base font-semibold text-on-surface-variant"> (nonaktif)</span>}
                </h2>
                <button onClick={() => setBranch(branch.code)} className={buttonGhost}>
                    Kelola cabang ini
                </button>
            </div>
            {query.isLoading && <Loading />}
            {query.isError && <ErrorBox onRetry={() => query.refetch()} />}
            {query.data && children(query.data)}
        </section>
    );
}

function BranchSections<Data>({ title, toolbar, ...section }: Sections<Data>) {
    const { data: branches = [] } = useBranches();
    return (
        <div className="flex flex-col gap-6">
            <h1 className="call-name text-4xl">{title}</h1>
            {toolbar}
            {branches.map((branch) => (
                <BranchSection key={branch.id} branch={branch} {...section} />
            ))}
        </div>
    );
}

const empty = (text: string) => <p className="text-[15px] text-on-surface-variant">{text}</p>;

export function AllStocks() {
    const [search, setSearch] = useState('');
    return (
        <BranchSections<StockRow[]> title="Stok Hari Ini" toolbar={<MenuSearch value={search} onChange={setSearch} />} queryKey="stocks" url="/internal/stocks">
            {(allRows) => {
                const rows = allRows.filter((row) => matchesSearch(row.name, search));
                return rows.length === 0 ? (
                    empty(allRows.length ? 'Menu tidak ditemukan.' : 'Belum ada menu.')
                ) : (
                    <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest">
                        <table className="w-full text-left text-sm">
                            <thead className="text-on-surface-variant">
                                <tr>
                                    <th className="px-4 py-3">Menu</th>
                                    <th className="px-4 py-3 text-right">Stok</th>
                                    <th className="px-4 py-3 text-right">Terjual</th>
                                    <th className="px-4 py-3 text-right">Ditahan</th>
                                    <th className="px-4 py-3 text-right">Sisa</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => (
                                    <tr key={row.menu_id} className="border-t border-surface-container-high">
                                        <td className="px-4 py-2.5 font-semibold">{row.name}</td>
                                        <td className="px-4 py-2.5 text-right">{row.stock}</td>
                                        <td className="px-4 py-2.5 text-right">{row.sold}</td>
                                        <td className="px-4 py-2.5 text-right">{row.held}</td>
                                        <td className="px-4 py-2.5 text-right">
                                            {row.remaining <= 0 ? <span className="rounded bg-error-container px-2 py-1 text-xs font-bold text-on-error-container">Habis</span> : row.remaining}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                );
            }}
        </BranchSections>
    );
}

const TABLE_TYPES: OrderType[] = ['dine_in', 'takeaway'];

export function AllTables() {
    return (
        <BranchSections<DiningTable[]> title="Meja & QR" queryKey="tables" url="/internal/tables">
            {(tables) =>
                tables.length === 0
                    ? empty('Belum ada meja di cabang ini.')
                    : TABLE_TYPES.filter((type) => tables.some((table) => table.order_type === type)).map((type) => (
                          <div key={type}>
                              <p className="mb-2 text-sm font-bold">{typeLabel(type)}</p>
                              <ul className="flex flex-wrap gap-2">
                                  {tables
                                      .filter((table) => table.order_type === type)
                                      .map((table) => (
                                          <li key={table.id} className={`digits rounded-lg px-4 py-2 text-lg font-bold ${table.is_active ? 'bg-surface-container-lowest' : 'bg-surface-container text-on-surface-variant line-through'}`}>
                                              {table.number}
                                              {!table.is_active && <span className="sr-only"> nonaktif</span>}
                                          </li>
                                      ))}
                              </ul>
                          </div>
                      ))
            }
        </BranchSections>
    );
}

export function AllWaitlists() {
    return (
        <BranchSections<WaitlistEntry[]> title="Antrean Meja" queryKey="waitlist" url="/internal/waitlist" refetchInterval={10_000}>
            {(entries) =>
                entries.length === 0 ? (
                    empty('Tidak ada antrean.')
                ) : (
                    <ul className="flex flex-col gap-2">
                        {entries.map((entry) => (
                            <li key={entry.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-lowest px-4 py-3">
                                <span className="min-w-0 font-semibold wrap-anywhere">
                                    <span className="digits font-extrabold">{entry.number}</span> {entry.customer_name}, {entry.party_size} orang
                                </span>
                                <span className="shrink-0 text-sm text-on-surface-variant">{entry.status === 'called' ? `Dipanggil, meja ${entry.table_number}` : 'Menunggu'}</span>
                            </li>
                        ))}
                    </ul>
                )
            }
        </BranchSections>
    );
}
