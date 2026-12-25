import { expect, test, type Page } from '@playwright/test';
import { API, fail, ok, seed } from './helpers';

const CODE = 'PES-1';
const size = { id: 1, name: 'Ukuran', min_select: 1, max_select: 1, addons: [{ id: 11, name: 'Regular', price: 0, is_available: true }, { id: 12, name: 'Large', price: 5000, is_available: true }] };
const topping = (bobaAvailable = true) => ({ id: 2, name: 'Topping', min_select: 0, max_select: 2, addons: [{ id: 21, name: 'Boba', price: 9000, is_available: bobaAvailable }] });
const menu = (id: number, name: string, price: number, stock: number, extra: object = {}) => ({
    id, name, price, image_url: '', category: { id: 1, name: 'Menu' }, description: null, has_spice_level: false, spice_levels: [],
    stock_remaining: stock, is_available: stock > 0, addon_groups: [], ...extra,
});
const menus = (extra: { bobaAvailable?: boolean } = {}) => [
    menu(1, 'Nasi Goreng', 30000, 0, { has_spice_level: true, spice_levels: [1, 2, 3] }),
    menu(2, 'Kopi Susu', 20000, 5, { addon_groups: [size, topping(extra.bobaAvailable)] }),
    menu(3, 'Mie Ayam', 18000, 4),
    menu(4, 'Mie Goreng', 22000, 3, { has_spice_level: true, spice_levels: [1, 2, 3] }),
];
const rice = { menu_id: 1, name: 'Nasi Goreng', qty: 1, unit_price: 25000, spice_level: 2, note: 'tanpa telur', addons: [], subtotal: 25000, stock_remaining: 0, available: false };
// Harga saat dipesan (15.000 + 4.000) sengaja beda dengan harga sekarang (20.000 + 9.000).
const coffee = {
    menu_id: 2, name: 'Kopi Susu', qty: 2, unit_price: 15000, spice_level: null, note: null, subtotal: 38000, stock_remaining: 5, available: true,
    addons: [{ addon_id: 11, group_name: 'Ukuran', name: 'Regular', price: 0 }, { addon_id: 21, group_name: 'Topping', name: 'Boba', price: 4000 }],
};
const order = (items: object[], total: number, extra: object = {}) => ({
    code: CODE, customer_name: 'Agung', order_type: 'takeaway', status: 'pending_payment', scanned_at: null, done_at: null,
    payment_method: 'cashier', requires_payment: true, amount_due: total, total, items, ...extra,
});

async function open(page: Page, found: object, menuList: object[] = menus()) {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/cashier/menus`, (route) => route.fulfill(ok(menuList)));
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(found)));
    await page.goto(`/kasir/scan?code=${CODE}`);
    await expect(page.getByTestId('scan-preview')).toBeVisible();
}
const dialog = (page: Page) => page.getByRole('dialog');
const line = (page: Page, name: string) => dialog(page).getByTestId('edit-line').filter({ hasText: name });
const payButton = (page: Page) => page.getByRole('button', { name: /Uang diterima/ });
const payCash = (page: Page) => page.getByRole('radio', { name: 'Tunai' }).check();

test('pratinjau: sisa stok dan add-on tampil, makanan habis menahan pembayaran', async ({ page }) => {
    await open(page, order([rice, coffee], 63000));
    const preview = page.getByTestId('scan-preview');
    await expect(preview.getByRole('listitem').filter({ hasText: 'Nasi Goreng' })).toContainText('Habis');
    await expect(preview.getByRole('listitem').filter({ hasText: 'Kopi Susu' })).toContainText('Sisa 5');
    await expect(preview).toContainText('Ukuran: Regular · Topping: Boba');
    await payCash(page);
    await expect(payButton(page)).toBeDisabled();

    // Admin menambah stok, kasir cukup mengecek ulang.
    await page.unroute(`${API}/internal/orders/lookup`);
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(order([{ ...rice, stock_remaining: 9, available: true }, coffee], 63000))));
    await page.getByRole('button', { name: 'Cek ulang stok' }).click();
    await expect(payButton(page)).toBeEnabled();
});

test('pratinjau: jumlah melebihi sisa stok', async ({ page }) => {
    await open(page, order([{ ...coffee, qty: 7, available: false }], 133000));
    await expect(page.getByTestId('scan-preview')).toContainText('Tidak cukup, sisa 5');
});

test('pesanan yang sudah dibayar tidak bisa diganti', async ({ page }) => {
    const { stock_remaining: _stock, available: _available, ...paidItem } = coffee;
    await open(page, order([paidItem], 38000, { status: 'paid', payment_method: 'qris', requires_payment: false, amount_due: 0 }));
    await expect(page.getByRole('button', { name: 'Ganti makanan' })).toHaveCount(0);
    await expect(page.getByTestId('scan-preview')).not.toContainText('Sisa');
    await expect(page.getByRole('button', { name: /Konfirmasi/ })).toBeEnabled();
});

test('ganti makanan habis: seluruh isi dikirim, tagihan mengikuti BE', async ({ page }) => {
    await open(page, order([rice, coffee], 63000));
    let sent: unknown;
    await page.route(`${API}/internal/orders/${CODE}/items`, (route) => {
        expect(route.request().method()).toBe('PUT');
        sent = route.request().postDataJSON();
        return route.fulfill(ok(order([{ ...rice, menu_id: 3, name: 'Mie Ayam', unit_price: 18000, spice_level: null, note: null, stock_remaining: 4, available: true }, coffee], 56001)));
    });
    await page.getByRole('button', { name: 'Ganti makanan' }).click();
    const save = dialog(page).getByRole('button', { name: 'Simpan' });
    await expect(line(page, 'Nasi Goreng')).toContainText('Habis');
    await expect(save).toBeDisabled();

    await line(page, 'Nasi Goreng').getByRole('button', { name: 'Ganti Nasi Goreng' }).click();
    await expect(dialog(page).getByRole('button', { name: /Nasi Goreng/ })).toBeDisabled();
    await dialog(page).getByLabel('Cari menu').fill('mie a');
    await expect(dialog(page).getByRole('button', { name: /Mie Goreng/ })).toHaveCount(0);
    await dialog(page).getByRole('button', { name: /Mie Ayam/ }).click();

    await expect(line(page, 'Mie Ayam')).toBeVisible();
    // Kopi memakai harga saat dipesan: 2 x (15.000 + 4.000) + 18.000.
    await expect(dialog(page)).toContainText('Rp 56.000');
    await save.click();

    await expect(dialog(page)).toHaveCount(0);
    expect(sent).toEqual({
        items: [
            { menu_id: 3, qty: 1, spice_level: null, note: null, addon_ids: [] },
            { menu_id: 2, qty: 2, spice_level: null, note: null, addon_ids: [11, 21] },
        ],
    });
    await expect(page.getByTestId('scan-amount-due')).toContainText('Rp 56.001');
    await payCash(page);
    await expect(payButton(page)).toBeEnabled();
});

test('tambah menu dengan pilihan wajib, level pedas, dan catatan', async ({ page }) => {
    await open(page, order([{ ...coffee, qty: 1 }], 19000));
    let sent: { items: object[] } | undefined;
    await page.route(`${API}/internal/orders/${CODE}/items`, (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill(ok(order([coffee], 1)));
    });
    await page.getByRole('button', { name: 'Ganti makanan' }).click();

    await dialog(page).getByRole('button', { name: 'Tambah makanan' }).click();
    // Yang sudah ada di pesanan ditampilkan dengan harga saat dipesan, sama seperti yang ditagih BE.
    await expect(dialog(page).getByRole('button', { name: /Kopi Susu/ })).toContainText('Rp 15.000');
    await expect(dialog(page).getByRole('button', { name: /Mie Ayam/ })).toContainText('Rp 18.000');
    await dialog(page).getByRole('button', { name: /Kopi Susu/ }).click();
    await expect(dialog(page).getByRole('checkbox', { name: /Boba/ })).toContainText('+Rp 4.000');
    const use = dialog(page).getByRole('button', { name: 'Pakai' });
    await expect(use).toBeDisabled();
    await dialog(page).getByRole('radio', { name: /Large/ }).click();
    await use.click();

    await dialog(page).getByRole('button', { name: 'Tambah makanan' }).click();
    await dialog(page).getByRole('button', { name: /Mie Goreng/ }).click();
    await expect(use).toBeDisabled();
    await dialog(page).getByRole('button', { name: 'Level 3' }).click();
    await dialog(page).getByLabel('Catatan').fill('tanpa bawang');
    await use.click();
    await line(page, 'Mie Goreng').getByRole('button', { name: 'Tambah jumlah Mie Goreng' }).click();

    await dialog(page).getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(sent?.items).toEqual([
        { menu_id: 2, qty: 1, spice_level: null, note: null, addon_ids: [11, 21] },
        { menu_id: 2, qty: 1, spice_level: null, note: null, addon_ids: [12] },
        { menu_id: 4, qty: 2, spice_level: 3, note: 'tanpa bawang', addon_ids: [] },
    ]);
});

test('add-on yang habis harus diganti dulu, stok dihitung dari semua baris', async ({ page }) => {
    await open(page, order([coffee, { ...coffee, qty: 3, addons: [coffee.addons[0]] }], 83000), menus({ bobaAvailable: false }));
    await page.getByRole('button', { name: 'Ganti makanan' }).click();
    const first = dialog(page).getByTestId('edit-line').first();
    await expect(first).toContainText('Boba tidak tersedia');
    await expect(dialog(page).getByRole('button', { name: 'Simpan' })).toBeDisabled();
    // 2 + 3 sudah sama dengan sisa 5.
    await expect(first.getByRole('button', { name: 'Tambah jumlah Kopi Susu' })).toBeDisabled();

    await first.getByRole('button', { name: 'Ubah Kopi Susu' }).click();
    await expect(dialog(page).getByRole('radio', { name: /Regular/ })).toHaveAttribute('aria-checked', 'true');
    await dialog(page).getByRole('button', { name: 'Pakai' }).click();
    await expect(first).not.toContainText('Boba');
    await expect(dialog(page).getByRole('button', { name: 'Simpan' })).toBeEnabled();
});

test('hapus baris: pesanan tidak boleh kosong', async ({ page }) => {
    await open(page, order([rice, coffee], 63000));
    await page.getByRole('button', { name: 'Ganti makanan' }).click();
    await line(page, 'Nasi Goreng').getByRole('button', { name: 'Hapus Nasi Goreng' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Simpan' })).toBeEnabled();
    await line(page, 'Kopi Susu').getByRole('button', { name: 'Hapus Kopi Susu' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Simpan' })).toBeDisabled();
});

test('ganti ditolak BE: alasan tampil dan isian tidak hilang', async ({ page }) => {
    await open(page, order([coffee], 38000));
    await page.route(`${API}/internal/orders/${CODE}/items`, (route) =>
        route.fulfill(fail(409, 'STOCK_INSUFFICIENT', { errors: { 'items.0.qty': ['Stok Kopi Susu tersisa 1.'] } })));
    await page.getByRole('button', { name: 'Ganti makanan' }).click();
    await line(page, 'Kopi Susu').getByRole('button', { name: 'Tambah jumlah Kopi Susu' }).click();
    await dialog(page).getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog(page).getByRole('alert')).toContainText('Stok Kopi Susu tersisa 1.');
    await expect(line(page, 'Kopi Susu')).toContainText('3');
});

test('stok habis saat uang diterima: tetap di pratinjau dengan stok terbaru', async ({ page }) => {
    await seed(page, 'kasir');
    let lookups = 0;
    await page.route(`${API}/internal/orders/lookup`, (route) =>
        route.fulfill(ok(order([++lookups === 1 ? coffee : { ...coffee, stock_remaining: 0, available: false }], 38000))));
    await page.route(`${API}/internal/orders/scan`, (route) => route.fulfill({ status: 409, json: { message: 'Stok Kopi Susu tidak cukup.', code: 'STOCK_INSUFFICIENT' } }));
    await page.goto(`/kasir/scan?code=${CODE}`);
    await payCash(page);
    await payButton(page).click();
    await expect(page.getByText('Stok Kopi Susu tidak cukup.')).toBeVisible();
    await expect(page.getByTestId('scan-preview')).toContainText('Habis');
    await expect(payButton(page)).toBeDisabled();
});

test('dapur dan detail pesanan menampilkan add-on', async ({ page }) => {
    await seed(page, 'dapur');
    const addons = coffee.addons.map(({ group_name, name }) => ({ group_name, name }));
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(ok([
        { code: CODE, order_type: 'takeaway', scanned_at: new Date().toISOString(), items: [{ menu_id: 2, name: 'Kopi Susu', qty: 2, spice_level: null, note: null, addons }] },
    ])));
    await page.goto('/dapur');
    await expect(page.getByTestId('kitchen-card')).toContainText('Ukuran: Regular · Topping: Boba');
});

test('detail pesanan: add-on dan subtotal termasuk add-on', async ({ page }) => {
    await seed(page, 'kasir');
    const cooking = order([coffee], 38000, { status: 'cooking', requires_payment: false, scanned_at: new Date().toISOString() });
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [cooking], done: [] })));
    await page.route(`${API}/internal/orders/${CODE}`, (route) => route.fulfill(ok(cooking)));
    await page.goto('/kasir');
    await page.getByTestId('board-card').getByRole('button').click();
    await expect(dialog(page).getByRole('listitem')).toContainText('Topping: Boba');
    await expect(dialog(page).getByRole('listitem')).toContainText('Rp 38.000');
});
