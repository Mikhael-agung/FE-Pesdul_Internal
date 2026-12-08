import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { CashierBoard, KitchenCard, StaffOrder } from '../lib/types';

// refetchIntervalInBackground default false di react-query: polling berhenti saat tab tidak aktif (PRD bagian 9).
export const POLL_MS = 5_000;

export const useCashierBoard = () =>
  useQuery({
    queryKey: ['cashier-board'],
    queryFn: async () => (await api.get('/internal/cashier/board')).data.data as CashierBoard,
    refetchInterval: POLL_MS,
  });

export const useKitchenQueue = () =>
  useQuery({
    queryKey: ['kitchen-queue'],
    queryFn: async () => (await api.get('/internal/kitchen/queue')).data.data as KitchenCard[],
    refetchInterval: POLL_MS,
  });

export const useStaffOrder = (code: string | null) =>
  useQuery({
    queryKey: ['staff-order', code],
    enabled: !!code,
    queryFn: async () => (await api.get(`/internal/orders/${code}`)).data.data as StaffOrder,
    refetchInterval: POLL_MS,
  });
