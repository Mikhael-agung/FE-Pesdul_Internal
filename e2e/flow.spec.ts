import { expect, test } from '@playwright/test';
import { API, ok, seed } from './helpers';

const item = { menu_id: 1, name: 'Nasi Goreng', qty: 2, unit_price: 25000, spice_level: 2, note: 'tanpa telur', addons: [], subtotal: 50000 };
const staffOrder = (status: string) => ({
    code: 'PSD-261201-0001', customer_name: 'Agung', order_type: 'takeaway', status,
    scanned_at: status === 'paid' ? null : new Date().toISOString(), done_at: null, total: 50000, items: [item],
});

test('kasir: kode manual → pratinjau → konfirmasi masuk dapur', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));
    await page.route(`${API}/internal/orders/lookup`, (route) => {
        // Token QR tidak boleh masuk URL.
        expect(route.request().method()).toBe('POST');
        expect(route.request().postDataJSON()).toEqual({ code: 'PSD-261201-0001' });
        return route.fulfill(ok(staffOrder('paid')));
    });
    await page.route(`${API}/internal/orders/scan`, (route) => {
        expect(route.request().postDataJSON()).toEqual({ code: 'PSD-261201-0001' });
        return route.fulfill(ok(staffOrder('cooking')));
    });
    await page.goto('/kasir');
    await page.getByLabel('Kode pesanan manual').fill('psd-261201-0001');
    await page.getByRole('button', { name: 'Cari' }).click();
    await expect(page.getByTestId('scan-preview')).toContainText('Agung');
    await expect(page.getByTestId('scan-preview')).toContainText('tanpa telur');
    await page.getByRole('button', { name: /Konfirmasi/ }).click();
    await expect(page.getByTestId('scan-success')).toBeVisible();
});

test('kasir: QR sudah discan → pesan jelas', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/orders/lookup`, (route) =>
        route.fulfill({ status: 409, json: { message: 'x', code: 'QR_ALREADY_SCANNED' } }),
    );
    await page.goto('/kasir/scan?code=PSD-1');
    await expect(page.getByRole('alert')).toContainText('sudah pernah discan');
});

test('dapur: tekan Selesai → card hilang', async ({ page }) => {
    await seed(page, 'dapur');
    let done = false;
    await page.route(`${API}/internal/kitchen/queue`, (route) =>
        route.fulfill(ok(done ? [] : [{ code: 'PSD-261201-0001', order_type: 'dine_in', scanned_at: new Date().toISOString(), items: [item] }])),
    );
    await page.route(`${API}/internal/orders/PSD-261201-0001/complete`, (route) => {
        done = true;
        return route.fulfill(ok(staffOrder('done')));
    });
    await page.goto('/dapur');
    await expect(page.getByTestId('kitchen-card')).toContainText('tanpa telur');
    await expect(page.getByTestId('kitchen-card')).toContainText('Level 2');
    await page.getByRole('button', { name: 'Selesai' }).click();
    await expect(page.getByTestId('kitchen-card')).toHaveCount(0);
});

test('kasir: Tandai Diambil dari bagian Selesai', async ({ page }) => {
    await seed(page, 'kasir');
    let picked = false;
    await page.route(`${API}/internal/cashier/board`, (route) =>
        route.fulfill(ok({ cooking: [], done: picked ? [] : [{ ...staffOrder('done'), done_at: new Date().toISOString() }] })),
    );
    await page.route(`${API}/internal/orders/PSD-261201-0001/pickup`, (route) => {
        picked = true;
        return route.fulfill(ok(staffOrder('picked_up')));
    });
    await page.goto('/kasir');
    await page.getByRole('button', { name: 'Tandai Diambil' }).click();
    await expect(page.getByTestId('board-card')).toHaveCount(0);
});

test('kasir: pesanan selesai dimasak pindah ke bagian siap', async ({ page }) => {
    await seed(page, 'kasir');
    let done = false;
    const order = staffOrder('cooking');
    await page.route(`${API}/internal/cashier/board`, (route) =>
        route.fulfill(ok(done ? { cooking: [], done: [{ ...order, status: 'done', done_at: new Date().toISOString() }] } : { cooking: [order], done: [] })),
    );
    await page.goto('/kasir');
    await expect(page.getByRole('region', { name: 'Sedang dimasak' }).getByTestId('board-card')).toContainText('Agung');
    done = true;
    await page.getByRole('button', { name: 'Perbarui' }).click();
    await expect(page.getByRole('region', { name: 'Selesai' }).getByTestId('board-card')).toContainText('Agung');
    await expect(page.getByTestId('board-card')).toHaveCount(1);
});

test('admin: stok minimal terjual + ditahan', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/settings/dine-in-full`, (route) => route.fulfill(ok({ enabled: false })));
    await page.route(`${API}/internal/stocks`, (route) => route.fulfill(ok([{ menu_id: 1, name: 'Nasi Goreng', stock: 20, sold: 5, held: 3, remaining: 12 }])));
    await page.goto('/admin/stok');
    const input = page.getByLabel('Stok Nasi Goreng');
    await expect(page.getByRole('row').filter({ hasText: 'Nasi Goreng' }).getByRole('cell')).toHaveText(['Nasi Goreng', '', '5', '3', '12']);
    await input.fill('7');
    await expect(page.getByText('Minimal 8 (terjual 5 + ditahan 3).')).toBeVisible();
    await expect(page.getByRole('button', { name: /Simpan/ })).toBeDisabled();
    await input.fill('30');
    await expect(page.getByRole('row').filter({ hasText: 'Nasi Goreng' }).getByRole('cell').last()).toHaveText('22');
    await expect(page.getByRole('button', { name: /Simpan/ })).toBeEnabled();
});

test('admin: laporan kosong menampilkan pesan', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/reports/revenue**`, (route) => route.fulfill(ok({ summary: { total_revenue: 0, total_refund: 0, total_orders: 0 }, series: [] })));
    await page.goto('/admin');
    await expect(page.getByText('Belum ada data pada periode ini.')).toBeVisible();
});

test('admin: laporan mengisi hari kosong dan membandingkan periode sebelumnya', async ({ page }) => {
    await seed(page, 'admin');
    const requested: string[] = [];
    await page.route(`${API}/internal/reports/revenue**`, (route) => {
        const { from, to, period } = Object.fromEntries(new URL(route.request().url()).searchParams);
        expect(period).toBe('daily');
        requested.push(`${from}..${to}`);
        const isCurrent = to === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
        const revenue = isCurrent ? 150_000 : 100_000;
        // BE hanya mengirim hari yang ada penjualannya.
        return route.fulfill(ok({ summary: { total_revenue: revenue, total_refund: 0, total_orders: 2 }, series: [{ label: to, revenue, refund: 0, orders: 2 }] }));
    });
    await page.goto('/admin');
    await page.getByRole('button', { name: '7 hari' }).click();
    await expect(page.getByTestId('total-revenue')).toHaveText(/^Rp\s150\.000$/);
    await expect(page.getByTestId('revenue-row')).toHaveCount(7);
    await expect(page.getByTestId('revenue-row').first()).toContainText('150.000');
    await expect(page.getByTestId('revenue-row').nth(1)).toContainText(/Rp\s0/);
    await expect(page.getByRole('region', { name: 'Pendapatan' })).toContainText('Naik 50%');
    expect(new Set(requested).size).toBe(4);
});
