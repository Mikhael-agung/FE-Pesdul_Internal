import { expect, test, type Page } from '@playwright/test';
import { API, branches, ok, seed } from './helpers';

const stock = (stockCount: number) => [{ menu_id: 1, name: 'Nasi Goreng', stock: stockCount, sold: 0, held: 0, remaining: stockCount }];
const menu = (extra: object = {}) => ({
    id: 1, name: 'Nasi Goreng', price: 25000, image_url: '', category: { id: 1, name: 'Makanan' }, description: null, has_spice_level: false, spice_levels: [],
    stock_remaining: 5, is_available: true, is_active: true, is_available_in_branch: true, has_photo: false, ...extra,
});

async function mockStock(page: Page, list: object[]) {
    const sentBranches: (string | undefined)[] = [];
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(list)));
    await page.route(`${API}/internal/settings/dine-in-full`, (route) => route.fulfill(ok({ enabled: false })));
    await page.route(`${API}/internal/stocks`, (route) => {
        const branch = route.request().headers()['x-branch'];
        sentBranches.push(branch);
        return route.fulfill(ok(stock(branch === '02' ? 7 : 20)));
    });
    return sentBranches;
}

test('Super Admin: stok menunggu cabang dipilih, lalu mengikuti cabang', async ({ page }) => {
    await seed(page, 'super_admin');
    const sent = await mockStock(page, branches);
    await page.goto('/admin/stok');
    await expect(page.getByText('Pilih cabang dulu')).toBeVisible();
    expect(sent).toEqual([]);

    await page.getByLabel('Cabang').selectOption('01');
    await expect(page.getByLabel('Stok Nasi Goreng')).toHaveValue('20');
    await page.getByLabel('Stok Nasi Goreng').fill('99');
    await page.getByLabel('Cabang').selectOption('02');
    await expect(page.getByLabel('Stok Nasi Goreng')).toHaveValue('7');
    expect([...new Set(sent)]).toEqual(['01', '02']);

    await page.reload();
    await expect(page.getByLabel('Cabang')).toHaveValue('02');
});

test('Super Admin: satu cabang langsung dipilih', async ({ page }) => {
    await seed(page, 'super_admin');
    await mockStock(page, [branches[0]]);
    await page.goto('/admin/stok');
    await expect(page.getByLabel('Stok Nasi Goreng')).toHaveValue('20');
});

test('Admin: hanya mengatur menu dijual atau tidak', async ({ page }) => {
    await seed(page, 'admin');
    let sold = true;
    await page.route(`${API}/internal/categories`, (route) => route.fulfill(ok([{ id: 1, name: 'Makanan' }])));
    await page.route(`${API}/internal/menus**`, (route) => route.fulfill(ok([menu({ is_available_in_branch: sold })])));
    await page.route(`${API}/internal/menus/1/availability`, (route) => {
        expect(route.request().method()).toBe('PUT');
        sold = route.request().postDataJSON().is_available;
        return route.fulfill(ok(menu({ is_available_in_branch: sold })));
    });
    await page.goto('/admin/menu');

    const toggle = page.getByRole('switch', { name: 'Dijual Nasi Goreng' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    for (const name of ['Tambah Menu', 'Ubah Nasi Goreng', 'Hapus Makanan']) await expect(page.getByRole('button', { name })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Aktif Nasi Goreng' })).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(sold).toBe(false);
});

test('Super Admin: mengelola menu, tanpa cabang tidak ada sakelar dijual', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await page.route(`${API}/internal/categories`, (route) => route.fulfill(ok([{ id: 1, name: 'Makanan' }])));
    await page.route(`${API}/internal/menus**`, (route) => route.fulfill(ok([menu({ is_available_in_branch: route.request().headers()['x-branch'] ? true : null })])));
    await page.goto('/admin/menu');

    for (const name of ['Tambah Menu', 'Ubah Nasi Goreng', 'Hapus Makanan']) await expect(page.getByRole('button', { name })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Aktif Nasi Goreng' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Dijual Nasi Goreng' })).toHaveCount(0);
    await page.getByLabel('Cabang').selectOption('02');
    await expect(page.getByRole('switch', { name: 'Dijual Nasi Goreng' })).toBeVisible();
});

test('log menampilkan nama karyawan dan aktivitas baru', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/activity-logs**`, (route) => route.fulfill({
        json: {
            data: [
                { id: 2, employee: { name: 'Sari', employee_code: '012603' }, role: 'super_admin', action: 'replace_items', target: 'PES-1', detail: null, created_at: new Date().toISOString() },
                { id: 1, employee: null, role: 'kasir', action: 'aksi_baru', target: null, detail: null, created_at: new Date().toISOString() },
            ],
            meta: { current_page: 1, per_page: 20, total: 2, last_page: 1 },
        },
    }));
    await page.goto('/admin/log');
    const row = page.getByRole('row').filter({ hasText: 'PES-1' });
    await expect(row).toContainText('Sari');
    await expect(row).toContainText('Super Admin');
    await expect(row).toContainText('Ganti isi pesanan');
    await expect(page.getByRole('row').filter({ hasText: 'aksi_baru' })).toBeVisible();
});
