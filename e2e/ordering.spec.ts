import { expect, test } from '@playwright/test';
import { API, ok, ordering, seed } from './helpers';

const board = ok({ cooking: [], done: [] });

test('Kasir menutup pesanan dengan konfirmasi lalu membukanya lagi', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(board));
    let status = ordering();
    const sent: unknown[] = [];
    await page.route(`${API}/internal/settings/ordering`, (route) => {
        if (route.request().method() === 'PUT') {
            const body = route.request().postDataJSON();
            sent.push(body);
            status = body.closed ? ordering({ open: false, reason: 'manual', reopens: 'besok jam 08.00', open_time: '08:00', close_time: '21:00' }) : ordering();
        }
        return route.fulfill(ok(status));
    });
    await page.goto('/kasir');
    const control = page.getByRole('region', { name: 'Penerimaan pesanan' });
    await expect(control.locator('[aria-live]')).toHaveText('Menerima pesanan');

    await control.getByRole('button', { name: 'Tutup pesanan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Tutup pesanan?' });
    await dialog.getByRole('button', { name: 'Batal' }).click();
    await expect(dialog).toBeHidden();
    expect(sent).toEqual([]);

    await control.getByRole('button', { name: 'Tutup pesanan' }).click();
    await dialog.getByRole('button', { name: 'Ya, tutup' }).click();
    await expect(control.locator('[aria-live]')).toHaveText('Pesanan ditutup');
    await expect(control).toContainText('Buka lagi otomatis besok jam 08.00');

    await control.getByRole('button', { name: 'Buka pesanan' }).click();
    await expect(control.locator('[aria-live]')).toHaveText('Menerima pesanan');
    expect(sent).toEqual([{ closed: true }, { closed: false }]);
});

test('Di luar jam buka tidak ada tombol, hanya keterangan', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(board));
    await page.route(`${API}/internal/settings/ordering`, (route) =>
        route.fulfill(ok(ordering({ open: false, reason: 'hours', reopens: 'jam 08.00', open_time: '08:00', close_time: '21:00' }))));
    await page.goto('/kasir');
    const control = page.getByRole('region', { name: 'Penerimaan pesanan' });
    await expect(control).toContainText('Di luar jam buka 08.00 sampai 21.00. Buka lagi jam 08.00.');
    await expect(control.getByRole('button')).toHaveCount(0);
});

test('Admin mengatur dan menghapus jam buka di halaman stok', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/stocks`, (route) => route.fulfill(ok([])));
    const sent: unknown[] = [];
    await page.route(`${API}/internal/settings/opening-hours`, (route) => {
        const body = route.request().postDataJSON();
        sent.push(body);
        return route.fulfill(ok(ordering(body)));
    });
    await page.goto('/admin/stok');
    const control = page.getByRole('region', { name: 'Penerimaan pesanan' });
    await expect(control.getByRole('button', { name: 'Pasang jadwal' })).toBeDisabled();
    await control.getByLabel('Jam buka').fill('08:00');
    await expect(control.getByRole('button', { name: 'Pasang jadwal' })).toBeDisabled();
    await control.getByLabel('Jam tutup').fill('21:00');
    await control.getByRole('button', { name: 'Pasang jadwal' }).click();
    await expect(control).toContainText('Tutup otomatis jam 21.00.');

    await control.getByRole('button', { name: 'Hapus jadwal' }).click();
    await expect(control).toContainText('Tanpa jadwal');
    expect(sent).toEqual([{ open_time: '08:00', close_time: '21:00' }, { open_time: null, close_time: null }]);
});
