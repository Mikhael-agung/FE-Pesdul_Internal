import { expect, test, type Page } from '@playwright/test';
import { API, branches, fail, ok, seed } from './helpers';

const stockRow = (id: number, name: string, stock = 0, sold = 0, held = 0) => ({ menu_id: id, name, stock, sold, held, remaining: Math.max(0, stock - sold - held) });
type Row = ReturnType<typeof stockRow>;
const field = (page: Page, name: string) => page.getByLabel(`Stok ${name}`, { exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: /^Simpan/ });

async function openStock(page: Page, rows: Row[], last: object = { date: null, items: [] }) {
    const saved: { menu_id: number; stock: number }[][] = [];
    await seed(page, 'admin');
    await page.route(`${API}/internal/settings/dine-in-full`, (route) => route.fulfill(ok({ enabled: false })));
    await page.route(`${API}/internal/stocks/last`, (route) => route.fulfill(ok(last)));
    await page.route(`${API}/internal/stocks`, (route) => {
        if (route.request().method() === 'PUT') {
            const { items } = route.request().postDataJSON();
            saved.push(items);
            rows = rows.map((row) => stockRow(row.menu_id, row.name, items.find((item: { menu_id: number }) => item.menu_id === row.menu_id)?.stock ?? row.stock, row.sold, row.held));
        }
        return route.fulfill(ok(rows));
    });
    await page.goto('/admin/stok');
    await expect(field(page, rows[0].name)).toBeVisible();
    return saved;
}

const MENUS = [stockRow(1, 'Es Jeruk'), stockRow(2, 'Es Teh'), stockRow(3, 'Mie Ayam'), stockRow(4, 'Nasi Goreng', 5, 12)];

test('stok: isi semua menu sekaligus, lalu disimpan sekali', async ({ page }) => {
    const saved = await openStock(page, MENUS);
    await expect(page.getByRole('button', { name: 'Isi 4 menu' })).toBeDisabled();
    await page.getByLabel('Jumlah untuk semua').fill('10');
    await page.getByRole('button', { name: 'Isi 4 menu' }).click();
    for (const name of ['Es Jeruk', 'Es Teh', 'Mie Ayam']) await expect(field(page, name)).toHaveValue('10');
    // Sudah terjual 12, jadi tidak boleh jadi 10.
    await expect(field(page, 'Nasi Goreng')).toHaveValue('12');
    await expect(page.getByRole('status')).toContainText('1 menu dinaikkan ke jumlah yang sudah terjual atau ditahan');

    // Belum ada yang terkirim, dan satu menu masih bisa dibedakan.
    expect(saved).toEqual([]);
    await field(page, 'Es Teh').fill('50');
    await saveButton(page).click();
    await expect(page.getByText('Tersimpan')).toBeVisible();
    expect(saved).toEqual([[{ menu_id: 1, stock: 10 }, { menu_id: 2, stock: 50 }, { menu_id: 3, stock: 10 }, { menu_id: 4, stock: 12 }]]);
    await expect(saveButton(page)).toBeDisabled();
});

test('stok: cari menu, dan isi sekaligus hanya kena yang tampil', async ({ page }) => {
    const saved = await openStock(page, MENUS);
    await field(page, 'Mie Ayam').fill('7');
    await page.getByLabel('Cari menu').fill('ES ');
    await expect(page.getByRole('row')).toHaveCount(3);
    await page.getByLabel('Jumlah untuk semua').fill('30');
    await page.getByLabel('Jumlah untuk semua').press('Enter');
    await expect(page.getByRole('status')).toContainText('2 menu diisi 30');

    await page.getByLabel('Cari menu').fill('teh es');
    await expect(page.getByRole('row')).toHaveCount(2);
    await page.getByLabel('Cari menu').fill('tidak ada');
    await expect(page.getByText('Menu tidak ditemukan.')).toBeVisible();

    // Isian di luar hasil pencarian tetap ikut tersimpan.
    await saveButton(page).click();
    await expect(page.getByText('Tersimpan')).toBeVisible();
    expect(saved).toEqual([[{ menu_id: 1, stock: 30 }, { menu_id: 2, stock: 30 }, { menu_id: 3, stock: 7 }]]);
});

test('stok: isian salah yang tersembunyi oleh pencarian tetap disebut', async ({ page }) => {
    await openStock(page, MENUS);
    await field(page, 'Nasi Goreng').fill('3');
    await page.getByLabel('Cari menu').fill('es');
    await expect(saveButton(page)).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('Nasi Goreng');
    await page.getByRole('button', { name: 'Batalkan' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByLabel('Cari menu').fill('');
    await expect(field(page, 'Nasi Goreng')).toHaveValue('5');
});

test('stok: samakan dengan hari terakhir', async ({ page }) => {
    const saved = await openStock(page, MENUS, { date: '2026-12-22', items: [{ menu_id: 1, stock: 25 }, { menu_id: 3, stock: 15 }, { menu_id: 4, stock: 40 }] });
    await page.getByRole('button', { name: 'Samakan dengan hari terakhir' }).click();
    await expect(field(page, 'Es Jeruk')).toHaveValue('25');
    await expect(field(page, 'Mie Ayam')).toHaveValue('15');
    await expect(field(page, 'Nasi Goreng')).toHaveValue('40');
    await expect(field(page, 'Es Teh')).toHaveValue('0');
    await expect(page.getByRole('status')).toContainText('3 menu disamakan dengan stok 22 Des');
    await expect(page.getByRole('status')).toContainText('1 menu tidak punya stok di hari itu');
    expect(saved).toEqual([]);
    await saveButton(page).click();
    await expect(page.getByText('Tersimpan')).toBeVisible();
    expect(saved[0]).toHaveLength(3);
});

test('stok: hari terakhir belum ada atau gagal dimuat', async ({ page }) => {
    await openStock(page, MENUS);
    const button = page.getByRole('button', { name: 'Samakan dengan hari terakhir' });
    await button.click();
    await expect(page.getByRole('status')).toContainText('Belum ada stok dari hari sebelumnya');
    await page.route(`${API}/internal/stocks/last`, (route) => route.fulfill(fail(500, 'SERVER_ERROR')));
    await button.click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(field(page, 'Es Teh')).toHaveValue('0');
});

test('stok: Super Admin mencari satu menu di semua cabang', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await page.route(`${API}/internal/stocks`, (route) => route.fulfill(ok(MENUS)));
    await page.goto('/admin/stok');
    await expect(page.getByRole('cell', { name: 'Mie Ayam' })).toHaveCount(2);
    await page.getByLabel('Cari menu').fill('teh');
    await expect(page.getByRole('cell', { name: 'Mie Ayam' })).toHaveCount(0);
    await expect(page.getByRole('cell', { name: 'Es Teh' })).toHaveCount(2);
    await page.getByLabel('Cari menu').fill('tidak ada');
    await expect(page.getByText('Menu tidak ditemukan.')).toHaveCount(2);
});

const menu = (id: number, name: string) => ({
    id, name, price: 10000, image_url: '', category: { id: 1, name: 'Makanan' }, description: null, has_spice_level: false, spice_levels: [],
    stock_remaining: 5, is_available: true, is_active: true, is_available_in_branch: null, has_photo: false,
});

test('kelola menu dan add-on: menu bisa dicari', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await page.route(`${API}/internal/categories`, (route) => route.fulfill(ok([{ id: 1, name: 'Makanan' }])));
    await page.route(`${API}/internal/menus**`, (route) => route.fulfill(ok([menu(1, 'Es Teh'), menu(2, 'Mie Ayam')])));
    await page.route(`${API}/internal/addon-groups`, (route) => route.fulfill(ok([])));
    await page.goto('/admin/menu');
    await expect(page.getByRole('button', { name: 'Ubah Mie Ayam' })).toBeVisible();
    await page.getByLabel('Cari menu').fill('teh');
    await expect(page.getByRole('button', { name: 'Ubah Mie Ayam' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ubah Es Teh' })).toBeVisible();
    await page.getByLabel('Cari menu').fill('soto');
    await expect(page.getByText('Menu tidak ditemukan.')).toBeVisible();

    // Centang yang tersembunyi oleh pencarian tidak hilang.
    await page.goto('/admin/addon');
    await page.getByRole('button', { name: /Tambah/ }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Mie Ayam').check();
    await dialog.getByLabel('Cari menu').fill('teh');
    await expect(dialog.getByLabel('Mie Ayam')).toHaveCount(0);
    await dialog.getByLabel('Es Teh').check();
    await dialog.getByLabel('Cari menu').fill('');
    await expect(dialog.getByLabel('Mie Ayam')).toBeChecked();
});

test('log: ubah stok banyak menu diringkas', async ({ page }) => {
    await seed(page, 'admin');
    const items = Array.from({ length: 8 }, (_unused, index) => ({ menu_id: index, name: `Menu ${index + 1}`, from: 0, to: 20 }));
    await page.route(`${API}/internal/activity-logs**`, (route) => route.fulfill({
        json: { data: [{ id: 1, employee: null, role: 'admin', action: 'update_stock', target: null, detail: { items }, created_at: new Date().toISOString() }], meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 } },
    }));
    await page.goto('/admin/log');
    await expect(page.getByText('Stok Menu 5: 0 jadi 20')).toBeVisible();
    await expect(page.getByText('Stok Menu 6: 0 jadi 20')).toBeHidden();
    await page.getByText('3 lainnya').click();
    await expect(page.getByText('Stok Menu 8: 0 jadi 20')).toBeVisible();
});
