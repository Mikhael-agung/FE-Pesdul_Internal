/**
 * Mode darurat kasir: menu dan stok terakhir serta penjualan yang belum terkirim disimpan di browser.
 * Antreannya sengaja tidak ikut dihapus saat keluar.
 */
import axios from 'axios';
import { useSyncExternalStore } from 'react';
import { api, detailedError } from './api';
import { savePhotos } from './menuPhotos';
import type { Line } from './orderEdit';
import { notify, read, subscribe, write } from './storage';
import type { CashierMenu, Employee, OrderType } from './types';

const MENUS_KEY = 'pesduls_offline_menus';
const QUEUE_KEY = 'pesduls_offline_queue';
const NUMBER_KEY = 'pesduls_offline_number';
const DRAFT_KEY = 'pesduls_offline_draft';
/** Lewat dari ini pelanggannya sudah pergi. */
const DRAFT_MS = 6 * 60 * 60_000;

export type OfflineItem = {
    menu_id: number;
    name: string;
    qty: number;
    unit_price: number;
    spice_level: number | null;
    note: string | null;
    addons: { addon_id: number; group_name: string; name: string; price: number }[];
};

export type OfflineOrder = {
    offline_id: string;
    /** Usaha dan cabang tempat dijual, supaya tidak terkirim ke tempat lain. */
    owner: string;
    /** Nomor yang ditulis di kertas dapur. */
    number: string;
    ordered_at: string;
    order_type: OrderType;
    table_number: string | null;
    total: number;
    items: OfflineItem[];
    /** Untuk struk yang dicetak lagi oleh kasir lain. Kosong di antrean versi lama. */
    cashier_name?: string;
    /** Ditolak server. Tidak dikirim ulang sendiri. */
    error?: string;
};

export type Snapshot = { savedAt: number; menus: CashierMenu[] };

export const ownerOf = (staff: Employee) => `${staff.company.slug}/${staff.branch?.code}`;

const NONE: OfflineOrder[] = [];
const readQueue = () => read(QUEUE_KEY, NONE);

export function useQueue(owner: string) {
    const all = useSyncExternalStore(subscribe, readQueue);
    return all.filter((order) => order.owner === owner);
}

/** Antrean cabang atau usaha lain di perangkat ini, misalnya kasirnya dipindah sebelum sempat terkirim. */
export function useStrandedQueue(owner: string) {
    const all = useSyncExternalStore(subscribe, readQueue);
    return all.filter((order) => order.owner !== owner);
}

export const useSnapshot = (owner: string) => useSyncExternalStore(subscribe, () => read<Snapshot | null>(`${MENUS_KEY}:${owner}`, null));

export function saveSnapshot(owner: string, menus: CashierMenu[]) {
    savePhotos(menus);
    try {
        write(`${MENUS_KEY}:${owner}`, { savedAt: Date.now(), menus });
    } catch {
        /* penyimpanan penuh: data lama tetap dipakai */
    }
}

/** Pesanan yang sedang disusun, per usaha dan cabang. */
export type Draft = { lines: Line[]; orderType: OrderType; table: string };
export const EMPTY_DRAFT: Draft = { lines: [], orderType: 'takeaway', table: '' };

export function readDraft(owner: string): Draft {
    try {
        const saved = JSON.parse(localStorage.getItem(`${DRAFT_KEY}:${owner}`) ?? 'null') as (Draft & { savedAt: number }) | null;
        if (!saved || Date.now() - saved.savedAt > DRAFT_MS) return EMPTY_DRAFT;
        return { lines: saved.lines, orderType: saved.orderType, table: saved.table };
    } catch {
        return EMPTY_DRAFT;
    }
}

export function saveDraft(owner: string, draft: Draft) {
    const key = `${DRAFT_KEY}:${owner}`;
    try {
        if (draft.lines.length || draft.table) localStorage.setItem(key, JSON.stringify({ ...draft, savedAt: Date.now() }));
        else localStorage.removeItem(key);
    } catch {
        /* penyimpanan penuh: pesanannya tetap ada selama halaman tidak ditutup */
    }
}

/** Melempar error kalau perangkat tidak bisa menyimpan, supaya kasir tahu harus mencatat di kertas. */
export const addToQueue = (order: OfflineOrder) => write(QUEUE_KEY, [...readQueue(), order]);
export const removeFromQueue = (id: string) => write(QUEUE_KEY, readQueue().filter((order) => order.offline_id !== id));
const markQueued = (id: string, error: string | undefined) => write(QUEUE_KEY, readQueue().map((order) => (order.offline_id === id ? { ...order, error } : order)));

/** D-01, D-02, ... mulai lagi tiap hari. */
export function nextNumber() {
    const day = new Date().toDateString();
    const last = read(NUMBER_KEY, { day: '', count: 0 });
    const count = last.day === day ? last.count + 1 : 1;
    write(NUMBER_KEY, { day, count });
    return `D-${String(count).padStart(2, '0')}`;
}

/** crypto.randomUUID tidak ada di alamat http biasa (mis. dibuka lewat IP di Wi-Fi). */
export const newId = () =>
    '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (digit) => (Number(digit) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(digit) / 4)))).toString(16));

/** Stok terakhir dikurangi penjualan yang belum sampai ke server. */
export const menusAfter = (menus: CashierMenu[], queue: OfflineOrder[]) => {
    const sold = queue.flatMap((order) => order.items);
    return menus.map((menu) => ({ ...menu, stock_remaining: menu.stock_remaining - sold.filter((item) => item.menu_id === menu.id).reduce((sum, item) => sum + item.qty, 0) }));
};

/** Sudah tercatat di server: kurangi juga stok tersimpan, kalau-kalau putus lagi sebelum sempat diperbarui. */
function deductSnapshot(owner: string, order: OfflineOrder) {
    const snapshot = read<Snapshot | null>(`${MENUS_KEY}:${owner}`, null);
    if (!snapshot) return;
    try {
        write(`${MENUS_KEY}:${owner}`, { ...snapshot, menus: menusAfter(snapshot.menus, [order]) });
    } catch {
        /* diperbarui lagi dari server */
    }
}

let isSyncing = false;
let sendingId: string | null = null;

function setSending(id: string | null) {
    sendingId = id;
    notify();
}

/** Pesanan yang sedang dalam perjalanan ke server, jadi tidak bisa dibatalkan lagi. */
export const useSendingId = () => useSyncExternalStore(subscribe, () => sendingId);

/** Kirim satu per satu. Server mengenali kiriman ulang dari offline_id, jadi tidak akan tercatat dua kali. */
export async function syncQueue(owner: string, includeRejected = false) {
    if (isSyncing) return;
    isSyncing = true;
    try {
        for (const order of readQueue().filter((queued) => queued.owner === owner && (includeRejected || !queued.error))) {
            const { offline_id, ordered_at, order_type, table_number, items } = order;
            // Bisa saja dihapus kasir selagi kiriman sebelumnya jalan.
            if (!readQueue().some((queued) => queued.offline_id === offline_id)) continue;
            setSending(offline_id);
            try {
                const { status } = await api.post(
                    '/internal/orders/offline',
                    { offline_id, ordered_at, order_type, table_number, items: items.map(({ name: _name, ...item }) => item) },
                    // 500 di sini soal pesanan ini, bukan tanda server mati.
                    { validateStatus: (code) => code < 300 || code === 500 },
                );
                // Dicoba lagi nanti, tanpa menahan pesanan lain.
                if (status === 500) continue;
                deductSnapshot(owner, order);
                removeFromQueue(offline_id);
            } catch (error) {
                // Ditolak karena isinya: tandai dan lanjut. Selain itu (jaringan, sesi) dicoba lagi nanti.
                if (!axios.isAxiosError(error) || error.response?.status !== 422) break;
                markQueued(offline_id, detailedError(error));
            }
        }
    } finally {
        setSending(null);
        isSyncing = false;
    }
}
