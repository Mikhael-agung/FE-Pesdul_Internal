import { expect, test, type Page } from '@playwright/test';

const API = '**/api/v1';
const ok = (data: unknown, status = 200) => ({ status, json: { data } });

const item = { menu_id: 1, name: 'Nasi Goreng', qty: 2, unit_price: 25000, spice_level: 2, note: 'tanpa telur' };
const staffOrder = (status: string) => ({
    code: 'PSD-261201-0001', customer_name: 'Agung', order_type: 'takeaway', status,
    scanned_at: status === 'paid' ? null : new Date().toISOString(), done_at: null, total: 50000, items: [item],
});

async function seed(page: Page, role: 'kasir' | 'dapur' | 'admin') {
    await page.addInitScript((r) => {
        localStorage.setItem('pesduls_staff_token', 't');
        localStorage.setItem('pesduls_staff_role', r);
    }, role);
}

test('PIN salah lalu benar → dashboard sesuai role', async ({ page }) => {
    let n = 0;
    await page.route(`${API}/internal/auth/pin`, (r) => {
        n++;
        return n === 1
            ? r.fulfill({ status: 401, json: { message: 'PIN salah', code: 'PIN_INVALID' } })
            : r.fulfill(ok({ role: 'kasir', token: 't' }));
    });
    await page.route(`${API}/internal/cashier/board`, (r) => r.fulfill(ok({ cooking: [], done: [] })));
    await page.goto('/pin');
    for (const d of '1234') await page.getByRole('button', { name: d, exact: true }).click();
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page.getByText('PIN salah.')).toBeVisible();
    for (const d of '123456') await page.getByRole('button', { name: d, exact: true }).click();
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page).toHaveURL(/\/kasir$/);
    await expect(page.getByText('Sedang dimasak')).toBeVisible();
});

test('rate limit PIN → keypad terkunci', async ({ page }) => {
    await page.route(`${API}/internal/auth/pin`, (r) =>
        r.fulfill({ status: 429, headers: { 'Retry-After': '30' }, json: { message: 'x', code: 'TOO_MANY_ATTEMPTS' } }),
    );
    await page.goto('/pin');
    for (const d of '1234') await page.getByRole('button', { name: d, exact: true }).click();
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page.getByText(/Coba lagi dalam \d+ detik/)).toBeVisible();
    await expect(page.getByRole('button', { name: '1', exact: true })).toBeDisabled();
});

test('belum login → /pin; role salah → dialihkan', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/pin$/);
    await seed(page, 'dapur');
    await page.route(`${API}/internal/kitchen/queue`, (r) => r.fulfill(ok([])));
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dapur$/);
    await expect(page.getByText('Tidak ada pesanan.')).toBeVisible();
});

test('kasir: kode manual → pratinjau → konfirmasi masuk dapur', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/board`, (r) => r.fulfill(ok({ cooking: [], done: [] })));
    await page.route(`${API}/internal/orders/lookup**`, (r) => r.fulfill(ok(staffOrder('paid'))));
    await page.route(`${API}/internal/orders/scan`, (r) => {
        expect(r.request().postDataJSON()).toEqual({ code: 'PSD-261201-0001' });
        return r.fulfill(ok(staffOrder('cooking')));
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
    await page.route(`${API}/internal/orders/lookup**`, (r) =>
        r.fulfill({ status: 409, json: { message: 'x', code: 'QR_ALREADY_SCANNED' } }),
    );
    await page.goto('/kasir/scan?code=PSD-1');
    await expect(page.getByRole('alert')).toContainText('sudah pernah discan');
});

test('dapur: tekan Selesai → card hilang', async ({ page }) => {
    await seed(page, 'dapur');
    let done = false;
    await page.route(`${API}/internal/kitchen/queue`, (r) =>
        r.fulfill(ok(done ? [] : [{ code: 'PSD-261201-0001', order_type: 'dine_in', scanned_at: new Date().toISOString(), items: [item] }])),
    );
    await page.route(`${API}/internal/orders/PSD-261201-0001/complete`, (r) => {
        done = true;
        return r.fulfill(ok(staffOrder('done')));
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
    await page.route(`${API}/internal/cashier/board`, (r) =>
        r.fulfill(ok({ cooking: [], done: picked ? [] : [{ ...staffOrder('done'), done_at: new Date().toISOString() }] })),
    );
    await page.route(`${API}/internal/orders/PSD-261201-0001/pickup`, (r) => {
        picked = true;
        return r.fulfill(ok(staffOrder('picked_up')));
    });
    await page.goto('/kasir');
    await page.getByRole('button', { name: 'Tandai Diambil' }).click();
    await expect(page.getByTestId('board-card')).toHaveCount(0);
});

test('admin: stok tidak boleh kurang dari terjual', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/settings/dine-in-full`, (r) => r.fulfill(ok({ enabled: false })));
    await page.route(`${API}/internal/stocks`, (r) => r.fulfill(ok([{ menu_id: 1, name: 'Nasi Goreng', stock: 20, sold: 8, remaining: 12 }])));
    await page.goto('/admin/stok');
    const input = page.getByLabel('Stok Nasi Goreng');
    await input.fill('5');
    await expect(page.getByText(/kurang dari terjual/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Simpan/ })).toBeDisabled();
    await input.fill('30');
    await expect(page.getByRole('button', { name: /Simpan/ })).toBeEnabled();
});

test('admin: laporan kosong menampilkan pesan', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/reports/revenue**`, (r) => r.fulfill(ok({ summary: { total_revenue: 0, total_orders: 0 }, series: [] })));
    await page.goto('/admin');
    await expect(page.getByText('Belum ada data pada periode ini.')).toBeVisible();
});
