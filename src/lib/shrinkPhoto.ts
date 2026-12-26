/** Foto kamera bisa belasan MB. Lebih dari ini bukan foto biasa, dan tablet bisa kehabisan memori membukanya. */
export const MAX_PHOTO_SIZE = 20 * 1024 * 1024;
/** Batas tinggi gambar di BE. */
const MAX_HEIGHT = 4096;
/** Seukuran ini sudah cepat dikirim, jadi tidak perlu dikompres ulang. */
const LIGHT_ENOUGH = 300 * 1024;
const QUALITY = 0.9;

const toBlob = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

function isOpaque(context: CanvasRenderingContext2D) {
  const { data } = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
  for (let alpha = 3; alpha < data.length; alpha += 4) if (data[alpha] < 255) return false;
  return true;
}

/** Safari tidak bisa menulis WebP dan diam-diam memberi PNG. JPEG jauh lebih kecil, tapi latar transparan logo akan hilang. */
async function encode(context: CanvasRenderingContext2D) {
  const webp = await toBlob(context.canvas, 'image/webp');
  return webp?.type === 'image/webp' || !isOpaque(context) ? webp : toBlob(context.canvas, 'image/jpeg');
}

async function shrink(file: File, maxWidth: number): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxWidth / image.naturalWidth, MAX_HEIGHT / image.naturalHeight);
    if (scale === 1 && file.size <= LIGHT_ENOUGH) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await encode(context);
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.${blob.type.split('/')[1]}`, { type: blob.type });
  } catch {
    // Gambar rusak dikirim apa adanya, supaya pesan yang tampil tetap dari BE.
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const results = new WeakMap<File, Promise<File>>();

/**
 * Kecilkan foto di perangkat supaya Simpan tidak menunggu kiriman beberapa MB. Panggil saat foto dipilih supaya mulai
 * dikerjakan, lalu sekali lagi saat menyimpan: hasil yang sama dipakai ulang.
 */
export function shrinkPhoto(file: File, maxWidth: number): Promise<File> {
  const result = results.get(file) ?? shrink(file, maxWidth);
  results.set(file, result);
  return result;
}
