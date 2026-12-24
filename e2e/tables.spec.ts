import { expect, test } from '@playwright/test';
import { API, fail, ok, seed } from './helpers';

const table = (id: string, number: string, extra: object = {}) => ({ id, number, order_type: 'dine_in', is_active: true, qr_token: `token-${id}`, ...extra });

test('Admin: tambah meja, cetak QR, dan ganti QR', async ({ page }) => {
    await seed(page, 'admin');
    await page.addInitScript(() => {
        window.print = () => void ((window as never as { printed: number }).printed = ((window as never as { printed?: number }).printed ?? 0) + 1);
    });
    const list = [table('1', 'A1'), table('2', 'A2', { is_active: false }), table('3', 'T1', { order_type: 'takeaway' })];
    await page.route(`${API}/internal/tables`, (route) => {
        if (route.request().method() === 'GET') return route.fulfill(ok(list));
        const body = route.request().postDataJSON();
        if (body.number === 'A1') return route.fulfill(fail(422, 'VALIDATION_ERROR', { errors: { number: ['Nomor meja sudah dipakai di cabang ini.'] } }));
        expect(body).toEqual({ number: 'A3', order_type: 'dine_in' });
        list.push(table('4', 'A3'));
        return route.fulfill(ok(list[3], 201));
    });
    await page.route(`${API}/internal/tables/1/reset-qr`, (route) => {
        list[0] = table('1', 'A1', { qr_token: 'token-baru' });
        return route.fulfill(ok(list[0]));
    });

    await page.goto('/admin');
    await page.getByRole('link', { name: 'Meja & QR' }).click();
    await expect(page.getByRole('region', { name: 'Meja makan' }).getByTestId('table-card')).toHaveCount(2);
    await expect(page.getByRole('region', { name: 'Titik takeaway' }).getByTestId('table-card')).toHaveCount(1);

    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Tambah Meja' }).click();
    await dialog.getByLabel('Nomor').fill('a1');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog.getByLabel('Nomor')).toHaveAccessibleDescription('Nomor meja sudah dipakai di cabang ini.');
    await dialog.getByLabel('Nomor').fill('a3');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('button', { name: 'QR Meja A3' })).toBeVisible();

    // Meja nonaktif tidak ikut dicetak.
    await page.getByRole('button', { name: 'Cetak semua QR' }).click();
    const sheet = page.getByTestId('print-sheet');
    await expect(sheet.locator('[data-qr]')).toHaveCount(3);
    await expect(sheet.locator('[data-qr]').first()).toHaveAttribute('data-qr', 'https://pesan.test/pesdul?t=token-1');
    await expect.poll(() => page.evaluate(() => (window as never as { printed: number }).printed)).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(sheet).toHaveCount(0);

    page.on('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'QR Meja A1' }).click();
    await dialog.getByRole('button', { name: 'Ganti QR' }).click();
    await expect(dialog.locator('[data-qr]')).toHaveAttribute('data-qr', 'https://pesan.test/pesdul?t=token-baru');
    await expect(dialog.getByRole('alert')).toContainText('yang lama sudah tidak berlaku');
});

test('nomor meja tampil di papan kasir dan dapur', async ({ page }) => {
    const order = { code: 'PSD-1', order_type: 'dine_in', table_number: 'A1', scanned_at: new Date().toISOString() };
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/board`, (route) =>
        route.fulfill(ok({ cooking: [{ ...order, customer_name: 'Agung', status: 'cooking', done_at: null }], done: [{ ...order, code: 'PSD-2', table_number: null, customer_name: 'Siti', status: 'done', done_at: order.scanned_at }] })),
    );
    await page.goto('/kasir');
    await expect(page.getByTestId('board-card').filter({ hasText: 'Agung' })).toContainText('Meja A1');
    await expect(page.getByTestId('board-card').filter({ hasText: 'Siti' })).not.toContainText('Meja');
});

test('nomor meja tampil di tiket dapur', async ({ page }) => {
    await seed(page, 'dapur');
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(ok([{ code: 'PSD-1', order_type: 'dine_in', table_number: 'A1', scanned_at: new Date().toISOString(), items: [] }])));
    await page.goto('/dapur');
    await expect(page.getByTestId('kitchen-card')).toContainText('Meja A1');
});
