/** Mengirim baris struk ke printer Bluetooth (BLE, ESC/POS) atau ke lembar berbagi. Semuanya tanpa server. */
import { useSyncExternalStore } from 'react';
import type { PrintLine } from './receipt';
import { drawReceipt } from './receiptImage';
import { notify, read, subscribe, write } from './storage';

const SETTINGS_KEY = 'pesduls_printer';
/** Kecil, karena Chrome di Linux tidak memecah kiriman yang lebih besar dari batas sambungan. */
const CHUNK_BYTES = 100;
/** Jeda untuk printer yang tidak memberi tanda terima, supaya penampungnya tidak meluap. */
const CHUNK_PAUSE_MS = 20;
const CONNECT_MS = 10_000;
const WRITE_MS = 10_000;
const SEEN_MS = 4_000;
/** Dilepas saat menganggur, supaya perangkat lain bisa memakai printer yang sama. */
const IDLE_MS = 30_000;

const SERVICES = [0x18f0, 0xff00, 0xffe0, '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'];
const WRITERS = [
    '00002af1-0000-1000-8000-00805f9b34fb',
    '0000ff02-0000-1000-8000-00805f9b34fb',
    '0000ffe1-0000-1000-8000-00805f9b34fb',
    '49535343-8841-43f4-a8d4-ecbe34729bb3',
    'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
];

type Writer = {
    uuid: string;
    properties: { write: boolean; writeWithoutResponse: boolean };
    writeValueWithResponse: (chunk: Uint8Array) => Promise<void>;
    writeValueWithoutResponse: (chunk: Uint8Array) => Promise<void>;
};
type Server = { getPrimaryServices: () => Promise<{ getCharacteristics: () => Promise<Writer[]> }[]> };
type Device = EventTarget & {
    id: string;
    name?: string;
    gatt?: { connect: () => Promise<Server>; disconnect: () => void };
    watchAdvertisements?: (options: { signal: AbortSignal }) => Promise<void>;
};
/** Bagian Web Bluetooth yang dipakai; TypeScript belum punya tipenya. */
type Bluetooth = {
    getAvailability?: () => Promise<boolean>;
    getDevices?: () => Promise<Device[]>;
    requestDevice: (options: object) => Promise<Device>;
};

const bluetooth = (navigator as { bluetooth?: Bluetooth }).bluetooth;

function acceptsImages() {
    try {
        return !!navigator.canShare?.({ files: [new File(['x'], 'struk.png', { type: 'image/png' })] });
    } catch {
        return false;
    }
}

export type PrintWay = 'bluetooth' | 'dialog' | 'share';
/** Cara yang didukung perangkat ini. Yang pertama jadi pilihan bawaan. */
export const PRINT_WAYS: PrintWay[] = [...(bluetooth ? (['bluetooth'] as const) : []), 'dialog', ...(acceptsImages() ? (['share'] as const) : [])];
/** Tanpa ini, browser meminta printernya dipilih lagi setiap kali app dibuka ulang. */
export const REMEMBERS_PRINTER = !!bluetooth?.getDevices;

export type Paper = 58 | 80;
type Settings = { way: PrintWay; paper: Paper; device: { id: string; name: string } | null };
const DEFAULTS: Settings = { way: PRINT_WAYS[0], paper: 58, device: null };

const readSettings = () => read<Settings | null>(SETTINGS_KEY, null);
export const savePrinter = (change: Partial<Settings> = {}) => write(SETTINGS_KEY, { ...DEFAULTS, ...readSettings(), ...change });

export function usePrinter() {
    const saved = useSyncExternalStore(subscribe, readSettings);
    const settings = saved ?? DEFAULTS;
    const way = PRINT_WAYS.includes(settings.way) ? settings.way : PRINT_WAYS[0];
    const canPrint = way !== 'bluetooth' || !!settings.device;
    return { ...settings, way, canPrint, isReady: !!saved && canPrint, columns: settings.paper === 80 ? 48 : 32 };
}

/** Pesannya boleh ditampilkan ke kasir apa adanya. */
export class PrintError extends Error {}
export const printErrorText = (error: unknown) => (error instanceof PrintError ? error.message : 'Struk gagal dicetak. Coba lagi, atau pilih cara mencetak lain.');

let isBusy = false;
export const useIsPrinting = () => useSyncExternalStore(subscribe, () => isBusy);

/** Satu pekerjaan dalam satu waktu: dua struk yang dikirim bersamaan tercetak bercampur. */
async function once(task: () => Promise<boolean>) {
    if (isBusy) return false;
    isBusy = true;
    notify();
    try {
        return await task();
    } finally {
        isBusy = false;
        notify();
    }
}

const pause = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
const within = <Value,>(task: Promise<Value>, milliseconds: number) =>
    Promise.race([task, pause(milliseconds).then((): never => { throw new DOMException('Terlalu lama.', 'TimeoutError'); })]);
const nameOf = (error: unknown) => (error instanceof DOMException ? error.name : '');
const textOf = (error: unknown) => (error instanceof Error ? error.message : '');

const BLUETOOTH_OFF = 'Bluetooth di perangkat ini mati. Nyalakan Bluetooth, lalu coba lagi.';

/** Printer yang dibuka terakhir sejak halaman dimuat. */
let active: Device | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

async function requireBluetooth() {
    if ((await bluetooth?.getAvailability?.()) === false) throw new PrintError(BLUETOOTH_OFF);
}

/** null kalau kasir menutup daftar perangkat tanpa memilih. */
async function choose(showsAll = false): Promise<Device | null> {
    try {
        return await bluetooth!.requestDevice({ ...(showsAll ? { acceptAllDevices: true } : { filters: SERVICES.map((service) => ({ services: [service] })) }), optionalServices: SERVICES });
    } catch (error) {
        if (/adapter/i.test(textOf(error))) throw new PrintError(BLUETOOTH_OFF);
        if (/denied|disabled|permission to/i.test(textOf(error))) throw new PrintError('Browser tidak diizinkan memakai Bluetooth. Izinkan di pengaturan browser, lalu coba lagi.');
        if (nameOf(error) === 'NotFoundError') return null;
        throw new PrintError('Daftar printer tidak bisa dibuka. Coba lagi.');
    }
}

async function remembered(id: string | undefined) {
    if (!id || active?.id === id) return active;
    const devices = (await bluetooth?.getDevices?.().catch(() => [])) ?? [];
    return devices.find((device) => device.id === id) ?? null;
}

/** Setelah halaman dimuat ulang, Chrome baru bisa menyambung kalau printernya sudah terlihat lagi. */
async function waitUntilSeen(device: Device) {
    if (!device.watchAdvertisements) return;
    const watch = new AbortController();
    const seen = new Promise<void>((resolve) => device.addEventListener('advertisementreceived', () => resolve(), { once: true }));
    await device.watchAdvertisements({ signal: watch.signal }).then(() => Promise.race([seen, pause(SEEN_MS)]), () => {});
    watch.abort();
}

async function connect(device: Device) {
    const open = () => within(device.gatt!.connect(), CONNECT_MS);
    try {
        return await open();
    } catch (error) {
        if (nameOf(error) === 'TimeoutError') throw error;
        // Sambungan BLE sering gagal di percobaan pertama.
        await waitUntilSeen(device);
        return open();
    }
}

async function openPrinter(device: Device): Promise<Writer> {
    const name = device.name || 'Printer';
    let found: Writer[];
    try {
        const server = await connect(device);
        const services = await server.getPrimaryServices().catch((error) => {
            if (nameOf(error) === 'NotFoundError') return [];
            throw error;
        });
        found = [];
        for (const service of services) found.push(...(await service.getCharacteristics()));
    } catch (error) {
        device.gatt?.disconnect();
        if (/adapter/i.test(textOf(error))) throw new PrintError(BLUETOOTH_OFF);
        throw new PrintError(`${name} tidak bisa dihubungi. Pastikan printer menyala dan dekat, lalu coba lagi.`);
    }
    const writable = found.filter(({ properties }) => properties.write || properties.writeWithoutResponse);
    const writer = writable.find(({ uuid }) => WRITERS.includes(uuid)) ?? writable[0];
    if (!writer) {
        device.gatt?.disconnect();
        throw new PrintError(`${name} tidak dikenali sebagai printer struk. Pilih perangkat lain, atau pakai cara mencetak lain.`);
    }
    active = device;
    savePrinter({ way: 'bluetooth', device: { id: device.id, name } });
    return writer;
}

function releaseWhenIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => active?.gatt?.disconnect(), IDLE_MS);
}

/** Pilih printer dan pastikan bisa ditulisi. Harus dipanggil dari tekanan tombol. */
export const connectPrinter = (showsAll: boolean) =>
    once(async () => {
        clearTimeout(idleTimer);
        await requireBluetooth();
        const device = await choose(showsAll);
        if (!device) return false;
        await openPrinter(device);
        releaseWhenIdle();
        return true;
    });

function toEscPos(lines: PrintLine[]) {
    const bytes = [0x1b, 0x40];
    for (const { text, isBold = false, size = 1 } of lines) {
        const isStyled = isBold || size > 1;
        const style = (bold: boolean, scale: number) => bytes.push(0x1b, 0x45, bold ? 1 : 0, 0x1d, 0x21, (scale - 1) * 0x11, 0x1b, 0x61, scale > 1 ? 1 : 0);
        if (isStyled) style(isBold, size);
        bytes.push(...Array.from(text, (letter) => letter.charCodeAt(0)), 0x0a);
        if (isStyled) style(false, 1);
    }
    // Maju 4 baris supaya baris terakhir melewati pisau, lalu potong. Printer tanpa pisau mengabaikannya.
    bytes.push(0x1b, 0x64, 4, 0x1d, 0x56, 66, 0);
    return new Uint8Array(bytes);
}

/** true kalau semuanya terkirim, false kalau batal memilih printer. */
export const printBluetooth = (lines: PrintLine[]) =>
    once(async () => {
        clearTimeout(idleTimer);
        await requireBluetooth();
        const device = (await remembered(readSettings()?.device?.id)) ?? (await choose());
        if (!device) return false;
        const writer = await openPrinter(device);
        const bytes = toEscPos(lines);
        try {
            for (let start = 0; start < bytes.length; start += CHUNK_BYTES) {
                const chunk = bytes.slice(start, start + CHUNK_BYTES);
                if (writer.properties.write) {
                    await within(writer.writeValueWithResponse(chunk), WRITE_MS);
                } else {
                    await within(writer.writeValueWithoutResponse(chunk), WRITE_MS);
                    await pause(CHUNK_PAUSE_MS);
                }
            }
        } catch {
            device.gatt?.disconnect();
            throw new PrintError('Sambungan ke printer terputus saat mencetak, kertasnya mungkin tidak lengkap. Cek printer, lalu cetak lagi.');
        }
        releaseWhenIdle();
        return true;
    });

/** Gambar struk diserahkan ke app lain, misalnya app bawaan printer di iPhone. false kalau dibatalkan. */
export const shareReceipt = (lines: PrintLine[], columns: number, fileName: string) =>
    once(async () => {
        try {
            await navigator.share({ files: [drawReceipt(lines, columns, fileName)] });
            return true;
        } catch (error) {
            if (nameOf(error) === 'AbortError') return false;
            throw new PrintError('Gambar struk tidak bisa dibagikan. Coba lagi, atau pilih cara mencetak lain.');
        }
    });
