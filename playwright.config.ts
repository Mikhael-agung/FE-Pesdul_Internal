import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './e2e',
    timeout: 30_000,
    use: {
        baseURL: 'http://localhost:5175',
        trace: 'on-first-retry',
        // Service worker melewati page.route. Tes mode darurat menyalakannya sendiri.
        serviceWorkers: 'block',
        launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined },
    },
    projects: [
        { name: 'tablet', use: { ...devices['iPad (gen 7)'] } },
        { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    ],
    webServer: {
        command: 'npm run build && npm run preview -- --port 5175 --strictPort',
        url: 'http://localhost:5175',
        reuseExistingServer: false,
        env: { VITE_CONSUMER_URL: 'https://pesan.test' },
        timeout: 120_000,
    },
});
