import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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

