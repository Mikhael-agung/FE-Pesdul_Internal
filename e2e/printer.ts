import type { Page } from '@playwright/test';

type FakePrinter = {
    chunks: number[][];
    /** Pilihan yang dikirim setiap kali daftar perangkat dibuka. */
    requests: { filters?: unknown[]; acceptAllDevices?: boolean; optionalServices: (number | string)[] }[];
    connections: number;
    isCancelled: boolean;
    isBluetoothOff: boolean;
    isOutOfRange: boolean;
    /** Sambungan putus setelah sekian potongan data. */
    lostAfter: number | null;
};
type FakeOptions = {
    /** Browser mengingat izin printer setelah halaman dimuat ulang (getDevices). */
    canRemember?: boolean;
    /** Printer yang hanya punya karakteristik lain di layanan yang dikenal. */
    characteristic?: string;
    withResponse?: boolean;
    services?: string[];
};
export type PrinterWindow = Window & { printer: FakePrinter };

/** Printer BLE tiruan di navigator.bluetooth. Keadaannya bisa diubah di tengah tes lewat setPrinter. */
export async function fakeBluetooth(page: Page, options: FakeOptions = {}) {
    await page.addInitScript(({ canRemember = false, characteristic = '00002af1-0000-1000-8000-00805f9b34fb', withResponse = true, services = ['000018f0-0000-1000-8000-00805f9b34fb'] }) => {
        const printer = { chunks: [], requests: [], connections: 0, isCancelled: false, isBluetoothOff: false, isOutOfRange: false, lostAfter: null } as FakePrinter;
        let writing = false;
        const write = async (chunk: Uint8Array) => {
            if (writing) throw new DOMException('GATT operation already in progress.', 'NetworkError');
            writing = true;
            await new Promise((resolve) => setTimeout(resolve, 5));
            writing = false;
            if (printer.lostAfter !== null && printer.chunks.length >= printer.lostAfter) throw new DOMException('GATT Server is disconnected.', 'NetworkError');
            printer.chunks.push([...chunk]);
        };
        const refuse = async () => {
            throw new DOMException('GATT operation not permitted.', 'NotSupportedError');
        };
        const server = {
            getPrimaryServices: async () => {
                if (!services.length) throw new DOMException('No Services found in device.', 'NotFoundError');
                return services.map((uuid) => ({
                    uuid,
                    getCharacteristics: async () => [
                        { uuid: '00002af0-0000-1000-8000-00805f9b34fb', properties: { write: false, writeWithoutResponse: false }, writeValueWithResponse: refuse, writeValueWithoutResponse: refuse },
                        { uuid: characteristic, properties: { write: withResponse, writeWithoutResponse: true }, writeValueWithResponse: withResponse ? write : refuse, writeValueWithoutResponse: withResponse ? refuse : write },
                    ],
                }));
            },
        };
        const device = Object.assign(new EventTarget(), {
            id: 'printer-1',
            name: 'RPP02N',
            gatt: {
                connect: async () => {
                    if (printer.isOutOfRange) throw new DOMException('Bluetooth Device is no longer in range.', 'NetworkError');
                    printer.connections++;
                    return server;
                },
                disconnect: () => {},
            },
        });
        const bluetooth = {
            getAvailability: async () => !printer.isBluetoothOff,
            requestDevice: async (request: FakePrinter['requests'][number]) => {
                printer.requests.push(request);
                if (!navigator.userActivation.isActive) throw new DOMException('Must be handling a user gesture to show a permission request.', 'SecurityError');
                if (printer.isCancelled) throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
                sessionStorage.setItem('printer-allowed', '1');
                return device;
            },
            ...(canRemember && { getDevices: async () => (sessionStorage.getItem('printer-allowed') ? [device] : []) }),
        };
        Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: bluetooth });
        Object.assign(window, { printer });
    }, options);
}

export const setPrinter = (page: Page, state: Partial<FakePrinter>) => page.evaluate((next) => void Object.assign((window as unknown as PrinterWindow).printer, next), state);
export const readPrinter = (page: Page) => page.evaluate(() => (window as unknown as PrinterWindow).printer);

/** Perangkat tanpa Web Bluetooth, misalnya iPhone. `window.print` dihitung, tidak dibuka. */
export async function withoutBluetooth(page: Page) {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: undefined });
        Object.assign(window, { printed: 0, print: () => void (window as unknown as { printed: number }).printed++ });
    });
}
export const printedCount = (page: Page) => page.evaluate(() => (window as unknown as { printed: number }).printed);

type ShareWindow = { shared: { name: string; type: string; width: number; height: number; darkPixels: number }[]; isShareCancelled: boolean };

/** Lembar berbagi tiruan. Gambarnya dibuka lagi untuk memastikan isinya bukan kertas kosong. */
export async function fakeShare(page: Page, { acceptsFiles = true } = {}) {
    await page.addInitScript((isAccepted) => {
        const state = Object.assign(window, { shared: [], isShareCancelled: false }) as unknown as ShareWindow;
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data: ShareData) => (data.files?.length ? isAccepted : true) });
        Object.defineProperty(navigator, 'share', {
            configurable: true,
            value: async ({ files }: ShareData) => {
                if (!navigator.userActivation.isActive) throw new DOMException('Must be handling a user gesture to perform a share request.', 'NotAllowedError');
                if (state.isShareCancelled) throw new DOMException('Share canceled', 'AbortError');
                const image = await createImageBitmap(files![0]);
                const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
                const context = canvas.getContext('2d')!;
                context.drawImage(image, 0, 0);
                const { data } = context.getImageData(0, 0, image.width, image.height);
                let darkPixels = 0;
                for (let position = 0; position < data.length; position += 4) if (data[position] < 128) darkPixels++;
                state.shared.push({ name: files![0].name, type: files![0].type, width: image.width, height: image.height, darkPixels });
            },
        });
    }, acceptsFiles);
}
export const sharedImages = (page: Page) => page.evaluate(() => (window as unknown as ShareWindow).shared);
export const cancelShare = (page: Page) => page.evaluate(() => void ((window as unknown as ShareWindow).isShareCancelled = true));

/** Pengaturan yang sudah tersimpan di perangkat. */
export const savedPrinter = (page: Page, settings: object) => page.addInitScript((value) => {
    if (!localStorage.getItem('pesduls_printer')) localStorage.setItem('pesduls_printer', JSON.stringify(value));
}, settings);
export const BLUETOOTH = (paper: 58 | 80) => ({ way: 'bluetooth', paper, device: { id: 'printer-1', name: 'RPP02N' } });

/** Baca perintah ESC/POS seperti printer: teks per baris, tebal, dan besar hurufnya. */
export function readPaper(chunks: number[][]) {
    const bytes = chunks.flat();
    const lines: { text: string; isBold: boolean; size: number }[] = [];
    let text = '';
    let isBold = false;
    let size = 1;
    let isCut = false;
    let starts = 0;
    for (let position = 0; position < bytes.length; position++) {
        const [byte, command, value] = [bytes[position], bytes[position + 1], bytes[position + 2]];
        if (byte === 0x1b && command === 0x40) {
            starts++;
            position += 1;
        } else if (byte === 0x1b && command === 0x45) {
            isBold = value === 1;
            position += 2;
        } else if (byte === 0x1b && (command === 0x61 || command === 0x64)) position += 2;
        else if (byte === 0x1d && command === 0x21) {
            size = (value & 0x0f) + 1;
            position += 2;
        } else if (byte === 0x1d && command === 0x56) {
            isCut = true;
            position += 3;
        } else if (byte === 0x0a) {
            lines.push({ text, isBold, size });
            text = '';
        } else if (byte >= 0x20 && byte <= 0x7e) text += String.fromCharCode(byte);
        else throw new Error(`Byte ${byte} bukan ASCII.`);
    }
    return { lines, texts: lines.map((line) => line.text), isCut, starts };
}
