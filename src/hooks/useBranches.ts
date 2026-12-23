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
