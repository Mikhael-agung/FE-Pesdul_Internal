import type { Text } from './textIndonesian';
import type { Company, DiningTable } from './types';
import { text } from './language';

const CONSUMER_URL = (import.meta.env.VITE_CONSUMER_URL as string | undefined)?.replace(/\/+$/, '');
/** Tanpa alamat aplikasi pelanggan, QR yang dicetak tidak akan bisa dibuka. */
export const canPrintQr = !!CONSUMER_URL;

export const tableLabel = (table: Pick<DiningTable, 'number' | 'order_type'>, words: Text = text) => `${table.order_type === 'dine_in' ? words.common.table : words.tables.takeawayPoint} ${table.number}`;
/** Isi QR meja, mengikuti kontrak BE: {alamat aplikasi pelanggan}/{slug}?t={qr_token}. */
export const qrValue = (company: Company, table: DiningTable) => `${CONSUMER_URL}/${company.slug}?t=${encodeURIComponent(table.qr_token)}`;
