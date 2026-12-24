import { expect, test, type Page } from '@playwright/test';
import { API, branches, fail, ok, seed } from './helpers';

const group = (available: boolean | null = true) => ({
    id: 1, name: 'Topping', min_select: 0, max_select: 2, menu_ids: [1],
    addons: [{ id: 11, name: 'Telur', price: 4000, is_available: available }, { id: 12, name: 'Keju', price: 5000, is_available: available }],
});
const menus = [{ id: 1, name: 'Nasi Goreng', is_active: true }, { id: 2, name: 'Mie Ayam', is_active: true }];

async function mockOwner(page: Page) {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await page.route(`${API}/internal/menus**`, (route) => route.fulfill(ok(menus)));
    await page.route(`${API}/internal/addon-groups`, (route) => route.fulfill(ok([group(route.request().headers()['x-branch'] ? true : null)])));
    await page.goto('/admin/addon');
    await expect(page.getByText('Topping')).toBeVisible();
}

test('Admin: mematikan add-on di cabangnya, tidak mengelola grup', async ({ page }) => {
    await seed(page, 'admin');
    let available = true;
    await page.route(`${API}/internal/addon-groups`, (route) => route.fulfill(ok([group(available)])));
    await page.route(`${API}/internal/addons/11/availability`, (route) => {
        expect(route.request().method()).toBe('PUT');
        available = route.request().postDataJSON().is_available;
        return route.fulfill(ok({ id: 11, name: 'Telur', price: 4000, is_available: available }));
    });
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Add-on' }).click();
    const toggle = page.getByRole('switch', { name: 'Dijual Telur' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    for (const name of ['Tambah Grup', 'Ubah Topping', 'Hapus Topping']) await expect(page.getByRole('button', { name })).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(available).toBe(false);
});

test('Super Admin: sakelar add-on baru muncul setelah memilih cabang', async ({ page }) => {
    await mockOwner(page);
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expect(page.getByText('Pilih cabang untuk mengatur')).toBeVisible();
    await page.getByLabel('Cabang').selectOption('02');
    await expect(page.getByRole('switch', { name: 'Dijual Keju' })).toBeVisible();
});

test('Super Admin: membuat grup', async ({ page }) => {
    await mockOwner(page);
    let sent: unknown;
    await page.route(`${API}/internal/addon-groups`, (route) => {
        if (route.request().method() !== 'POST') return route.fulfill(ok([group(null)]));
        sent = route.request().postDataJSON();
        return route.fulfill(ok({ ...group(null), id: 2 }, 201));
    });
    await page.getByRole('button', { name: 'Tambah Grup' }).click();
    await page.getByLabel('Nama grup').fill('Ukuran');
    await page.getByLabel('Minimal dipilih').fill('1');
    await page.getByLabel('Maksimal dipilih').fill('1');
    await page.getByLabel('Nama pilihan 1').fill('Regular');
    await page.getByLabel('Harga pilihan 1').fill('0');
    await page.getByRole('button', { name: 'Tambah pilihan' }).click();
    await page.getByLabel('Nama pilihan 2').fill('Large');
    await page.getByLabel('Harga pilihan 2').fill('5000');
    await page.getByRole('checkbox', { name: 'Mie Ayam' }).check();
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(sent).toEqual({
        name: 'Ukuran', min_select: 1, max_select: 1, menu_ids: [2],
        addons: [{ name: 'Regular', price: 0 }, { name: 'Large', price: 5000 }],
    });
});

test('Super Admin: pilihan yang akan terhapus harus disetujui dulu', async ({ page }) => {
    await mockOwner(page);
    const sent: unknown[] = [];
    await page.route(`${API}/internal/addon-groups/1`, (route) => {
        expect(route.request().method()).toBe('PUT');
        sent.push(route.request().postDataJSON());
        return route.fulfill(ok(group(null)));
    });
    await page.getByRole('button', { name: 'Ubah Topping' }).click();
    await page.getByLabel('Nama pilihan 1').fill('Telur Ceplok');
    await page.getByRole('button', { name: 'Hapus pilihan Keju' }).click();

    let question = '';
    page.once('dialog', (dialog) => { question = dialog.message(); return dialog.dismiss(); });
    await page.getByRole('button', { name: 'Simpan' }).click();
    expect(question).toContain('Keju');
    expect(sent).toEqual([]);

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(sent).toEqual([{ name: 'Topping', min_select: 0, max_select: 2, menu_ids: [1], addons: [{ id: 11, name: 'Telur Ceplok', price: 4000 }] }]);
});

test('Super Admin: alasan BE tampil, dan grup bisa dihapus', async ({ page }) => {
    await mockOwner(page);
    let deleted = false;
    await page.route(`${API}/internal/addon-groups/1`, (route) => {
        if (route.request().method() === 'DELETE') {
            deleted = true;
            return route.fulfill({ status: 204 });
        }
        return route.fulfill(fail(422, 'VALIDATION_ERROR', { errors: { min_select: ['Minimal pilihan melebihi jumlah pilihan yang ada.'] } }));
    });
    await page.getByRole('button', { name: 'Ubah Topping' }).click();
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Minimal pilihan melebihi jumlah pilihan yang ada.');
    await page.getByRole('button', { name: 'Batal' }).click();

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Hapus Topping' }).click();
    await expect.poll(() => deleted).toBe(true);
});
