import { expect, test, type Page } from '@playwright/test';
import { seed } from './helpers';

const HEADLINE = 'Pesan dari meja, dapur langsung tahu.';
const ticket = (page: Page) => page.getByTestId('journey-ticket');

/** Menggulir ke sebagian perjalanan tiket: 0 di awal, 1 di akhir. */
const travel = (page: Page, part: number) =>
    page.getByRole('region', { name: 'Satu pesanan, tanpa ditulis ulang' }).evaluate((section, progress) => {
        window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY + (section.clientHeight - window.innerHeight) * progress, behavior: 'instant' });
    }, part);

test('pengunjung baru tahu ini aplikasi apa dan bisa mendaftar', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeInViewport();
    await expect(page.getByText('Pesduls adalah aplikasi pemesanan untuk restoran.')).toBeInViewport();
    await expect(page).toHaveTitle(/^Pesduls: /);
    await page.getByRole('link', { name: 'Daftarkan usahamu' }).first().click();
    await expect(page).toHaveURL(/\/daftar$/);
    await expect(page).toHaveTitle("Pesdul's Internal");
});

test('landing page mengarah ke halaman simulasi', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Coba simulasinya' }).first().click();
    await expect(page).toHaveURL(/\/simulasi$/);
    await expect(page.getByTestId('device')).toBeVisible();
    // Pindah halaman harus mulai dari atas, dari mana pun tombolnya ditekan.
    await page.goto('/');
    await page.getByRole('link', { name: 'Coba simulasinya' }).last().click();
    await expect(page).toHaveURL(/\/simulasi$/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('tombol Masuk membuka login usaha yang terakhir dipakai', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pesduls_company', 'gacoan'));
    await page.goto('/');
    await page.getByRole('link', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/gacoan\/login$/);
});

test('karyawan yang sudah login tidak melihat halaman depan', async ({ page }) => {
    await seed(page, 'dapur');
    await page.goto('/');
    await expect(page).toHaveURL(/\/dapur$/);
    await expect(page.getByRole('heading', { name: HEADLINE })).toHaveCount(0);
});

test('tiket berjalan dari meja sampai laporan mengikuti gulir', async ({ page }) => {
    await page.goto('/');
    const left = () => ticket(page).evaluate((element) => element.getBoundingClientRect().left);
    await travel(page, 0.02);
    await expect(ticket(page)).toContainText('Nasi Goreng Spesial');
    await expect(ticket(page)).not.toContainText('Dibayar');
    const start = await left();
    await travel(page, 0.4);
    await expect(ticket(page)).toContainText('Dibayar');
    await travel(page, 0.65);
    await expect(ticket(page)).toContainText('Dimasak');
    await travel(page, 0.98);
    await expect(ticket(page)).toContainText('+Rp 33.000');
    await expect(ticket(page)).toBeInViewport({ ratio: 1 });
    expect(await left()).toBeGreaterThan(start + 60);
});

test('perangkat di pembuka menegak saat digulir, dan diam untuk yang mengurangi gerakan', async ({ page }) => {
    const tilt = () => page.getByTestId('hero-devices').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m22);
    // Di HP dan tablet tegak, perangkatnya sudah terlihat penuh sebelum digulir.
    for (const size of [{ width: 1280, height: 720 }, { width: 810, height: 1080 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await page.goto('/');
        await expect.poll(tilt).toBeLessThan(0.95);
        await page.evaluate(() => window.scrollTo({ top: window.innerHeight, behavior: 'instant' }));
        await expect.poll(tilt).toBeGreaterThan(0.99);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect.poll(tilt).toBe(1);
});

test('satu tombol mengganti bahasa kedua halaman, dan pilihannya diingat', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Switch to English' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Order at the table, the kitchen knows.' })).toBeVisible();
    await expect(page).toHaveTitle(/^Pesduls: orders/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByText(/currently in Indonesian/)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'See the real screens' }).getByRole('tab', { name: 'Kitchen' })).toBeVisible();

    await page.getByRole('link', { name: 'Try the simulation' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Try Pesduls with one order.' })).toBeVisible();
    await page.getByTestId('device').getByRole('button', { name: /Nasi Rendang/ }).click();
    await expect(page.getByTestId('device').getByRole('button', { name: 'Add Rp 37.000' })).toBeVisible();

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Order at the table/ })).toBeVisible();
    await page.getByRole('link', { name: 'Register your business' }).first().click();
    // Halaman daftar ikut bahasa yang dipilih di halaman depan.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.goto('/');
    await page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' }).click();
    await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();
});

test('tampilan asli aplikasi bisa dilihat per peran', async ({ page }) => {
    await page.goto('/');
    const preview = page.getByRole('region', { name: 'Intip tampilan aslinya' });
    const pictures = preview.getByRole('tabpanel').getByRole('img');
    await preview.scrollIntoViewIfNeeded();
    await expect(preview.getByRole('tab', { name: 'Pelanggan' })).toHaveAttribute('aria-selected', 'true');
    await expect(pictures).toHaveCount(4);

    for (const [role, amount] of [['Kasir', 2], ['Dapur', 1], ['Pemilik', 3]] as const) {
        await preview.getByRole('tab', { name: role }).click();
        await expect(preview.getByRole('tabpanel', { name: role })).toBeVisible();
        await expect(pictures).toHaveCount(amount);
        // Fotonya benar-benar termuat, bukan ikon gambar rusak.
        await expect.poll(() => pictures.first().evaluate((picture: HTMLImageElement) => picture.naturalWidth)).toBeGreaterThan(300);
    }
    await preview.getByRole('tab', { name: 'Pemilik' }).press('ArrowRight');
    await expect(preview.getByRole('tab', { name: 'Pelanggan' })).toBeFocused();
    await expect(pictures).toHaveCount(4);
    await expect(preview.getByText('dengan data contoh')).toBeVisible();
});

for (const width of [320, 390, 768, 1280]) {
    test(`lebar ${width}: landing page tidak bisa digeser ke samping dan tiketnya utuh`, async ({ page }) => {
        await page.setViewportSize({ width, height: width < 768 ? 640 : 900 });
        await page.goto('/');
        for (const part of [0.02, 0.5, 0.98]) {
            await travel(page, part);
            await expect(ticket(page)).toBeInViewport({ ratio: 1 });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
}

test('foto halaman depan tidak ikut disimpan di perangkat kasir', async ({ page }) => {
    const worker = await (await page.request.get('/sw.js')).text();
    expect(worker).toContain('/index.html');
    expect(worker).not.toMatch(/landing-[^"]*\.webp/);
    // Kode dan gayanya tetap disimpan, kalau tidak halaman depannya rusak saat internet mati.
    const loaded = [...new Set((await (await page.request.get('/')).text()).match(/assets\/index-[^"]+\.js/g))];
    const lazyFiles = (await (await page.request.get(`/${loaded[0]}`)).text()).match(/assets\/landing-[\w-]+\.(?:js|css)/gi) ?? [];
    expect(lazyFiles.length).toBeGreaterThan(0);
    for (const file of lazyFiles) expect(worker).toContain(file);
    await page.goto('/');
    await expect(page.getByTestId('hero-devices').locator('img').first()).toHaveAttribute('src', /landing-[^"]*\.webp/);
});

test('di desktop, layar perhentian yang aktif menyala di atas rel dan semuanya muat di laptop pendek', async ({ page }) => {
    for (const size of [{ width: 1366, height: 650 }, { width: 1280, height: 960 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(size);
        await page.goto('/');
        const screens = page.getByTestId('journey-screens');
        for (const [progress, picture] of [[0.02, 'menu'], [0.4, 'cashier'], [0.65, 'kitchen'], [0.98, 'report']] as const) {
            await travel(page, progress);
            const active = screens.locator('[data-active="true"]');
            await expect(active).toHaveCount(1);
            await expect(active.locator('img').first()).toHaveAttribute('src', new RegExp(`landing-screen-${picture}`));
            await expect(active.locator('img').first()).toBeInViewport({ ratio: 0.99 });
            await expect(ticket(page)).toBeInViewport({ ratio: 0.99 });
        }
        await expect(page.getByText('Pendapatannya langsung tercatat di laporan pemilik.')).toBeInViewport({ ratio: 0.99 });
        // Berjajar tanpa saling menumpuk, dari kiri ke kanan.
        const edges = await screens.locator('img').evaluateAll((pictures) => pictures.map((picture) => picture.getBoundingClientRect()).map(({ left, right }) => ({ left, right })));
        for (const [index, { left }] of edges.entries()) if (index > 0) expect(left).toBeGreaterThanOrEqual(edges[index - 1].right);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
});

test('hari yang sulit ditunjukkan dengan contohnya, dalam dua bahasa', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('3 pesanan tersimpan')).toBeVisible();
    await page.getByRole('button', { name: 'Switch to English' }).click();
    await expect(page.getByText('3 orders saved')).toBeVisible();
});
