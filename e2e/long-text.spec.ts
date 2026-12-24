import { expect, test, type Locator } from '@playwright/test';
import { API, ok, seed } from './helpers';

// Sepanjang yang diterima BE, tanpa spasi. Catatan diketik pelanggan, jadi tidak boleh merusak layar staf.
const name = 'N'.repeat(100);
const note = 'C'.repeat(200);
const item = { menu_id: 1, name, qty: 2, unit_price: 25000, spice_level: null, note, addons: [], subtotal: 50000 };
const order = { code: 'PSD-261201-0001', customer_name: 'A'.repeat(100), order_type: 'takeaway', status: 'paid', scanned_at: null, done_at: null, total: 50000, items: [item] };

async function expectInsideScreen(text: Locator) {
    await expect(text).toBeVisible();
    await expect
        .poll(() => text.evaluate((element) => element.scrollWidth - element.clientWidth <= 1 && element.getBoundingClientRect().right <= document.documentElement.clientWidth + 1))
        .toBe(true);
}

test('dapur: catatan panjang tanpa spasi tetap di dalam kartu', async ({ page }) => {
    await seed(page, 'dapur');
    await page.route(`${API}/internal/kitchen/queue`, (route) =>
        route.fulfill(ok([{ code: order.code, order_type: 'takeaway', scanned_at: new Date().toISOString(), items: [item] }])),
    );
    await page.goto('/dapur');
    await expectInsideScreen(page.locator('p', { hasText: note }));
    await expectInsideScreen(page.locator('p', { hasText: name }));
});

test('kasir: catatan panjang tanpa spasi tidak melebarkan pratinjau scan', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(order)));
    await page.goto('/kasir/scan?code=PSD-261201-0001');
    const preview = page.getByTestId('scan-preview');
    await expectInsideScreen(preview.locator('p', { hasText: note }));
    await expectInsideScreen(preview.locator('p', { hasText: name }));
});

test('kasir: detail pesanan di papan membungkus catatan panjang', async ({ page }) => {
    await seed(page, 'kasir');
    const cooking = { ...order, status: 'cooking', scanned_at: new Date().toISOString() };
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [cooking], done: [] })));
    await page.route(`${API}/internal/orders/${order.code}`, (route) => route.fulfill(ok(cooking)));
    await page.goto('/kasir');
    await page.getByTestId('board-card').click();
    const dialog = page.getByRole('dialog');
    await expectInsideScreen(dialog.locator('p', { hasText: note }));
    await expectInsideScreen(dialog.locator('p', { hasText: name }));
});

test('kasir: ganti makanan membungkus catatan panjang', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/menus`, (route) => route.fulfill(ok([])));
    await page.route(`${API}/internal/orders/lookup`, (route) =>
        route.fulfill(ok({ ...order, status: 'pending_payment', payment_method: 'cashier', requires_payment: true, amount_due: 50000 })),
    );
    await page.goto('/kasir/scan?code=PSD-261201-0001');
    await page.getByRole('button', { name: 'Ganti makanan' }).click();
    const line = page.getByRole('dialog').getByTestId('edit-line');
    await expectInsideScreen(line.locator('p', { hasText: note }));
    await expectInsideScreen(line.locator('p', { hasText: name }));
});
