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
            "media-src 'self' blob:",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'self'",
          ].join('; '),
        },
      },
    ],
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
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

