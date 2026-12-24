import { expect, test, type Page } from '@playwright/test';
import { API, fail, ok, seed } from './helpers';

const entry = (number: number, name: string, extra: object = {}) => ({
    id: `e${number}`, number, party_size: 4, status: 'waiting', table_number: null, call_expires_at: null, customer_name: name, created_at: new Date().toISOString(), ...extra,
});
const called = { status: 'called', table_number: 'A1', call_expires_at: new Date(Date.now() + 240_000).toISOString() };
const card = (page: Page, section: string, name: string) => page.getByRole('region', { name: section }).getByTestId('waitlist-entry').filter({ hasText: name });

test('Admin: panggil ke meja kosong, konfirmasi, lalu lewati', async ({ page }) => {
    await seed(page, 'admin');
    let list = [entry(1, 'Agung', called), entry(2, 'Siti'), entry(3, 'Dimas')];
    await page.route(`${API}/internal/waitlist`, (route) => route.fulfill(ok(list)));
    await page.route(`${API}/internal/waitlist/tables`, (route) => route.fulfill(ok([{ id: 't1', number: 'A1', is_offered: true }, { id: 't2', number: 'A2', is_offered: false }])));
    let isRejected = true;
    await page.route(`${API}/internal/waitlist/e2/call`, (route) => {
        expect(route.request().postDataJSON()).toEqual({ dining_table_id: 't2' });
        if (isRejected) return route.fulfill(fail(409, 'TABLE_ALREADY_OFFERED', { message: 'Meja A2 sedang ditawarkan ke nomor lain.' }));
        list = list.map((item) => (item.id === 'e2' ? entry(2, 'Siti', { ...called, table_number: 'A2' }) : item));
        return route.fulfill(ok(list[1]));
    });
    await page.route(`${API}/internal/waitlist/e1/confirm`, (route) => {
        list = list.filter((item) => item.id !== 'e1');
        return route.fulfill(ok(entry(1, 'Agung', { status: 'seated' })));
    });
    await page.route(`${API}/internal/waitlist/e3`, (route) => {
        expect(route.request().method()).toBe('DELETE');
        list = list.filter((item) => item.id !== 'e3');
        return route.fulfill({ status: 204 });
    });

    await page.goto('/admin/antrean');
    await expect(card(page, 'Sedang dipanggil', 'Agung')).toContainText('Meja A1');
    await page.getByRole('button', { name: 'Panggil nomor 2' }).click();
    const dialog = page.getByRole('dialog');
    // Yang sedang ditawarkan tidak bisa dipilih.
    await expect(dialog.getByRole('button', { name: /^Meja/ })).toHaveCount(2);
    await expect(dialog.getByRole('button', { name: /^Meja A1/ })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Meja A2' }).click();
    await expect(dialog.getByRole('alert')).toContainText('sedang ditawarkan ke nomor lain');
    isRejected = false;
    await dialog.getByRole('button', { name: 'Meja A2' }).click();
    await expect(card(page, 'Sedang dipanggil', 'Siti')).toContainText('Meja A2');

    await page.getByRole('button', { name: 'Konfirmasi nomor 1' }).click();
    await expect(page.getByTestId('waitlist-entry').filter({ hasText: 'Agung' })).toHaveCount(0);
    page.on('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Lewati nomor 3' }).click();
    await expect(page.getByTestId('waitlist-entry')).toHaveCount(1);
});

test('Kasir: bisa memanggil nomor tanpa meminta daftar meja milik admin', async ({ page }) => {
    await seed(page, 'kasir');
    let adminTableRequests = 0;
    let list = [entry(1, 'Agung', called), entry(2, 'Siti')];
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));
    await page.route(`${API}/internal/waitlist`, (route) => route.fulfill(ok(list)));
    await page.route(`${API}/internal/tables`, (route) => {
        adminTableRequests++;
        return route.fulfill(fail(403, 'ROLE_FORBIDDEN'));
    });
    await page.route(`${API}/internal/waitlist/tables`, (route) => route.fulfill(ok([{ id: 't1', number: 'A1', is_offered: true }, { id: 't2', number: 'A2', is_offered: false }])));
    await page.route(`${API}/internal/waitlist/e2/call`, (route) => {
        expect(route.request().postDataJSON()).toEqual({ dining_table_id: 't2' });
        list = [list[0], entry(2, 'Siti', { ...called, table_number: 'A2' })];
        return route.fulfill(ok(list[1]));
    });

    await page.goto('/kasir');
    await page.getByRole('link', { name: 'Antrean' }).click();
    await expect(page.getByRole('button', { name: 'Konfirmasi nomor 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lewati nomor 2' })).toBeVisible();
    await page.getByRole('button', { name: 'Panggil nomor 2' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Meja A2' }).click();
    await expect(card(page, 'Sedang dipanggil', 'Siti')).toContainText('Meja A2');
    expect(adminTableRequests).toBe(0);
});

test('Kasir: tanpa meja aktif, diarahkan ke admin', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));
    await page.route(`${API}/internal/waitlist`, (route) => route.fulfill(ok([entry(1, 'Agung')])));
    await page.route(`${API}/internal/waitlist/tables`, (route) => route.fulfill(ok([])));

    await page.goto('/kasir');
    await page.getByRole('link', { name: 'Antrean' }).click();
    await page.getByRole('button', { name: 'Panggil nomor 1' }).click();
    await expect(page.getByRole('dialog')).toContainText('Minta admin menambahkannya');
});
