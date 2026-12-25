import { expect, test } from '@playwright/test';
import { API, branches, fail, ok, seed } from './helpers';

const CODE = 'PES-1';
const item = { menu_id: 1, name: 'Nasi Goreng', qty: 1, unit_price: 20000, spice_level: null, note: null, addons: [], subtotal: 20000, stock_remaining: 5, available: true };
const order = (tableNumber: string | null, extra: object = {}) => ({
    code: CODE, customer_name: 'Agung', order_type: 'dine_in', table_number: tableNumber, status: 'pending_payment', scanned_at: null, done_at: null,
    payment_method: 'cashier', requires_payment: true, amount_due: 20000, total: 20000, items: [item], ...extra,
});
const tables = [{ id: 't1', number: 'A1', is_offered: false }, { id: 't2', number: 'A2', is_offered: false }, { id: 't3', number: 'A3', is_offered: true }];

test('Kasir: isi dan betulkan nomor meja saat scan', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(order(null))));
    await page.route(`${API}/internal/waitlist/tables`, (route) => route.fulfill(ok(tables)));
    let isRejected = true;
    await page.route(`${API}/internal/orders/${CODE}/table`, (route) => {
        if (isRejected) return route.fulfill(fail(409, 'ORDER_NOT_EDITABLE'));
        return route.fulfill(ok(order(tables.find((table) => table.id === route.request().postDataJSON().dining_table_id)!.number)));
    });
    await page.goto(`/kasir/scan?code=${CODE}`);
    const preview = page.getByTestId('scan-preview');
    await expect(preview).toContainText('Nomor meja belum diisi');
    await preview.getByRole('button', { name: 'Isi nomor meja' }).click();
    await preview.getByRole('button', { name: 'Meja A1' }).click();
    await expect(preview.getByRole('alert')).toContainText('Meja pesanan ini sudah tidak bisa diganti');
    isRejected = false;
    await preview.getByRole('button', { name: 'Meja A1' }).click();
    await expect(preview.getByRole('button', { name: 'Ganti meja' })).toBeVisible();
    await expect(preview.getByText('Nomor meja belum diisi')).toHaveCount(0);

    // Meja yang sekarang tidak ditawarkan lagi.
    await preview.getByRole('button', { name: 'Ganti meja' }).click();
    await expect(preview.getByRole('button', { name: 'Meja A1' })).toBeDisabled();
    await expect(preview.getByRole('button', { name: 'Meja A3, ditawarkan' })).toBeDisabled();
    await preview.getByRole('button', { name: 'Meja A2' }).click();
    await expect(preview.getByText('Meja A2')).toBeVisible();
    await preview.getByRole('radio', { name: 'Tunai' }).check();
    await expect(page.getByRole('button', { name: /Uang diterima/ })).toBeEnabled();
});

test('Kasir: meja yang masih disimpan tidak mengganggu Batal dan Uang diterima', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(order(null))));
    await page.route(`${API}/internal/waitlist/tables`, (route) => route.fulfill(ok(tables)));
    let finishSaving = () => {};
    await page.route(`${API}/internal/orders/${CODE}/table`, async (route) => {
        await new Promise<void>((resolve) => (finishSaving = resolve));
        return route.fulfill(ok(order('A1')));
    });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`/kasir/scan?code=${CODE}`);
    const preview = page.getByTestId('scan-preview');
    const accept = page.getByRole('button', { name: /Uang diterima/ });
    const pickTable = async () => {
        await preview.getByRole('button', { name: 'Isi nomor meja' }).click();
        await preview.getByRole('button', { name: 'Meja A1' }).click();
    };

    // Uang baru bisa diterima setelah mejanya tersimpan.
    await preview.getByRole('radio', { name: 'Tunai' }).check();
    await pickTable();
    await expect(accept).toBeDisabled();
    finishSaving();
    await expect(preview.getByText('Meja A1')).toBeVisible();
    await expect(accept).toBeEnabled();

    // Batal di tengah penyimpanan: tetap di halaman scan, pratinjau lama tidak muncul lagi.
    await page.reload();
    await pickTable();
    await preview.getByRole('button', { name: 'Batal' }).click();
    const saved = page.waitForResponse(`${API}/internal/orders/${CODE}/table`);
    finishSaving();
    await saved;
    await page.waitForTimeout(300);
    await expect(page.getByLabel('Kode manual (cadangan)')).toBeVisible();
    await expect(preview).toHaveCount(0);

    // Pesanan berikutnya tetap bisa dibuka.
    await page.getByLabel('Kode manual (cadangan)').fill(CODE);
    await page.getByRole('button', { name: 'Cari' }).click();
    await preview.getByRole('radio', { name: 'Tunai' }).check();
    await expect(accept).toBeEnabled();
    expect(errors).toEqual([]);
});

for (const [role, path, canChange] of [['kasir', '/kasir', true], ['admin', '/admin/kasir', false]] as const)
    test(`${role}: detail pesanan di papan ${canChange ? 'bisa' : 'tidak bisa'} ganti meja`, async ({ page }) => {
        await seed(page, role);
        const cooking = order('A1', { status: 'cooking', requires_payment: false, scanned_at: new Date().toISOString() });
        let current = cooking;
        await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [current], done: [] })));
        await page.route(`${API}/internal/orders/${CODE}`, (route) => route.fulfill(ok(current)));
        await page.route(`${API}/internal/waitlist/tables`, (route) => route.fulfill(ok(tables)));
        await page.route(`${API}/internal/orders/${CODE}/table`, (route) => {
            current = { ...cooking, table_number: 'A2' };
            return route.fulfill(ok(current));
        });
        await page.goto(path);
        await page.getByText('Agung').click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toContainText('Meja A1');
        if (!canChange) return expect(dialog.getByRole('button', { name: 'Ganti meja' })).toHaveCount(0);
        await dialog.getByRole('button', { name: 'Ganti meja' }).click();
        await dialog.getByRole('button', { name: 'Meja A2' }).click();
        await expect(dialog.getByRole('button', { name: 'Ganti meja' })).toBeVisible();
        await expect(dialog).toContainText('Meja A2');
        await dialog.getByRole('button', { name: 'Tutup' }).click();
        await expect(page.getByRole('button', { name: /Agung.*Meja A2/ })).toBeVisible();
    });

test('Super Admin memilih cara mengisi nomor meja, admin cabang tidak', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.addInitScript(() => localStorage.setItem('pesduls_branch', '01'));
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await page.route(`${API}/internal/tables`, (route) => route.fulfill(ok([])));
    let mode = 'manual';
    let isRejected = false;
    await page.route(`${API}/internal/settings/table-input`, (route) => {
        if (isRejected) return route.fulfill(fail(500, 'X'));
        if (route.request().method() === 'PUT') mode = route.request().postDataJSON().mode;
        return route.fulfill(ok({ mode }));
    });
    await page.goto('/admin/meja');
    const group = page.getByRole('radiogroup', { name: 'Nomor meja di pesanan' });
    await expect(group.getByRole('radio', { name: /Diketik pelanggan/ })).toBeChecked();
    await group.getByRole('radio', { name: /Otomatis dari QR/ }).check();
    await expect(group.getByRole('radio', { name: /Otomatis dari QR/ })).toBeChecked();
    await expect.poll(() => mode).toBe('auto');

    // Gagal disimpan: pilihannya kembali, supaya tidak terlihat sudah berubah.
    isRejected = true;
    await group.getByRole('radio', { name: /Diketik pelanggan/ }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(group.getByRole('radio', { name: /Otomatis dari QR/ })).toBeChecked();
});

test('Admin cabang tidak melihat pengaturan nomor meja', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/tables`, (route) => route.fulfill(ok([])));
    await page.goto('/admin/meja');
    await expect(page.getByText('Belum ada meja di cabang ini')).toBeVisible();
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
});
