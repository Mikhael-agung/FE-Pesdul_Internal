import { expect, test, type Page } from '@playwright/test';
import { API, branches, employee, ok, seed } from './helpers';

const categories = ['Camilan', 'Makanan', 'Minuman'].map((name, index) => ({ id: index + 1, name }));
const menu = (id: number, name: string, category: { id: number; name: string }) => ({ id, name, price: 20000, category, image_url: '', description: null, has_spice_level: false, spice_levels: [], stock_remaining: 5, is_available: true, is_active: true, is_available_in_branch: true, has_photo: false });
const menus = [menu(1, 'Keripik', categories[0]), menu(2, 'Nasi Goreng', categories[1])];

async function open(page: Page, path: string) {
    await seed(page, 'super_admin', { branch: null });
    const replies: Record<string, unknown> = { branches, categories, menus, employees: [{ ...employee('kasir'), joined_year: 2026, is_active: true }] };
    await page.route(`${API}/internal/**`, (route) => {
        const url = new URL(route.request().url());
        const name = url.pathname.split('/internal/')[1];
        const chosen = url.searchParams.get('category_id');
        if (name === 'menus' && chosen) return route.fulfill(ok(menus.filter((item) => String(item.category.id) === chosen)));
        return name in replies ? route.fulfill(ok(replies[name])) : route.fallback();
    });
    await page.goto(path);
}

// iPad memakai daftar bawaannya sendiri, jadi tampilan ini hanya untuk browser yang bisa menggambarnya.
test.beforeEach(async ({ browserName }) => test.skip(browserName !== 'chromium'));

test('dropdown: pilihannya lega, mengikuti warna aplikasi, dan yang terpilih bertanda', async ({ page }) => {
    await open(page, '/admin/menu');
    const filter = page.getByRole('combobox', { name: 'Filter kategori' });
    await filter.click();
    const options = filter.getByRole('option');
    await expect(options).toHaveText(['Semua kategori', 'Camilan', 'Makanan', 'Minuman']);
    for (const option of await options.all()) expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    await expect(options.first()).toHaveCSS('color', 'rgb(162, 58, 0)');
    await expect(options.nth(1)).toHaveCSS('color', 'rgb(26, 33, 38)');

    await options.filter({ hasText: 'Makanan' }).click();
    await expect(filter).toHaveValue('2');
    await expect(options.first()).toBeHidden();
    await expect(page.getByText('Nasi Goreng').first()).toBeVisible();
    await expect(page.getByText('Keripik')).toHaveCount(0);
});

test('dropdown: bisa dipakai dengan keyboard', async ({ page }) => {
    await open(page, '/admin/menu');
    const filter = page.getByRole('combobox', { name: 'Filter kategori' });
    await filter.focus();
    await page.keyboard.press('Space');
    await expect(filter.getByRole('option', { name: 'Camilan' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(filter).toHaveValue('1');
    await expect(filter).toBeFocused();
});

test('dropdown di dalam form: Escape dan klik di luar hanya menutup daftarnya, isian tidak hilang', async ({ page }) => {
    await open(page, '/admin/karyawan');
    await page.getByRole('button', { name: 'Tambah karyawan' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nama').fill('Sari');
    const role = dialog.getByLabel('Peran');
    const cashier = role.getByRole('option', { name: 'Kasir' });

    await role.click();
    await expect(cashier).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cashier).toBeHidden();
    await expect(dialog.getByLabel('Nama')).toHaveValue('Sari');

    await role.click();
    await expect(cashier).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(cashier).toBeHidden();
    await expect(dialog.getByLabel('Nama')).toHaveValue('Sari');

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
});

test('dropdown di HP: daftarnya tidak keluar layar walau nama pilihannya panjang', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    categories[2].name = 'Minuman dingin, minuman hangat, dan es campur buatan sendiri';
    await open(page, '/admin/menu');
    const filter = page.getByRole('combobox', { name: 'Filter kategori' });
    await filter.click();
    const box = (await filter.getByRole('option').last().boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
});
