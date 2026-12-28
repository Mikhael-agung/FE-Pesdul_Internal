import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Lapisan kedua kalau ada skrip jahat yang menyusup: hanya skrip milik app ini yang dijalankan, dan data hanya boleh
 * dikirim ke app ini, API, dan (untuk gambar) Supabase. Hanya di hasil build, karena server dev butuh skrip sisipan.
 */
function contentSecurityPolicy(): Plugin {
  let apiOrigin = '';
  return {
    name: 'content-security-policy',
    apply: 'build',
    configResolved({ env }) {
      const url = env.VITE_API_URL as string | undefined;
      apiOrigin = url && URL.canParse(url) ? ` ${new URL(url).origin}` : '';
    },
    transformIndexHtml: () => [
      {
        tag: 'meta',
        injectTo: 'head-prepend',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: [
            "default-src 'self'",
            // wasm: pembaca QR di halaman scan.
            "script-src 'self' 'wasm-unsafe-eval'",
            "style-src 'self' 'unsafe-inline'",
            `img-src 'self' blob: data: https://*.supabase.co${apiOrigin}`,
            `connect-src 'self'${apiOrigin}`,
            // data: untuk bunyi beep bawaan pemindai QR.
            "media-src 'self' blob: data:",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'self'",
          ].join('; '),
        },
      },
    ],
  };
}

/**
 * Simpan seluruh file app dan foto menu di perangkat (sw.js), supaya bisa dibuka saat server atau internet mati. API tidak disimpan.
 * Foto halaman depan (landing-*.webp) dilewati, karena karyawan tidak pernah membukanya.
 */
function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = ['/index.html', ...[...Object.keys(bundle), ...readdirSync('public')].filter((file) => file !== 'index.html' && !/\.(map|woff|ttf)$/.test(file) && !/^assets\/landing-.*\.webp$/.test(file)).map((file) => `/${file}`)];
      // Isi file public ikut dihitung: namanya tetap walau gambarnya diganti.
      const version = createHash('sha256').update(files.join()).update(readdirSync('public').map((file) => readFileSync(`public/${file}`, 'base64')).join()).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'pesduls-shell-${version}';
const FILES = ${JSON.stringify(files)};
const PHOTOS = 'pesduls-photos';
const MAX_PHOTOS = 150;
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('pesduls-shell-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
// Foto yang diganti selalu mendapat alamat baru, jadi simpanannya tidak pernah basi. Yang paling lama dibuang lebih dulu.
async function photo(event) {
  const { request } = event;
  const cache = await caches.open(PHOTOS);
  const hit = await cache.match(request.url, { ignoreVary: true });
  if (hit) return hit;
  // Hanya foto yang pasti utuh yang disimpan. Tanpa CORS, halaman error pun tidak bisa dibedakan dari foto.
  const response = await fetch(request.url, { credentials: 'omit' }).catch(() => null);
  if (!response) return fetch(request);
  if (response.ok) {
    event.waitUntil(cache.put(request.url, response.clone())
      .then(() => cache.keys())
      .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS)).map((key) => cache.delete(key))))
      .catch(() => {}));
  }
  return response;
}
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === 'GET' && request.destination === 'image' && url.origin !== self.location.origin && url.protocol.startsWith('http')) {
    event.respondWith(photo(event));
    return;
  }
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // File app sama untuk semua pengunjung. Tanpa ignoreVary, "Vary: Origin" dari server membuat simpanan tidak dikenali.
  const saved = (key) => caches.match(key, { ignoreVary: true });
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(async (response) => (response.status >= 500 ? ((await saved('/index.html')) ?? response) : response), () => saved('/index.html')));
    return;
  }
  event.respondWith(saved(request).then((hit) => hit ?? fetch(request)));
});
`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy(), offlineShell()],
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    allowedHosts: [
      'wj38f7bk-5174.asse.devtunnels.ms',
      '.trycloudflare.com',
    ],
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
});

