import { useQueries } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { api } from '../lib/api';
import type { LowStock } from '../lib/types';
import { useBranches } from './useBranches';

const LOW_STOCK_MS = 30_000;

/** branchName hanya terisi saat Super Admin melihat semua cabang. */
export type BranchLowStock = LowStock & { branchCode: string | null; branchName: string | null };

/** Stok yang menipis di cabang yang sedang dibuka, atau di tiap cabang aktif saat Super Admin memilih "Semua cabang". */
export function useLowStock(): BranchLowStock[] {
    const { staff, branch } = useStaff();
    const { data: branches = [] } = useBranches();
    const isAllBranches = staff?.role === 'super_admin' && !branch;
    const targets = isAllBranches ? branches.filter((target) => target.is_active) : [{ code: branch, name: null }];

    return useQueries({
        queries: targets.map(({ code, name }) => ({
            queryKey: ['low-stock', code, name],
            refetchInterval: LOW_STOCK_MS,
            queryFn: async (): Promise<BranchLowStock> => ({
                ...((await api.get('/internal/stocks/low', { headers: code ? { 'X-Branch': code } : {} })).data.data as LowStock),
                branchCode: code,
                branchName: name,
            }),
        })),
        combine: (results) => results.flatMap((result) => result.data ?? []),
    });
}
