import { expect, test, type Page } from '@playwright/test';
import { API, employee, fail, lowStock, ok, seed } from './helpers';

const menus = [
    { id: 1, name: 'Nasi Goreng', price: 20000, has_spice_level: false, spice_levels: [], stock_remaining: 2, addon_groups: [] },
    {
        id: 2, name: 'Kopi Susu', price: 15000, has_spice_level: true, spice_levels: [0, 1], stock_remaining: 10,
        addon_groups: [{ id: 7, name: 'Ukuran', min_select: 1, max_select: 1, addons: [{ id: 71, name: 'Besar', price: 3000, is_available: true }] }],
    },
];

/** Server tiruan yang bisa dimatikan. `send` menentukan jawaban untuk pesanan darurat. */
async function server(page: Page) {
    type Reply = { status: number; json: unknown };
    const state = { isUp: true, send: (_order: Record<string, unknown>): Reply | Promise<Reply> => ok({ code: 'PSD-1', total: 0, shortages: [] }, 201), sent: [] as Record<string, unknown>[] };
    await page.route(`${API}/**`, (route) => {
        if (!state.isUp) return route.abort();
        const url = route.request().url();
        if (url.endsWith('/internal/auth/me')) return route.fulfill(ok(employee('kasir')));
        if (url.endsWith('/internal/cashier/menus')) return route.fulfill(ok(menus));
        if (url.endsWith('/internal/stocks/low')) return route.fulfill(ok(lowStock()));
        if (url.endsWith('/internal/orders/offline')) {
            const order = route.request().postDataJSON();
            state.sent.push(order);
            return Promise.resolve(state.send(order)).then((reply) => route.fulfill(reply));
        }
        return route.fulfill(ok([]));
    });
    return state;
}

const banner = (page: Page) => page.getByRole('status').filter({ hasText: /Server|Koneksi|belum terkirim/ });
const snapshotSaved = (page: Page) => page.waitForFunction(() => localStorage.getItem('pesduls_offline_menus:pesdul/01'));
const queued = (page: Page) => page.getByTestId('offline-order');

async function addMenu(page: Page, name: string) {
    await page.getByRole('button', { name: 'Tambah makanan' }).click();
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(name) }).click();
}

async function sellRice(page: Page) {
    await addMenu(page, 'Nasi Goreng');
    await page.getByRole('button', { name: /Uang diterima/ }).click();
    await page.getByRole('button', { name: 'Sudah ditulis' }).click();
}

/** Buka kasir saat server hidup (data tersimpan), lalu server mati dan kasir masuk mode darurat. */
async function goDown(page: Page) {
    await seed(page, 'kasir');
    const state = await server(page);
    await page.goto('/kasir');
    await snapshotSaved(page);
    state.isUp = false;
    await page.getByRole('button', { name: 'Perbarui' }).click();
    await banner(page).getByRole('link', { name: 'Masuk mode darurat' }).click();
    await expect(page.getByRole('heading', { name: 'Mode darurat' })).toBeVisible();
    return state;
}

test('server mati: kasir mencatat penjualan, stok berkurang, lalu terkirim saat tersambung', async ({ page }) => {
    const state = await goDown(page);

    await addMenu(page, 'Kopi Susu');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Level 1' }).click();
    await dialog.getByText('Besar').click();
    await dialog.getByLabel('Catatan').fill('tanpa gula');
    await dialog.getByRole('button', { name: 'Pakai' }).click();
    await addMenu(page, 'Nasi Goreng');
    await page.getByRole('button', { name: 'Tambah Nasi Goreng' }).click();
    await expect(page.getByRole('button', { name: 'Tambah Nasi Goreng' })).toBeDisabled();
    await page.getByRole('button', { name: 'Makan di tempat' }).click();
    await page.getByLabel('Nomor meja').fill('a 3!');
    await expect(page.getByTestId('offline-total')).toContainText('58.000');
    await page.getByRole('button', { name: /Uang diterima/ }).click();

    const slip = page.getByTestId('offline-slip');
    await expect(slip).toContainText('D-01');
    await expect(slip).toContainText('Meja A3');
    await expect(slip).toContainText('2× Nasi Goreng');
    await expect(slip).toContainText('tanpa gula');
    await page.getByRole('button', { name: 'Sudah ditulis' }).click();
    await expect(queued(page)).toContainText('D-01');

    // Nasi goreng cuma 2 dan sudah terjual di antrean: tidak bisa dipilih lagi.
    await page.getByRole('button', { name: 'Tambah makanan' }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: /Nasi Goreng/ })).toBeDisabled();
    await page.keyboard.press('Escape');

    state.isUp = true;
    await expect(queued(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(banner(page)).toHaveCount(0);
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0]).toEqual({
        offline_id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
        ordered_at: expect.any(String),
        order_type: 'dine_in',
        table_number: 'A3',
        items: [
            { menu_id: 2, qty: 1, unit_price: 15000, spice_level: 1, note: 'tanpa gula', addons: [{ addon_id: 71, group_name: 'Ukuran', name: 'Besar', price: 3000 }] },
            { menu_id: 1, qty: 2, unit_price: 20000, spice_level: null, note: null, addons: [] },
        ],
    });
});

test('antrean tidak hilang saat halaman dimuat ulang atau keluar', async ({ page }) => {
    await goDown(page);
    await sellRice(page);
    await page.reload();
    await expect(queued(page)).toHaveCount(1);

    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).not.toHaveURL(/kasir/);
    expect(await page.evaluate(() => localStorage.getItem('pesduls_offline_queue'))).toContain('D-01');
});

test('pesanan yang ditolak server ditahan dan tidak dikirim berulang', async ({ page }) => {
    const state = await goDown(page);
    await sellRice(page);
    state.send = () => fail(422, 'VALIDATION_ERROR', { errors: { 'items.0.menu_id': ['Menu tidak tersedia.'] } });
    state.isUp = true;
    await expect(queued(page)).toContainText('Menu tidak tersedia.', { timeout: 15_000 });
    expect(state.sent).toHaveLength(1);

    await page.getByRole('button', { name: 'Kirim sekarang' }).click();
    await expect.poll(() => state.sent.length).toBe(2);
    expect(state.sent[1].offline_id).toBe(state.sent[0].offline_id);
    await expect(queued(page)).toHaveCount(1);

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Hapus D-01' }).click();
    await expect(queued(page)).toHaveCount(0);
});

test('server masih error saat mengirim: antrean disimpan dan dicoba lagi', async ({ page }) => {
    const state = await goDown(page);
    await sellRice(page);
    state.send = () => ({ status: 500, json: { message: 'Server Error' } });
    state.isUp = true;
    await expect.poll(() => state.sent.length, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(queued(page)).toContainText('menunggu server');

    state.send = () => ok({ code: 'PSD-1', total: 20000, shortages: [] });
    await page.getByRole('button', { name: 'Kirim sekarang' }).click();
    await expect(queued(page)).toHaveCount(0, { timeout: 15_000 });
    expect(new Set(state.sent.map((order) => order.offline_id)).size).toBe(1);
});

test('satu pesanan yang membuat server error tidak menahan pesanan lain', async ({ page }) => {
    const state = await goDown(page);
    await sellRice(page);
    await sellRice(page);
    let poison: unknown;
    state.send = (order) => {
        poison ??= order.offline_id;
        return order.offline_id === poison ? { status: 500, json: { message: 'Server Error' } } : ok({ code: 'PSD-2' }, 201);
    };
    state.isUp = true;
    await expect(queued(page)).toHaveCount(1, { timeout: 15_000 });
    await expect(queued(page)).toContainText('D-01');
    // Error dari satu pesanan bukan tanda server mati.
    await expect(banner(page)).toHaveCount(0);
});

test('pesanan yang dihapus saat antrean sedang dikirim tidak ikut terkirim', async ({ page }) => {
    const state = await goDown(page);
    await sellRice(page);
    await sellRice(page);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    state.send = () => held.then(() => ok({ code: 'PSD-1' }, 201));
    state.isUp = true;
    await expect.poll(() => state.sent.length, { timeout: 15_000 }).toBe(1);
    await expect(page.getByRole('button', { name: 'Hapus D-01' })).toBeDisabled();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Hapus D-02' }).click();
    release();
    await expect(queued(page)).toHaveCount(0);
    expect(state.sent).toHaveLength(1);
});

test('menu di pesanan yang sudah tidak dijual tidak membuat halaman kosong', async ({ page }) => {
    await goDown(page);
    await addMenu(page, 'Nasi Goreng');
    // Daftar menu diperbarui: nasi goreng sudah dinonaktifkan admin.
    await page.evaluate(() => {
        const key = 'pesduls_offline_menus:pesdul/01';
        const snapshot = JSON.parse(localStorage.getItem(key)!);
        localStorage.setItem(key, JSON.stringify({ ...snapshot, menus: snapshot.menus.filter((menu: { id: number }) => menu.id !== 1) }));
        window.dispatchEvent(new StorageEvent('storage'));
    });
    await expect(page.getByTestId('offline-line')).toContainText('Tidak dijual lagi');
    await expect(page.getByRole('button', { name: /Uang diterima/ })).toBeDisabled();
    await page.getByRole('button', { name: 'Kurangi Nasi Goreng' }).click();
    await expect(page.getByTestId('offline-line')).toHaveCount(0);
});

test('antrean cabang lain di perangkat ini diberitahukan dan tidak ikut dikirim', async ({ page }) => {
    await seed(page, 'kasir');
    const state = await server(page);
    const stranded = { offline_id: 'x', owner: 'pesdul/02', number: 'D-01', ordered_at: '2026-12-26T03:00:00.000Z', order_type: 'takeaway', table_number: null, total: 20000, items: [] };
    await page.addInitScript((order) => localStorage.setItem('pesduls_offline_queue', JSON.stringify([order])), stranded);
    await page.goto('/kasir');
    await expect(page.getByRole('status').filter({ hasText: 'cabang 02' })).toContainText('1 pesanan darurat');
    expect(state.sent).toHaveLength(0);
});

test('dapur diberi tahu pesanan baru tidak muncul', async ({ page }) => {
    await seed(page, 'dapur');
    await page.goto('/dapur');
    await expect(banner(page)).toContainText('minta catatan kertas');
    await expect(banner(page).getByRole('link')).toHaveCount(0);
});

test.describe('hasil build', () => {
    test.use({ serviceWorkers: 'allow' });

    test('app tetap bisa dibuka saat internet mati total', async ({ page, context }) => {
        const worker = await page.request.get('/sw.js');
        test.skip(!worker.headers()['content-type']?.includes('javascript'), 'sw.js hanya ada di hasil build');

        await seed(page, 'kasir');
        const state = await server(page);
        await page.goto('/kasir');
        await snapshotSaved(page);
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.waitForFunction(() => navigator.serviceWorker.controller);

        // Server tiruan ikut dimatikan: jawaban dari page.route tetap sampai walau browser offline.
        state.isUp = false;
        await context.setOffline(true);
        // Buktikan jaringannya benar-benar putus, juga untuk service worker.
        expect(await page.evaluate(() => fetch('/tidak-disimpan').then(() => 'tersambung', () => 'putus'))).toBe('putus');
        await page.reload();
        await page.goto('/kasir/darurat');
        await expect(page.getByRole('heading', { name: 'Mode darurat' })).toBeVisible();
        await sellRice(page);
        await expect(queued(page)).toHaveCount(1);
    });
});
