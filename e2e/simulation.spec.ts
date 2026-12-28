import { expect, test, type Page } from '@playwright/test';

const device = (page: Page) => page.getByTestId('device');
/** Layar lama yang sedang bergeser keluar masih ada sebentar, tetapi sudah dikunci (inert). */
const screen = (page: Page, name: string) => device(page).getByRole('group', { name, exact: true }).and(page.locator(':not([inert])'));
/** Menunggu layar lama selesai keluar. Kalau tidak, Playwright menggulir halaman sendiri untuk mencari tombol yang masih bergeser. */
async function press(page: Page, name: string | RegExp) {
    await device(page).getByRole('button', { name }).click();
    await expect(device(page).getByRole('group')).toHaveCount(1);
}

/** Menggulir sampai judul langkah berada di bagian bawah layar, tempat orang mulai membacanya. */
const readStep = (page: Page, name: string) =>
    page.getByRole('heading', { name, exact: true }).evaluate((heading) => {
        window.scrollTo({ top: heading.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.7, behavior: 'instant' });
    });

test('halaman simulasi menjelaskan aplikasinya dan bisa kembali ke halaman depan', async ({ page }) => {
    await page.goto('/simulasi');
    await expect(page.getByRole('heading', { level: 1, name: 'Coba Pesduls lewat satu pesanan.' })).toBeVisible();
    await expect(page.getByText('Pesduls adalah aplikasi pemesanan untuk restoran.')).toBeVisible();
    await expect(page).toHaveTitle(/^Simulasi Pesduls/);
    await page.getByRole('link', { name: 'Pesduls, halaman depan' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pesan dari meja, dapur langsung tahu.' })).toBeVisible();
});

test('simulasi: pilihan pengunjung terbawa dari menu sampai laporan', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => request.url().includes('/api/') && requested.push(request.url()));
    await page.goto('/simulasi');
    await expect(device(page).getByRole('button', { name: /Soto Ayam/ })).toBeDisabled();
    await press(page, /Nasi Rendang/);
    await device(page).getByRole('radio', { name: 'Level 3' }).click();
    await device(page).getByRole('checkbox', { name: /Telur ceplok/ }).setChecked(false);
    await device(page).getByRole('checkbox', { name: /Keju/ }).setChecked(true);
    await press(page, 'Tambah Rp 38.000');
    await expect(screen(page, 'HP pelanggan')).toContainText('Level 3, Keju');
    await device(page).getByRole('radio', { name: 'Bayar di kasir' }).click();
    await press(page, 'Pesan Rp 38.000');
    await expect(screen(page, 'HP pelanggan')).toContainText('Bayar Rp 38.000 di kasir');
    await press(page, 'Tunjukkan ke kasir');
    await press(page, 'Scan QR');

    await expect(device(page)).toHaveAttribute('data-shape', 'tablet');
    const ticket = device(page).getByRole('listitem').filter({ hasText: '0042' });
    await expect(ticket).toContainText('Nasi Rendang');
    await expect(ticket).toContainText('Level 3');
    await expect(ticket).toContainText('Keju');
    await expect(ticket).not.toContainText('Telur ceplok');
    await ticket.getByRole('button', { name: 'Selesai' }).click();

    await expect(device(page)).toHaveAttribute('data-shape', 'laptop');
    await expect(screen(page, 'Laptop pemilik')).toContainText('Rp 2.678.000');
    await expect(screen(page, 'Laptop pemilik')).toContainText('+Rp 38.000');
    expect(requested).toEqual([]);

    await press(page, 'Ulangi simulasi');
    await expect(device(page)).toHaveAttribute('data-shape', 'phone');
    await expect(device(page).getByRole('button', { name: /Nasi Rendang/ })).toBeVisible();
});

test('teks cerita ikut bergeser ke langkah yang sedang dimainkan', async ({ page }) => {
    await page.goto('/simulasi');
    await press(page, /Mie Ayam/);
    await expect(page.getByRole('heading', { name: 'Pilih level pedas dan tambahan', exact: true })).toBeInViewport();
    await press(page, /^Tambah Rp/);
    await expect(page.getByRole('heading', { name: 'Bayar QRIS atau di kasir', exact: true })).toBeInViewport();
});

test('simulasi bisa dimainkan dengan keyboard tanpa kehilangan posisi', async ({ page }) => {
    await page.goto('/simulasi');
    await device(page).getByRole('button', { name: /Mie Ayam/ }).press('Enter');
    await expect(screen(page, 'HP pelanggan')).toBeFocused();
    const heading = page.getByRole('heading', { name: 'Pilih level pedas dan tambahan', exact: true });
    await expect(heading).toBeInViewport();
    await expect(device(page).getByRole('group')).toHaveCount(1);
    // Ganti menu → level → tambahan. Berpindah kolom tidak boleh menggeser halaman ke langkah lain.
    await page.keyboard.press('Tab');
    await expect(device(page).getByRole('button', { name: 'Ganti menu' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(device(page).getByRole('radio', { name: 'Level 2' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(device(page).getByRole('radio', { name: 'Level 3' })).toBeChecked();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await expect(device(page).getByRole('checkbox', { name: 'Telur ceplok' })).not.toBeChecked();
    await expect(heading).toBeInViewport();
    for (let press = 0; press < 3; press++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(device(page).getByRole('button', { name: 'Bayar Rp 20.000' })).toBeVisible();
    await expect(screen(page, 'HP pelanggan')).toBeFocused();
});

test('hanya menggulir: perangkat berubah HP → tablet → laptop dengan pesanan contoh, dan kembali lagi', async ({ page }) => {
    await page.goto('/simulasi');
    await expect(device(page)).toHaveAttribute('data-shape', 'phone');
    await readStep(page, 'Kasir memindai, pesanan masuk dapur');
    await expect(screen(page, 'HP kasir')).toBeInViewport();
    await readStep(page, 'Dapur memasak sesuai urutan');
    await expect(device(page)).toHaveAttribute('data-shape', 'tablet');
    await expect(screen(page, 'Tablet dapur')).toContainText('Nasi Goreng Spesial');
    await readStep(page, 'Kamu melihat hasilnya');
    await expect(device(page)).toHaveAttribute('data-shape', 'laptop');
    await expect(screen(page, 'Laptop pemilik')).toBeInViewport();
    // Hanya satu layar yang tersisa untuk pembaca layar.
    await expect(device(page).getByRole('group')).toHaveCount(1);
    await readStep(page, 'Scan QR di meja, menu terbuka');
    await expect(device(page)).toHaveAttribute('data-shape', 'phone');
    await expect(device(page).getByRole('button', { name: /Nasi Rendang/ })).toBeVisible();
});

test('di HP kecil tombol simulasi cukup besar untuk jari', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto('/simulasi');
    await press(page, /Mie Ayam/);
    const box = await device(page).getByRole('button', { name: /^Tambah Rp/ }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(28);
    expect(box!.width).toBeGreaterThanOrEqual(120);
});

test('bentuk perangkat benar-benar berubah, bukan cuma namanya', async ({ page }) => {
    await page.goto('/simulasi');
    const ratio = () => device(page).evaluate((element) => element.clientWidth / element.clientHeight);
    await expect.poll(ratio).toBeLessThan(0.6);
    await readStep(page, 'Kamu melihat hasilnya');
    await expect.poll(ratio).toBeGreaterThan(1.4);
});

for (const width of [320, 390, 768, 1280]) {
    test(`lebar ${width}: tidak bisa digeser ke samping, perangkat utuh di layar, dan teks tidak tertutup`, async ({ page }) => {
        await page.setViewportSize({ width, height: width < 768 ? 700 : 900 });
        await page.goto('/simulasi');
        for (const name of ['Scan QR di meja, menu terbuka', 'Dapur memasak sesuai urutan', 'Kamu melihat hasilnya']) {
            await readStep(page, name);
            await expect(device(page)).toBeInViewport({ ratio: 1 });
            const heading = page.getByRole('heading', { name, exact: true });
            // Titik tengah judul harus milik judul itu sendiri, bukan panggung perangkat yang menempel di atas.
            expect(await heading.evaluate((element) => {
                const box = element.getBoundingClientRect();
                return element.contains(document.elementFromPoint(box.left + 4, box.top + box.height / 2));
            })).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
}
