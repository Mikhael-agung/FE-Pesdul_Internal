import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { DateRange } from '../lib/report';

export const fetchReport = async <Report>(name: string, { from, to }: DateRange, branchCode?: string) =>
    (await api.get(`/internal/reports/${name}`, { params: { period: name === 'revenue' ? 'daily' : undefined, from, to }, headers: branchCode ? { 'X-Branch': branchCode } : undefined })).data.data as Report;

/** Rentang ikut disimpan, supaya data lama tidak digambar di atas tanggal yang baru dipilih. */
export const useReport = <Report>(name: 'revenue' | 'sales' | 'menus' | 'kitchen' | 'stocks', range: DateRange) =>
    useQuery({
        queryKey: ['reports', name, range.from, range.to],
        placeholderData: keepPreviousData,
        queryFn: async () => ({ range, report: await fetchReport<Report>(name, range) }),
    });
