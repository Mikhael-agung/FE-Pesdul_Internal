import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { StaffAuthProvider } from './auth/StaffAuth';
import App from './App';
import 'material-symbols/outlined.css';
import '@fontsource-variable/archivo/wdth.css';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 5_000 } },
});

// Supaya app tetap bisa dibuka saat server mati. Hanya di hasil build: server dev tidak menyediakan sw.js.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
    // Minta browser tidak membuang antrean darurat saat ruang penyimpanan menipis.
    navigator.storage?.persist?.().catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <StaffAuthProvider>
          <MotionConfig reducedMotion="user">
            <App />
          </MotionConfig>
        </StaffAuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
