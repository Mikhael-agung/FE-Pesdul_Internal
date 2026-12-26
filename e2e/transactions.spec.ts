import { expect, test, type Page } from '@playwright/test';
import { API, branches, fail, ok, seed } from './helpers';
import { BLUETOOTH, fakeBluetooth, readPaper, readPrinter, savedPrinter } from './printer';

const todayText = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const at = (time: string) => `${todayText()}T${time}:00+07:00`;
const row = (extra: object = {}) => ({
    code: 'PSD-261226-0007', transacted_at: at('12:01'), customer_name: 'Budi', branch: { code: '01', name: 'Pusat' }, order_type: 'dine_in', table_number: '5',
    status: 'picked_up', payment_method: 'cashier', cashier_payment: 'cash', cashier_name: 'Sari', is_offline: false, total: 45000, refunded_total: 0, ...extra,
});
const rows = [
    row(),
    row({ code: 'PSD-261226-0006', customer_name: null, is_offline: true, order_type: 'takeaway', table_number: null, transacted_at: at('11:40'), total: 20000 }),
    row({ code: 'PSD-261226-0005', customer_name: 'Agung', payment_method: 'qris', cashier_payment: null, status: 'cooking', transacted_at: at('11:20'), total: 30000 }),
    row({ code: 'PSD-261226-0004', customer_name: 'Siti', cashier_payment: 'qris', transacted_at: at('10:05'), total: 15000, branch: { code: '02', name: 'Dago' } }),
    row({ code: 'PSD-261226-0003', customer_name: 'Rina', cashier_payment: null, transacted_at: at('09:30'), total: 10000 }),
];
const detail = (extra: object = {}) => ({
    ...row(), company_name: 'Pesdul', branch: { code: '01', name: 'Pusat', address: 'Jl. Contoh 1' }, created_at: at('11:55'), paid_at: '2026-12-23T12:30:00+07:00', scanned_at: at('12:01'), done_at: at('12:15'), picked_up_at: null,
    can_restock: false, refunds: [],
    items: [{ id: 11, refunded_qty: 0, name: 'Soto', qty: 2, unit_price: 20000, spice_level: 2, note: 'tanpa seledri', addons: [{ group_name: 'Tambahan', name: 'Telur', price: 2500 }], subtotal: 45000 }], ...extra,
});

/** Mencatat isian yang dikirim tiap permintaan daftar. */
async function serve(page: Page, reply: (query: Record<string, string>) => object = () => ({})) {
    const queries: Record<string, string>[] = [];
    await page.route(`${API}/internal/transactions?**`, (route) => {
        const query = Object.fromEntries(new URL(route.request().url()).searchParams);
        queries.push(query);
        return route.fulfill({ json: { data: rows, summary: { total_sales: 120000, total_orders: 5 }, meta: { current_page: Number(query.page), per_page: 20, total: 5, last_page: 1 }, ...reply(query) } });
    });
    return queries;
}
const transactions = (page: Page) => page.getByTestId('transaction');

test('admin: riwayat hari ini, ringkasan, dan cara bayar yang jelas', async ({ page }) => {
    await seed(page, 'admin');
    const queries = await serve(page);
    await page.route(`${API}/internal/reports/revenue**`, (route) => route.fulfill(ok({ summary: { total_revenue: 0, total_refund: 0, total_orders: 0 }, series: [] })));
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Transaksi', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Transaksi' })).toBeVisible();
    await expect(transactions(page)).toHaveCount(5);
    expect(queries[0]).toEqual({ from: todayText(), to: todayText(), status: 'paid', page: '1', per_page: '20' });

    await expect(page.getByTestId('transaction-summary')).toContainText('Rp 120.000');
    await expect(page.getByTestId('transaction-summary')).toContainText('5');
    const texts = ['12.01', 'Pesanan darurat', 'QRIS aplikasi', 'QRIS kasir', 'Kasir, tidak tercatat'];
    for (const [index, text] of texts.entries()) await expect(transactions(page).nth(index)).toContainText(text);
    await expect(transactions(page).first()).toContainText('Meja 5');
    await expect(transactions(page).first()).toContainText('Tunai');
    await expect(transactions(page).first()).toContainText('Rp 45.000');
    // Admin cabang hanya punya satu cabang.
    await expect(transactions(page).first()).not.toContainText('Pusat');
});

test('admin: saringan, pencarian, dan halaman', async ({ page }) => {
    await seed(page, 'admin');
    const queries = await serve(page, () => ({ meta: { current_page: 1, per_page: 20, total: 45, last_page: 3 } }));
    await page.goto('/admin/transaksi');
    await expect(transactions(page)).toHaveCount(5);
    await page.getByRole('button', { name: 'Berikutnya' }).click();
    await expect.poll(() => queries.at(-1)!.page).toBe('2');

    // Ganti saringan kembali ke halaman pertama.
    await page.getByLabel('Status').selectOption({ label: 'Semua' });
    await expect.poll(() => queries.at(-1)).toEqual({ from: todayText(), to: todayText(), page: '1', per_page: '20' });
    await page.getByLabel('Cara bayar').selectOption({ label: 'QRIS kasir' });
    await expect.poll(() => queries.at(-1)!.payment).toBe('qris');

    const before = queries.length;
    await page.getByLabel('Cari kode atau nama').pressSequentially('budi', { delay: 40 });
    await expect.poll(() => queries.at(-1)!.search).toBe('budi');
    expect(queries.length).toBe(before + 1);

    await page.getByLabel('Dari').fill('2026-12-01');
    await expect.poll(() => queries.at(-1)!.from).toBe('2026-12-01');
    const complete = queries.length;
    await page.getByLabel('Dari').fill('2025-01-01');
    await expect(page.getByRole('alert')).toContainText('Rentang paling panjang 366 hari.');
    await page.getByLabel('Dari').fill('');
    await expect(page.getByRole('alert')).toContainText('Isi tanggal awal dan akhir.');
    expect(queries.length).toBe(complete);
});

test('kasir: hanya hari ini, tanpa tanggal dan tanpa ringkasan', async ({ page }) => {
    await seed(page, 'kasir');
    const queries = await serve(page, () => ({ summary: null }));
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));
    await page.goto('/kasir');
    const nav = page.getByRole('navigation');
    await expect(nav.getByRole('link', { name: 'Papan' })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: 'Transaksi', exact: true }).click();
    await expect(page).toHaveURL(/\/kasir\/transaksi$/);
    await expect(nav.locator('[aria-current="page"]')).toHaveText('Transaksi');
    await expect(transactions(page)).toHaveCount(5);
    await expect(page.getByLabel('Dari')).toHaveCount(0);
    await expect(page.getByTestId('transaction-summary')).toHaveCount(0);
    expect(queries[0]).toEqual({ status: 'paid', page: '1', per_page: '20' });
});

test('Super Admin: cabang tampil hanya saat melihat semua cabang', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await serve(page);
    await page.goto('/admin/transaksi');
    await expect(transactions(page).nth(3)).toContainText('Dago');
    await page.getByLabel('Cabang').selectOption('01');
    await expect(transactions(page).first()).toBeVisible();
    await expect(transactions(page).nth(3)).not.toContainText('Dago');
});

test('kosong, gagal, dan dimuat', async ({ page }) => {
    await seed(page, 'admin');
    let isDown = true;
    let release = () => {};
    await page.route(`${API}/internal/transactions?**`, async (route) => {
        if (isDown) return route.fulfill(fail(500, 'SERVER_ERROR'));
        await new Promise<void>((resolve) => (release = resolve));
        return route.fulfill({ json: { data: [], summary: { total_sales: 0, total_orders: 0 }, meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } } });
    });
    await page.goto('/admin/transaksi');
    await expect(page.getByText('Pesan server.')).toBeVisible({ timeout: 15_000 });
    isDown = false;
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await expect(page.getByText('Memuat...')).toBeVisible();
    release();
    await expect(page.getByText('Tidak ada transaksi yang cocok.')).toBeVisible();
});

test('rincian transaksi, lalu cetak ulang struk', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await seed(page, 'admin');
    await serve(page);
    await page.route(`${API}/internal/transactions/PSD-261226-0007`, (route) => route.fulfill(ok(detail())));
    await page.goto('/admin/transaksi');
    await transactions(page).first().click();
    const dialog = page.getByRole('dialog', { name: 'PSD-261226-0007' });
    for (const text of ['Budi', '2× Soto', 'Level 2', 'Tambahan: Telur', 'tanpa seledri', 'Tunai', 'Sari', 'Rp 45.000', '12.15']) await expect(dialog).toContainText(text);
    await dialog.getByRole('button', { name: 'Cetak ulang struk' }).click();
    await expect(dialog.getByText('Sudah dikirim ke printer.')).toBeVisible();
    const { texts } = readPaper((await readPrinter(page)).chunks);
    expect(texts.map((text) => text.trim())).toEqual(expect.arrayContaining(['CETAK ULANG', 'JL. CONTOH 1', '23.12.26-12:30/SARI/01', 'TUNAI (LUNAS) :   45.000']));
});

test('pengaturan printer di atas rincian: Escape hanya menutup yang paling atas', async ({ page }) => {
    await fakeBluetooth(page);
    await seed(page, 'admin');
    await serve(page);
    await page.route(`${API}/internal/transactions/PSD-261226-0007`, (route) => route.fulfill(ok(detail())));
    await page.goto('/admin/transaksi');
    await transactions(page).first().click();
    await page.getByRole('button', { name: 'Cetak ulang struk' }).click();
    const settings = page.getByRole('dialog', { name: 'Printer struk' });
    await expect(settings).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'PSD-261226-0007' })).toBeVisible();
});

for (const status of ['pending_payment', 'cancelled', 'expired'])
    test(`transaksi ${status} tidak punya struk`, async ({ page }) => {
        await seed(page, 'admin');
        await serve(page, () => ({ data: [row({ status, cashier_payment: null })] }));
        await page.route(`${API}/internal/transactions/PSD-261226-0007`, (route) => route.fulfill(ok(detail({ status, paid_at: null, cashier_payment: null, cashier_name: null }))));
        await page.goto('/admin/transaksi');
        await expect(transactions(page)).toContainText({ pending_payment: 'Menunggu pembayaran', cancelled: 'Dibatalkan', expired: 'Kedaluwarsa' }[status]!);
        // Belum dibayar, jadi bukan "tidak tercatat".
        await expect(transactions(page)).not.toContainText('tidak tercatat');
        await transactions(page).click();
        await expect(page.getByRole('dialog')).toContainText('Soto');
        await expect(page.getByRole('dialog').getByRole('button', { name: /struk/ })).toHaveCount(0);
    });

for (const width of [360, 820, 1280])
    test(`nama panjang membungkus di lebar ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const longName = 'A'.repeat(100);
        for (const [role, path] of [['kasir', '/kasir/transaksi'], ['admin', '/admin/transaksi']] as const) {
            await seed(page, role);
            await page.addInitScript((currentRole) => localStorage.setItem('pesduls_staff', JSON.stringify({ ...JSON.parse(localStorage.getItem('pesduls_staff')!), role: currentRole })), role);
            await serve(page, () => ({ data: [row({ customer_name: longName, cashier_name: 'B'.repeat(100), total: 1_089_000_000, table_number: 'ABCDEFGHIJ', status: 'pending_payment' })] }));
            await page.goto(path);
            await expect(transactions(page)).toContainText(longName);
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
            await page.unrouteAll();
        }
    });

test('HP: kode pesanan dan cara bayar tidak bertumpuk', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page, 'kasir');
    await serve(page);
    await page.goto('/kasir/transaksi');
    const last = transactions(page).last();
    const name = (await last.getByText('Rina').boundingBox())!;
    const status = (await last.getByText('Diambil').boundingBox())!;
    const code = (await last.getByText('PSD-261226-').boundingBox())!;
    const payment = (await last.getByText('Kasir, tidak tercatat').boundingBox())!;
    expect(status.y).toBeLessThan(name.y + name.height);
    expect(payment.y).toBeGreaterThanOrEqual(code.y + code.height);
    expect(payment.x).toBe(name.x);
});

test('navigasi kasir muat di HP 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));
    await page.goto('/kasir');
    await expect(page.getByRole('heading', { name: 'Siap dipanggil' })).toBeVisible();
    for (const target of [...(await page.getByRole('navigation').getByRole('link').all()), page.getByRole('button', { name: 'Perbarui' }), page.getByRole('link', { name: 'Akun' }), page.getByRole('button', { name: 'Keluar' })]) {
        const box = (await target.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(360);
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
