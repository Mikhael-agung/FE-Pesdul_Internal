import { api, detailedError, parseError } from './api';
import { exportLabels, waitLabel } from './format';
import type { DateRange } from './report';
import type { ExportType } from './types';
import { text } from './language';

const readJson = (body: ArrayBuffer) => {
    try {
        return JSON.parse(new TextDecoder().decode(body));
    } catch {
        return null;
    }
};

/** Lewat api, bukan tautan biasa, karena filenya butuh token login. */
export async function downloadReport(type: ExportType, { from, to }: DateRange) {
    const { data, headers } = await api.get<ArrayBuffer>('/internal/reports/export', {
        params: { type, from, to },
        // Rentang setahun bisa berisi puluhan ribu baris.
        timeout: 60_000,
        // Bukan teks: tanda di awal file, yang dipakai Excel untuk mengenali hurufnya, akan hilang.
        responseType: 'arraybuffer',
        // Jawaban gagal tetap JSON seperti biasa, supaya kode errornya terbaca.
        transformResponse: (body, _headers, status) => (status && status >= 400 ? readJson(body) : body),
    });
    const name = /filename="?([^";]+)/.exec(String(headers['content-disposition'] ?? ''))?.[1] ?? `${exportLabels()[type].toLowerCase()}_${from}_${to}.csv`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
    link.download = name;
    link.click();
    // Safari membaca filenya setelah klik selesai.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export const downloadError = (error: unknown) => {
    const { code, retryAfter } = parseError(error);
    return code === 'TOO_MANY_ATTEMPTS' ? text.errors.tooManyDownloads(waitLabel(retryAfter ?? 60)) : text.errors.downloadFailed(detailedError(error));
};
