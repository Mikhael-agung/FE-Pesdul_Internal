/** Foto menu yang tetap tampil saat server mati. Penyimpanannya diurus service worker (lihat vite.config.ts). */
const DEFAULT_PHOTO = '/default-menu.svg';

/** Gambar bawaan dari alamat BE bisa ditolak browser (lihat Content-Security-Policy di vite.config.ts), jadi pakai yang ada di app ini. */
export const menuPhoto = (url: string | undefined) => (!url || url.endsWith('/images/default-menu.svg') ? DEFAULT_PHOTO : url);

export const showDefaultPhoto = ({ currentTarget: image }: { currentTarget: HTMLImageElement }) => {
  if (image.getAttribute('src') !== DEFAULT_PHOTO) image.src = DEFAULT_PHOTO;
};

const requested = new Set<string>();

/** Diambil lebih dulu, sebelum layar menunya pernah dibuka. Lewat gambar, bukan fetch, supaya tidak perlu melonggarkan CSP. */
export function savePhotos(menus: { image_url?: string }[]) {
  if (!navigator.serviceWorker?.controller) return;
  for (const url of new Set(menus.map((menu) => menuPhoto(menu.image_url)))) {
    if (url === DEFAULT_PHOTO || requested.has(url)) continue;
    requested.add(url);
    const image = new Image();
    // Dicoba lagi pada pembaruan menu berikutnya.
    image.onerror = () => requested.delete(url);
    image.src = url;
  }
}
