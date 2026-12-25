import { useQuery } from '@tanstack/react-query';
import { useStaff } from '../auth/StaffAuth';
import { api } from '../lib/api';
import type { Branch } from '../lib/types';

/** Semua cabang, termasuk nonaktif. Hanya Super Admin yang boleh memintanya. */
export const useBranches = () => {
  const { staff } = useStaff();
  return useQuery({
    queryKey: ['branches'],
    enabled: staff?.role === 'super_admin',
    queryFn: async () => (await api.get('/internal/branches')).data.data as Branch[],
  });
};

/** Super Admin yang sedang melihat gabungan beberapa cabang. */
export const useIsAllBranches = () => {
  const { staff, branch } = useStaff();
  const { data: branches = [] } = useBranches();
  return staff?.role === 'super_admin' && !branch && branches.length > 1;
};
