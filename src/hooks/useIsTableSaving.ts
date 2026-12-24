import { useIsMutating } from '@tanstack/react-query';

export const orderTableKey = (code?: string) => ['order-table', code];

/** Meja pesanan ini masih disimpan. */
export const useIsTableSaving = (code?: string) => useIsMutating({ mutationKey: orderTableKey(code) }) > 0;
