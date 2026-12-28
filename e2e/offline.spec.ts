import { expect, test, type Page } from '@playwright/test';
import { API, employee, fail, fits, lowStock, ok, seed } from './helpers';
import { BLUETOOTH, fakeBluetooth, readPaper, readPrinter, savedPrinter, setPrinter } from './printer';

// Banyak yang menunggu server dianggap mati, jadi dijalankan bersamaan.
test.describe.configure({ mode: 'parallel' });

const PHOTO = 'https://foto.supabase.co/storage/v1/object/public/menus/nasi.png';
const food = { id: 1, name: 'Makanan' };
const drink = { id: 2, name: 'Minuman' };
const menus = [
    { id: 1, name: 'Nasi Goreng', price: 20000, category: food, image_url: PHOTO, description: 'Pakai telur', has_spice_level: false, spice_levels: [], stock_remaining: 2, addon_groups: [] },
    {
        id: 2, name: 'Kopi Susu', price: 15000, category: drink, image_url: 'http://be.test:8000/images/default-menu.svg', description: null, has_spice_level: true, spice_levels: [0, 1], stock_remaining: 10,
        addon_groups: [{ id: 7, name: 'Ukuran', min_select: 1, max_select: 1, addons: [{ id: 71, name: 'Besar', price: 3000, is_available: true }] }],
    },
];

/** Server tiruan yang bisa dimatikan. `send` menentukan jawaban untuk pesanan darurat. */
async function server(page: Page, list: unknown[] = menus) {
    type Reply = { status: number; json: unknown };
    const state = { isUp: true, send: (_order: Record<string, unknown>): Reply | Promise<Reply> => ok({ code: 'PSD-1', total: 0, shortages: [] }, 201), sent: [] as Record<string, unknown>[] };
    await page.route(`${API}/**`, (route) => {
        if (!state.isUp) return route.abort();
        const url = route.request().url();
        if (url.endsWith('/internal/auth/me')) return route.fulfill(ok(employee('kasir')));
        if (url.endsWith('/internal/cashier/menus')) return route.fulfill(ok(list));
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
const cartLine = (page: Page) => page.getByTestId('offline-line');
const card = (page: Page, name: string) => page.getByTestId('menu-card').filter({ hasText: name });
const queueButton = (page: Page, count: number) => page.getByRole('button', { name: `Belum terkirim: ${count}` });
const emergency = (page: Page) => page.getByRole('heading', { name: 'Mode darurat' });
const backBar = (page: Page) => page.getByRole('status').filter({ hasText: 'Server sudah tersambung lagi' });
const closeDialog = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Tutup' }).click();

const addMenu = (page: Page, name: string) => card(page, name).click();

async function sellRice(page: Page) {
    await addMenu(page, 'Nasi Goreng');
    await page.getByRole('button', { name: /Uang diterima/ }).click();
    await page.getByRole('button', { name: 'Sudah ditulis' }).click();
}

/** Buka kasir saat server hidup (data tersimpan), lalu server mati: layarnya berpindah sendiri ke mode darurat. */
async function goDown(page: Page, list?: unknown[]) {
    await seed(page, 'kasir');
    const state = await server(page, list);
    await page.goto('/kasir');
    await snapshotSaved(page);
    state.isUp = false;
    await page.getByRole('button', { name: 'Perbarui' }).click();
    await expect(emergency(page)).toBeVisible({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/kasir\/darurat$/);
    return state;
}

/** Perangkat yang sudah pernah membuka kasir, lalu dibuka lagi saat server mati. */
async function seedSnapshot(page: Page, owner = 'pesdul/01') {
    await page.addInitScript(([key, list]) => localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), menus: list })), [`pesduls_offline_menus:${owner}`, menus] as const);
}

for (const path of ['/', '/kasir', '/antrean', '/kasir/scan', '/kasir/transaksi'])
    test(`membuka ${path} saat server mati langsung ke mode darurat`, async ({ page }) => {
        await seed(page, 'kasir');
        await seedSnapshot(page);
        await page.goto(path);
        await expect(emergency(page)).toBeVisible({ timeout: 10_000 });
        await expect(page).toHaveURL(/\/kasir\/darurat$/);
        // Tidak ada menu yang tidak berguna selama server mati, dan tidak ada jalan untuk terkunci di luar.
        await expect(page.getByRole('navigation')).toHaveCount(0);
        for (const name of ['Perbarui', 'Keluar']) await expect(page.getByRole('button', { name })).toHaveCount(0);
        // Tombol kembali di browser tidak membawa ke halaman yang mati.
        await page.goBack().catch(() => {});
        if (page.url().includes('/kasir')) await expect(emergency(page)).toBeVisible({ timeout: 10_000 });
    });

test('server yang diam saja, bukan menolak, juga dikenali', async ({ page }) => {
    await seed(page, 'kasir');
    await seedSnapshot(page);
    await page.route(`${API}/**`, () => {
        /* sengaja tidak pernah dijawab */
    });
    await page.goto('/kasir');
    expect(await page.evaluate(() => navigator.onLine)).toBe(true);
    await expect(emergency(page)).toBeVisible({ timeout: 14_000 });
});

test('satu gangguan sesaat tidak memindahkan layar', async ({ page }) => {
    await seed(page, 'kasir');
    const state = await server(page);
    await page.goto('/kasir');
    await snapshotSaved(page);
    state.isUp = false;
    // Beberapa permintaan gagal bersamaan, tapi itu satu gangguan.
    await page.getByRole('button', { name: 'Perbarui' }).click();
    await page.waitForTimeout(700);
    state.isUp = true;
    await page.waitForTimeout(5000);
    await expect(page).toHaveURL(/\/kasir$/);
    await expect(page.getByRole('heading', { name: 'Siap dipanggil' })).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
});

test('belum ada menu tersimpan: penjelasannya jelas, bukan layar kosong', async ({ page }) => {
    await seed(page, 'kasir');
    await page.goto('/kasir');
    await expect(emergency(page)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Data menu belum tersimpan di perangkat ini/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Uang diterima/ })).toHaveCount(0);
});

test('HP: cari, kategori, kartu menu, lalu keranjang', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await goDown(page);
    expect(await fits(emergency(page))).toBe(true);
    await page.getByRole('button', { name: 'Switch to English' }).click();
    expect(await fits(page.getByRole('heading', { name: 'Emergency mode' }))).toBe(true);
    await page.getByRole('button', { name: 'Switch to Indonesian' }).click();
    await expect(card(page, 'Nasi Goreng')).toContainText('Rp 20.000');
    await expect(card(page, 'Nasi Goreng')).toContainText('Sisa 2');
    const chips = page.getByRole('group', { name: 'Kategori' });
    await chips.getByRole('button', { name: 'Minuman' }).click();
    await expect(page.getByTestId('menu-card')).toHaveCount(1);
    await chips.getByRole('button', { name: 'Semua' }).click();
    await page.getByLabel('Cari menu').fill('goreng nasi');
    await expect(page.getByTestId('menu-card')).toHaveCount(1);
    await page.getByLabel('Cari menu').fill('bakso');
    await expect(page.getByText('Menu tidak ditemukan.')).toBeVisible();
    await page.getByLabel('Cari menu').fill('');

    const openCart = page.getByRole('button', { name: /Lihat keranjang/ });
    await expect(openCart).toHaveCount(0);
    await addMenu(page, 'Nasi Goreng');
    await expect(card(page, 'Nasi Goreng')).toContainText('Sisa 1');
    await addMenu(page, 'Nasi Goreng');
    // Dua kali tekan menu yang sama menjadi satu baris berjumlah dua, dan stoknya habis.
    await expect(card(page, 'Nasi Goreng')).toContainText('Habis');
    await expect(card(page, 'Nasi Goreng')).toBeDisabled();
    await expect(page.getByTestId('menu-count')).toHaveText('2');
    // Bisa dikurangi lagi dari kotaknya, juga saat stoknya habis terpakai.
    await page.getByRole('button', { name: 'Kurangi satu Nasi Goreng' }).click();
    await expect(page.getByTestId('menu-count')).toHaveText('1');
    await expect(card(page, 'Nasi Goreng')).toContainText('Sisa 1');
    await addMenu(page, 'Nasi Goreng');
    await expect(openCart).toContainText('2 menu');
    await expect(openCart).toContainText('Rp 40.000');
    await expect(cartLine(page)).toBeHidden();
    await openCart.click();
    await expect(cartLine(page)).toHaveCount(1);
    await expect(card(page, 'Kopi Susu')).toBeHidden();
    await cartLine(page).getByLabel('Catatan Nasi Goreng').fill('tanpa bawang');
    await page.getByRole('button', { name: 'Kurangi Nasi Goreng' }).click();
    await expect(page.getByTestId('offline-total')).toContainText('Rp 20.000');
    await page.getByRole('button', { name: 'Kembali ke menu' }).click();
    await expect(card(page, 'Kopi Susu')).toBeVisible();
    // Baris yang sudah diberi catatan tidak ikut bertambah.
    await addMenu(page, 'Nasi Goreng');
    await openCart.click();
    await expect(cartLine(page)).toHaveCount(2);
    // Tombol kembali HP menutup keranjang, bukan halamannya.
    await page.goBack();
    await expect(card(page, 'Kopi Susu')).toBeVisible();
    await expect(page).toHaveURL(/\/kasir\/darurat$/);
    await openCart.click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.getByRole('button', { name: /Uang diterima/ }).click();
    await expect(page.getByTestId('offline-slip')).toContainText('tanpa bawang');
    await page.getByRole('button', { name: 'Sudah ditulis' }).click();
    // Pesanan berikutnya mulai lagi dari daftar menu.
    await expect(card(page, 'Kopi Susu')).toBeVisible();
    await expect(openCart).toHaveCount(0);

    await addMenu(page, 'Kopi Susu');
    expect(await fits(page.getByRole('button', { name: /Tambah Rp/ }))).toBe(true);
});

const many = Array.from({ length: 30 }, (_, index) => ({
    ...menus[0], id: 100 + index, name: index === 1 ? 'Nasi Goreng Kampung Ikan Asin Pete Pedas Manis' : `Menu ${index + 1}`, stock_remaining: 5, category: index % 2 ? food : drink,
}));
for (const { width, height, columns } of [
    { width: 360, height: 740, columns: 2 },
    { width: 820, height: 1180, columns: 3 },
    { width: 1024, height: 768, columns: 4 },
    { width: 1280, height: 800, columns: 5 },
])
    test(`lebar ${width}: ${columns} kotak menu sebaris langsung di halaman`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await goDown(page, many);
        await expect(page.getByTestId('menu-card')).toHaveCount(30);
        await expect(page.getByRole('button', { name: 'Tambah makanan' })).toHaveCount(0);
        const boxes = await page.getByTestId('menu-card').evaluateAll((cards) => cards.map((element) => element.getBoundingClientRect()).map(({ top, height: boxHeight }) => ({ top, boxHeight })));
        const firstRow = boxes.filter((box) => box.top === boxes[0].top);
        expect(firstRow).toHaveLength(columns);
        // Satu baris sama tinggi walau ada nama yang panjang.
        expect(new Set(firstRow.map((box) => Math.round(box.boxHeight))).size).toBe(1);

        // Pencarian dan kategori tetap terjangkau saat kotaknya digulir sampai bawah.
        await card(page, 'Menu 30').scrollIntoViewIfNeeded();
        await expect(page.getByLabel('Cari menu')).toBeInViewport();
        await page.getByRole('group', { name: 'Kategori' }).getByRole('button', { name: 'Makanan' }).click();
        await expect(card(page, 'Menu 4').first()).toBeInViewport();
        await expect(page.getByRole('button', { name: /Uang diterima/ })).toHaveCount(width >= 1024 ? 1 : 0);
        expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])).toEqual([0, 0]);
    });

test('layar lebar: keranjang selalu terlihat di samping menu', async ({ page }) => {
    await goDown(page);
    await addMenu(page, 'Nasi Goreng');
    await expect(cartLine(page)).toBeVisible();
    await expect(card(page, 'Kopi Susu')).toBeVisible();
    await expect(page.getByRole('button', { name: /Lihat keranjang/ })).toHaveCount(0);
});

test('foto yang gagal dimuat diganti gambar bawaan', async ({ page }) => {
    await page.route('https://foto.supabase.co/**', (route) => route.abort());
    await goDown(page);
    for (const name of ['Nasi Goreng', 'Kopi Susu']) {
        await expect(card(page, name).locator('img')).toHaveAttribute('src', '/default-menu.svg');
        await expect.poll(() => card(page, name).locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
});

test('pesanan yang sedang disusun kembali setelah dimuat ulang, hanya untuk cabang yang sama', async ({ page }) => {
    await goDown(page);
    await seedSnapshot(page, 'pesdul/02');
    await addMenu(page, 'Nasi Goreng');
    await cartLine(page).getByLabel('Catatan Nasi Goreng').fill('tanpa bawang');
    await page.getByRole('button', { name: 'Makan di tempat' }).click();
    await page.getByLabel('Nomor meja').fill('A3');

    // Ke pengaturan printer dan kembali: pesanannya tetap.
    await page.getByRole('button', { name: 'Printer struk' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Nomor meja')).toHaveValue('A3');
    await page.reload();
    await expect(cartLine(page).getByLabel('Catatan Nasi Goreng')).toHaveValue('tanpa bawang');
    await expect(page.getByLabel('Nomor meja')).toHaveValue('A3');

    const moveTo = (code: string) => page.evaluate((branchCode) => {
        const staff = JSON.parse(localStorage.getItem('pesduls_staff')!);
        localStorage.setItem('pesduls_staff', JSON.stringify({ ...staff, branch: { ...staff.branch, code: branchCode } }));
    }, code);
    await moveTo('02');
    await page.reload();
    await expect(card(page, 'Nasi Goreng')).toBeVisible();
    await expect(cartLine(page)).toHaveCount(0);
    await moveTo('01');
    await page.reload();
    await expect(cartLine(page)).toHaveCount(1);

    // Setelah uang diterima, tidak ada yang tersisa untuk dipulihkan.
    await page.getByRole('button', { name: /Uang diterima/ }).click();
    await page.reload();
    await expect(queueButton(page, 1)).toBeVisible();
    await expect(cartLine(page)).toHaveCount(0);
});

test('server tersambung lagi: diberi tahu, layar tidak berpindah sendiri', async ({ page }) => {
    const state = await goDown(page);
    await sellRice(page);
    await addMenu(page, 'Nasi Goreng');
    await expect(backBar(page)).toHaveCount(0);
    state.isUp = true;
    await expect(backBar(page)).toBeVisible({ timeout: 15_000 });
    await expect(queueButton(page, 0)).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/kasir\/darurat$/);
    await expect(cartLine(page)).toHaveCount(1);
    await page.getByRole('link', { name: 'Kembali ke kasir' }).click();
    await expect(page.getByRole('heading', { name: 'Siap dipanggil' })).toBeVisible();
    await expect(page).toHaveURL(/\/kasir$/);
});

test('keluar saat server mati: dijelaskan dan minta kepastian di halaman akun', async ({ page }) => {
    await goDown(page);
    await sellRice(page);
    await page.goto('/akun');
    await expect(page.getByText(/baru bisa masuk lagi setelah server tersambung/)).toBeVisible({ timeout: 10_000 });
    const messages: string[] = [];
    page.once('dialog', (dialog) => {
        messages.push(dialog.message());
        return dialog.dismiss();
    });
    await page.getByRole('button', { name: 'Keluar' }).click();
    expect(messages[0]).toContain('baru bisa masuk lagi');
    await expect(page).toHaveURL(/\/akun$/);
    await page.getByRole('link', { name: 'Papan' }).click();
    await expect(emergency(page)).toBeVisible();
});

test('server mati: kasir mencatat penjualan, stok berkurang, lalu terkirim saat tersambung', async ({ page }) => {
    const state = await goDown(page);

    await addMenu(page, 'Kopi Susu');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: /Tambah Rp/ })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Level 1' }).click();
    await dialog.getByText('Besar').click();
    await dialog.getByLabel('Catatan').fill('tanpa gula');
    await dialog.getByRole('button', { name: 'Tambah Rp 18.000' }).click();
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
    await queueButton(page, 1).click();
    await expect(queued(page)).toContainText('D-01');
    await closeDialog(page);

    // Nasi goreng cuma 2 dan sudah terjual di antrean: tidak bisa dipilih lagi.
    await expect(card(page, 'Nasi Goreng')).toBeDisabled();
    await expect(card(page, 'Nasi Goreng')).toContainText('Habis');

    state.isUp = true;
    await expect(queueButton(page, 0)).toBeVisible({ timeout: 15_000 });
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
    await queueButton(page, 1).click();
    await expect(queued(page)).toHaveCount(1);

    await page.goto('/akun');
    page.once('dialog', (dialog) => dialog.accept());
    await expect(page.getByText(/baru bisa masuk lagi setelah server tersambung/)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('pesduls_offline_queue'))).toContain('D-01');
});

test('pesanan yang ditolak server ditahan dan tidak dikirim berulang', async ({ page }) => {
    const state = await goDown(page);
    await sellRice(page);
    state.send = () => fail(422, 'VALIDATION_ERROR', { errors: { 'items.0.menu_id': ['Menu tidak tersedia.'] } });
    state.isUp = true;
    await queueButton(page, 1).click();
    await expect(queued(page)).toContainText('Menu tidak tersedia.', { timeout: 15_000 });
    // Yang ditolak tidak akan terkirim sendiri, jadi jangan dijanjikan.
    await expect(page.getByRole('dialog')).toContainText('1 ditolak server');
    await expect(page.getByRole('dialog')).not.toContainText('Terkirim sendiri');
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
    await queueButton(page, 1).click();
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
    await queueButton(page, 1).click({ timeout: 15_000 });
    await expect(queued(page)).toHaveCount(1);
    await expect(queued(page)).toContainText('D-01');
    // Error dari satu pesanan bukan tanda server mati.
    await expect(backBar(page)).toBeVisible();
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
    await queueButton(page, 2).click();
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
    await expect(banner(page)).toContainText('minta catatan kertas', { timeout: 10_000 });
    await expect(banner(page).getByRole('link')).toHaveCount(0);
    // Layarnya tidak berpindah: mode darurat hanya untuk kasir.
    await expect(page).toHaveURL(/\/dapur$/);
    await expect(page.getByRole('button', { name: 'Keluar' })).toBeVisible();
});

const slip = (page: Page) => page.getByTestId('offline-slip');
const printed = async (page: Page) => readPaper((await readPrinter(page)).chunks);

test('mode darurat: struk pelanggan dan catatan dapur dicetak tanpa server', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await goDown(page);
    await addMenu(page, 'Kopi Susu');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: /Tambah Rp/ })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Level 1' }).click();
    await dialog.getByText('Besar').click();
    await dialog.getByLabel('Catatan').fill('tanpa gula');
    await dialog.getByRole('button', { name: 'Tambah Rp 18.000' }).click();
    await page.getByRole('button', { name: 'Makan di tempat' }).click();
    await page.getByLabel('Nomor meja').fill('A3');
    await page.getByRole('button', { name: /Uang diterima/ }).click();

    await expect(slip(page)).toContainText('Kalau printer bermasalah, tulis ini di kertas.');
    await slip(page).getByRole('button', { name: 'Cetak untuk dapur' }).click();
    await expect(slip(page).getByText('Sudah dikirim ke printer.')).toBeVisible();
    const kitchen = await printed(page);
    expect(kitchen.lines[0]).toEqual({ text: 'D-01', isBold: true, size: 3 });
    expect(kitchen.texts).toEqual(expect.arrayContaining(['MAKAN DI TEMPAT', 'MEJA A3', '1X KOPI SUSU', '  + BESAR', '  PEDAS LVL 1', '  CATATAN: TANPA GULA']));
    expect(kitchen.texts.join('\n')).not.toMatch(/\d\.000|CETAK ULANG/);

    await setPrinter(page, { chunks: [] });
    await slip(page).getByRole('button', { name: 'Cetak struk' }).click();
    await expect.poll(async () => (await printed(page)).isCut).toBe(true);
    const receipt = await printed(page);
    // Karyawan yang tersimpan sebelum pembaruan ini tidak punya alamat cabang: barisnya dilewati.
    expect(receipt.texts.slice(0, 4)).toEqual(['             PESDUL', '             PUSAT', '', '-'.repeat(32)]);
    expect(receipt.texts[4]).toMatch(/^\d\d\.\d\d\.\d\d-\d\d:\d\d\/BUDI\/01$/);
    expect(receipt.texts).toEqual(expect.arrayContaining(['D-01             DINE IN/MEJA A3', 'KOPI SUSU     1  15.000   15.000', '  + BESAR     1   3.000    3.000', '        TUNAI (LUNAS) :   18.000']));
    await page.getByRole('button', { name: 'Selesai' }).click();

    // Dari daftar yang belum terkirim: ditandai cetak ulang, supaya dapur tidak memasak dua kali.
    await queueButton(page, 1).click();
    await queued(page).getByRole('button', { name: 'Cetak D-01' }).click();
    for (const name of ['Cetak untuk dapur', 'Cetak struk']) {
        await setPrinter(page, { chunks: [] });
        await slip(page).getByRole('button', { name }).click();
        await expect.poll(async () => (await printed(page)).isCut).toBe(true);
        expect((await printed(page)).texts.map((text) => text.trim())).toContain('CETAK ULANG');
    }
    await page.keyboard.press('Escape');
    await expect(slip(page)).toHaveCount(0);
    await expect(queued(page)).toHaveCount(1);
});

test('mode darurat: gagal mencetak tidak menghapus penjualan, dan tetap bisa ditulis tangan', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    const state = await goDown(page);
    await setPrinter(page, { isOutOfRange: true });
    await page.evaluate(() => sessionStorage.setItem('printer-allowed', '1'));
    await addMenu(page, 'Nasi Goreng');
    await page.getByRole('button', { name: /Uang diterima/ }).click();
    await slip(page).getByRole('button', { name: 'Cetak untuk dapur' }).click();
    await expect(slip(page).getByRole('alert')).toContainText('tidak bisa dihubungi');
    await expect(slip(page)).toContainText('1× Nasi Goreng');
    await page.getByRole('button', { name: 'Sudah ditulis' }).click();
    await expect(queueButton(page, 1)).toBeVisible();
    state.isUp = true;
    await expect(queueButton(page, 0)).toBeVisible({ timeout: 15_000 });
    expect(state.sent).toHaveLength(1);
});

test('mode darurat tanpa printer: petunjuk menulis di kertas tetap ada', async ({ page }) => {
    await fakeBluetooth(page);
    await goDown(page);
    await page.getByRole('button', { name: 'Printer struk' }).click();
    await expect(page.getByRole('dialog', { name: 'Printer struk' }).getByRole('button', { name: 'Hubungkan printer' })).toBeVisible();
    await page.keyboard.press('Escape');
    await addMenu(page, 'Nasi Goreng');
    await page.getByRole('button', { name: /Uang diterima/ }).click();
    await expect(slip(page)).toContainText('Tulis ini di kertas untuk dapur.');
    await expect(page.getByRole('button', { name: 'Sudah ditulis' })).toBeVisible();
});

test.describe('hasil build', () => {
    test.use({ serviceWorkers: 'allow' });

    test('app tetap bisa dibuka saat internet mati total, juga setelah ditutup', async ({ page, context }) => {
        const worker = await page.request.get('/sw.js');
        test.skip(!worker.headers()['content-type']?.includes('javascript'), 'sw.js hanya ada di hasil build');

        // Halaman yang dibuka lagi nanti juga tidak boleh menyentuh server sungguhan.
        await context.route(`${API}/**`, (route) => route.abort());
        let photoRequests = 0;
        await context.route('https://foto.supabase.co/**', (route) => {
            photoRequests++;
            return route.fulfill({ path: 'src/assets/hero.png', headers: { 'access-control-allow-origin': '*' } });
        });
        await fakeBluetooth(page);
        await seed(page, 'kasir');
        const state = await server(page);
        await page.goto('/kasir');
        await snapshotSaved(page);
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        // Foto diambil lebih dulu, sebelum layar menunya pernah dibuka.
        await page.getByRole('button', { name: 'Perbarui' }).click();
        await expect.poll(() => page.evaluate(async (url) => !!(await caches.match(url)), PHOTO)).toBe(true);
        const requestsWhileOnline = photoRequests;

        // Server tiruan ikut dimatikan: jawaban dari page.route tetap sampai walau browser offline.
        state.isUp = false;
        await context.unroute('https://foto.supabase.co/**');
        await context.route('https://foto.supabase.co/**', (route) => {
            photoRequests++;
            return route.abort();
        });
        await context.setOffline(true);
        // Buktikan jaringannya benar-benar putus, juga untuk service worker.
        expect(await page.evaluate(() => fetch('/tidak-disimpan').then(() => 'tersambung', () => 'putus'))).toBe('putus');
        await expect(emergency(page)).toBeVisible({ timeout: 10_000 });
        await page.reload();
        await expect(emergency(page)).toBeVisible();
        const width = () => card(page, 'Nasi Goreng').locator('img').evaluate((image: HTMLImageElement) => [image.getAttribute('src'), image.naturalWidth > 0]);
        await expect.poll(width).toEqual([PHOTO, true]);
        expect(photoRequests).toBe(requestsWhileOnline);
        await sellRice(page);
        await queueButton(page, 1).click();
        await expect(queued(page)).toHaveCount(1);

        // Printer baru dihubungkan setelah semuanya mati, tanpa satu permintaan pun ke jaringan.
        await queued(page).getByRole('button', { name: 'Cetak D-01' }).click();
        const requests: string[] = [];
        page.on('request', (request) => !request.url().includes('/api/') && requests.push(request.url()));
        await slip(page).getByRole('button', { name: 'Cetak struk' }).click();
        const settings = page.getByRole('dialog', { name: 'Printer struk' });
        await settings.getByRole('button', { name: 'Hubungkan printer' }).click();
        await settings.getByRole('button', { name: 'Cetak struk' }).click();
        await expect(slip(page).getByText('Sudah dikirim ke printer.')).toBeVisible();
        expect((await printed(page)).texts).toContain('        TUNAI (LUNAS) :   20.000');
        expect(requests).toEqual([]);

        // Ditutup di tengah menyusun pesanan, lalu dibuka lagi dari alamat depan.
        await page.getByRole('dialog', { name: 'Pesanan D-01' }).getByRole('button', { name: 'Tutup' }).click();
        await closeDialog(page);
        await addMenu(page, 'Nasi Goreng');
        await expect(cartLine(page)).toHaveCount(1);
        await page.close();
        const reopened = await context.newPage();
        await reopened.goto('/');
        await expect(emergency(reopened)).toBeVisible({ timeout: 10_000 });
        await expect(cartLine(reopened)).toContainText('Nasi Goreng');
        await expect(queueButton(reopened, 1)).toBeVisible();
    });

    test('foto lama dibuang, dan pembaruan app tidak ikut menghapus foto', async ({ page, context }) => {
        const worker = await page.request.get('/sw.js');
        test.skip(!worker.headers()['content-type']?.includes('javascript'), 'sw.js hanya ada di hasil build');
        await context.route('https://foto.supabase.co/**', (route) => route.fulfill({ path: 'src/assets/hero.png', headers: { 'access-control-allow-origin': '*' } }));
        await seed(page, 'kasir');
        await server(page);
        await page.goto('/kasir');
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        const kept = await page.evaluate(async () => {
            const cache = await caches.open('pesduls-photos');
            for (let index = 0; index < 150; index++) await cache.put(`https://foto.supabase.co/lama-${index}.png`, new Response('x'));
            await new Promise((resolve) => {
                const image = new Image();
                image.onload = resolve;
                image.src = 'https://foto.supabase.co/baru.png';
            });
            const deadline = Date.now() + 5000;
            while (!(await caches.match('https://foto.supabase.co/baru.png')) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
            await new Promise((resolve) => setTimeout(resolve, 200));
            return { count: (await cache.keys()).length, hasOldest: !!(await cache.match('https://foto.supabase.co/lama-0.png')), hasNewest: !!(await cache.match('https://foto.supabase.co/baru.png')) };
        });
        expect(kept).toEqual({ count: 150, hasOldest: false, hasNewest: true });
        // Pembersihan simpanan versi lama hanya menyentuh berkas app.
        expect(await worker.text()).toContain("key.startsWith('pesduls-shell-')");
    });
});
