import { expect, test, type Page } from '@playwright/test';
import type { StaffRole } from '../src/lib/types';
import { API, branches, employee, lowStock, ok, seed, type LowItem } from './helpers';

const low = (id: number, name: string, remaining: number, stock = 20): LowItem => ({ menu_id: id, name, stock, remaining });
const alertBox = (page: Page) => page.getByRole('region', { name: 'Peringatan stok' });

/** `state.data` bisa diganti di tengah tes, lalu dimuat lagi lewat tombol Perbarui. */
async function mockLowStock(page: Page, role: StaffRole, data: object) {
    const state = { data };
    await seed(page, role);
    await page.route(`${API}/internal/stocks/low`, (route) => route.fulfill(ok(state.data)));
    await page.route(`${API}/internal/cashier/menus`, (route) => route.fulfill(ok([])));
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(ok([])));
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));
    await page.route(`${API}/internal/auth/me`, (route) => route.fulfill(ok(employee(role))));
    return state;
}

test('stok sedikit: dapur diberi tahu, dan yang sudah ditutup tidak muncul lagi', async ({ page }) => {
    const state = await mockLowStock(page, 'dapur', lowStock([low(1, 'Soto', 0), low(2, 'Es Teh', 3)]));
    await page.goto('/dapur');
    await expect(alertBox(page)).toContainText('Soto habis, Es Teh sisa 3');
    // Hanya admin yang bisa mengisi stok.
    await expect(alertBox(page).getByRole('link')).toHaveCount(0);

    await alertBox(page).getByRole('button', { name: 'Tutup' }).click();
    await expect(alertBox(page)).toHaveCount(0);
    // Turun lagi tapi belum habis: tidak perlu diingatkan dua kali.
    state.data = lowStock([low(1, 'Soto', 0), low(2, 'Es Teh', 2)]);
    await page.getByRole('button', { name: 'Perbarui' }).click();
    await page.reload();
    await expect(page.getByText('Tidak ada pesanan').or(page.getByRole('heading').first())).toBeVisible();
    await expect(alertBox(page)).toHaveCount(0);

    // Habis, atau menu lain ikut menipis: diingatkan, hanya yang baru.
    state.data = lowStock([low(1, 'Soto', 0), low(2, 'Es Teh', 0), low(3, 'Bakso', 4)]);
    await page.getByRole('button', { name: 'Perbarui' }).click();
    await expect(alertBox(page)).toContainText('Es Teh habis, Bakso sisa 4');
    await expect(alertBox(page)).not.toContainText('Soto');

    // Sudah ditambah stoknya lalu habis lagi: diingatkan lagi.
    state.data = lowStock([low(1, 'Soto', 0, 40)]);
    await page.getByRole('button', { name: 'Perbarui' }).click();
    await expect(alertBox(page)).toContainText('Soto habis');
});

test('stok sedikit: menu yang banyak diringkas', async ({ page }) => {
    await mockLowStock(page, 'kasir', lowStock(['Soto', 'Bakso', 'Es Teh', 'Rawon', 'Lumpia', 'Sate'].map((name, index) => low(index + 1, name, index))));
    await page.goto('/kasir');
    await expect(alertBox(page)).toContainText('Soto habis, Bakso sisa 1, Es Teh sisa 2, Rawon sisa 3, dan 2 menu lain');
});

test('stok belum diisi: kasir diminta menghubungi admin', async ({ page }) => {
    await mockLowStock(page, 'kasir', lowStock([], { needs_stock: true }));
    await page.goto('/kasir');
    await expect(alertBox(page)).toContainText('Stok hari ini belum diisi');
    await expect(alertBox(page)).toContainText('Minta admin');
});

test('stok sedikit: admin membuka halaman Stok, mengisi, dan peringatannya hilang', async ({ page }) => {
    const state = await mockLowStock(page, 'admin', lowStock([low(1, 'Soto', 0, 8), low(2, 'Es Teh', 3)]));
    await page.route(`${API}/internal/reports/revenue**`, (route) => route.fulfill(ok({ summary: { total_revenue: 0, total_refund: 0, total_orders: 0 }, series: [] })));
    await page.route(`${API}/internal/settings/dine-in-full`, (route) => route.fulfill(ok({ enabled: false })));
    await page.route(`${API}/internal/stocks`, (route) => {
        if (route.request().method() === 'PUT') state.data = lowStock();
        return route.fulfill(ok([{ menu_id: 1, name: 'Soto', stock: 8, sold: 8, held: 0, remaining: 0 }, { menu_id: 2, name: 'Es Teh', stock: 20, sold: 17, held: 0, remaining: 3 }]));
    });
    await page.goto('/admin');
    await expect(page.getByRole('link', { name: 'Stok 2 menu tinggal sedikit' })).toBeVisible();
    await alertBox(page).getByRole('link', { name: 'Isi stok' }).click();
    await expect(page).toHaveURL(/\/admin\/stok$/);
    await expect(alertBox(page).getByRole('link')).toHaveCount(0);
    await page.getByLabel('Stok Soto', { exact: true }).fill('50');
    await page.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect(alertBox(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Stok', exact: true })).toBeVisible();
});

test('stok sedikit: batasnya bisa diubah', async ({ page }) => {
    const state = await mockLowStock(page, 'admin', lowStock());
    await page.route(`${API}/internal/settings/dine-in-full`, (route) => route.fulfill(ok({ enabled: false })));
    await page.route(`${API}/internal/stocks`, (route) => route.fulfill(ok([{ menu_id: 1, name: 'Soto', stock: 20, sold: 10, held: 0, remaining: 10 }])));
    await page.route(`${API}/internal/settings/low-stock`, (route) => {
        expect(route.request().method()).toBe('PUT');
        expect(route.request().postDataJSON()).toEqual({ threshold: 10 });
        state.data = lowStock([low(1, 'Soto', 10)], { threshold: 10 });
        return route.fulfill(ok({ threshold: 10 }));
    });
    await page.goto('/admin/stok');
    const input = page.getByLabel('Batas stok sedikit');
    await expect(input).toHaveValue('5');
    await expect(page.getByRole('button', { name: 'Ubah batas' })).toBeDisabled();
    await input.fill('10');
    await page.getByRole('button', { name: 'Ubah batas' }).click();
    await expect(alertBox(page)).toContainText('Soto sisa 10');
    await expect(page.getByRole('button', { name: 'Ubah batas' })).toBeDisabled();
});

test('stok sedikit: Super Admin melihat semua cabang, lalu satu cabang', async ({ page }) => {
    await mockLowStock(page, 'super_admin', lowStock());
    const asked = new Set<string | undefined>();
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok([...branches, { id: '03B', code: '03', name: 'Lembang', address: null, is_active: false }])));
    await page.route(`${API}/internal/reports/revenue**`, (route) => route.fulfill(ok({ summary: { total_revenue: 0, total_refund: 0, total_orders: 0 }, series: [] })));
    await page.route(`${API}/internal/stocks/low`, (route) => {
        const code = route.request().headers()['x-branch'];
        asked.add(code);
        return route.fulfill(ok(code === '02' ? lowStock([low(1, 'Soto', 2)]) : lowStock([], { needs_stock: true })));
    });
    await page.goto('/admin');
    await expect(alertBox(page)).toContainText('Pusat: Stok hari ini belum diisi');
    await expect(alertBox(page)).toContainText('Dago: Soto sisa 2');
    expect([...asked].sort()).toEqual(['01', '02']);

    await page.getByRole('combobox', { name: 'Cabang' }).selectOption('02');
    await expect(alertBox(page)).not.toContainText('Pusat');
    await expect(alertBox(page)).toContainText('Soto sisa 2');
});
