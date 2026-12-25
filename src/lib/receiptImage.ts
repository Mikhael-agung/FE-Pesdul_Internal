import type { PrintLine } from './receipt';

/** Sama dengan huruf printer: 32 huruf selebar 384 titik (58 mm), 48 huruf selebar 576 titik (80 mm). */
const CELL_WIDTH = 12;
const ROW_HEIGHT = 28;
const FONT_SIZE = 20;
const MARGIN = 24;

/** Struk sebagai gambar PNG. Tidak menunggu apa pun: Safari hanya mengizinkan berbagi langsung dari tekanan tombol. */
export function drawReceipt(lines: PrintLine[], columns: number, fileName: string): File {
    const canvas = document.createElement('canvas');
    canvas.width = columns * CELL_WIDTH;
    canvas.height = lines.reduce((height, { size = 1 }) => height + size * ROW_HEIGHT, 2 * MARGIN);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000000';
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    let top = MARGIN;
    for (const { text, isBold, size = 1 } of lines) {
        const cell = size * CELL_WIDTH;
        const left = size > 1 ? (canvas.width - text.length * cell) / 2 : 0;
        context.font = `${isBold ? 700 : 400} ${size * FONT_SIZE}px Menlo, Consolas, monospace`;
        // Satu per satu, supaya kolomnya lurus dengan huruf apa pun yang dipunyai perangkat.
        Array.from(text).forEach((letter, index) => context.fillText(letter, left + (index + 0.5) * cell, top + (size * ROW_HEIGHT) / 2));
        top += size * ROW_HEIGHT;
    }

    const bytes = atob(canvas.toDataURL('image/png').split(',')[1]);
    return new File([Uint8Array.from(bytes, (letter) => letter.charCodeAt(0))], fileName, { type: 'image/png' });
}
