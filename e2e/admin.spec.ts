import { expect, test, type Page, type Route } from '@playwright/test';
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

test('Super Admin: semua cabang tampil berpisah, lalu satu cabang bisa dikelola', async ({ page }) => {
    await seed(page, 'super_admin');
    const sent = await mockStock(page, branches);
    await page.goto('/admin/stok');
    for (const [name, value] of [['Pusat', '20'], ['Dago', '7']]) await expect(page.getByRole('region', { name }).getByRole('row', { name: /Nasi Goreng/ })).toContainText(value);
    await expect(page.getByLabel('Stok Nasi Goreng')).toHaveCount(0);
    expect([...new Set(sent)].sort()).toEqual(['01', '02']);
    sent.length = 0;

    await page.getByRole('region', { name: 'Dago' }).getByRole('button', { name: 'Kelola cabang ini' }).click();
    await expect(page.getByLabel('Cabang')).toHaveValue('02');
    await expect(page.getByLabel('Stok Nasi Goreng')).toHaveValue('7');
    await page.getByLabel('Cabang').selectOption('01');
    await expect(page.getByLabel('Stok Nasi Goreng')).toHaveValue('20');
    await page.getByLabel('Stok Nasi Goreng').fill('99');
    await page.getByLabel('Cabang').selectOption('02');
    await expect(page.getByLabel('Stok Nasi Goreng')).toHaveValue('7');
    expect([...new Set(sent)]).toEqual(['02', '01']);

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

test('rincian log tampil sebagai kalimat, bukan teks mentah', async ({ page }) => {
    await seed(page, 'admin');
    const rows = [
        ['offline_order', { total: 30000, sold_at: '2026-12-25 02:59:47', shortages: [{ name: 'Nasi Goreng', qty: 1 }], price_differences: [{ name: 'Es Teh', charged: 6000, current: 7000 }] }],
        ['replace_items', { from: { total: 20000, items: [{ name: 'Mie Ayam', qty: 1, unit_price: 20000, addons: [] }] }, to: { total: 25000, items: [{ name: 'Soto', qty: 1, unit_price: 20000, addons: ['Kerupuk'] }] } }],
        ['update_stock', { items: [{ menu_id: 1, name: 'Bakso', from: 20, to: 15 }] }],
        ['update_employee', { role: 'dapur', is_active: false }],
        ['transfer_employee', { name: 'Budi', from: 'Pusat', to: 'Dago', old_code: '012602', new_code: '022602' }],
        ['scan', { cashier_payment: 'qris' }],
        ['scan', { cashier_payment: 'cash' }],
        ['scan', { cashier_payment: null }],
        ['aksi_baru', { sesuatu: 'nilai' }],
    ] as const;
    await page.route(`${API}/internal/activity-logs**`, (route) => route.fulfill({
        json: {
            data: rows.map(([action, detail], index) => ({ id: index, employee: null, role: 'kasir', action, target: null, detail, created_at: new Date().toISOString() })),
            meta: { current_page: 1, per_page: 20, total: rows.length, last_page: 1 },
        },
    }));
    await page.goto('/admin/log');
    const table = page.getByRole('table');
    for (const text of [
        /Rp 30\.000, dijual 25 Des.*02\.59/,
        'Stok Nasi Goreng kurang 1',
        'Harga Es Teh: diterima Rp 6.000, sekarang Rp 7.000',
        'Sebelumnya: 1× Mie Ayam. Total Rp 20.000',
        'Menjadi: 1× Soto (Kerupuk). Total Rp 25.000',
        'Stok Bakso: 20 jadi 15',
        'Peran: Dapur',
        'Status: nonaktif',
        'Budi pindah dari Pusat ke Dago',
        'Kode 012602 jadi 022602',
        'Pindah cabang karyawan',
        'Cara bayar: QRIS kasir',
        'Cara bayar: Tunai',
        'sesuatu: nilai',
    ]) await expect(table.getByText(text)).toBeVisible();
    await expect(table).not.toContainText('{');
    await expect(table).not.toContainText('cashier_payment');
    await expect(table.getByText('Cara bayar:')).toHaveCount(2);
});

test('Super Admin: meja, antrean, dan pendapatan dipecah per cabang', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    const code = (route: Route) => route.request().headers()['x-branch'];
    await page.route(`${API}/internal/tables`, (route) => route.fulfill(ok([{ id: code(route), number: code(route) === '02' ? 'B7' : 'A1', order_type: 'dine_in', is_active: true, qr_token: 't' }])));
    await page.route(`${API}/internal/waitlist`, (route) => route.fulfill(ok(code(route) === '02' ? [{ id: 'w', number: 4, party_size: 2, status: 'waiting', table_number: null, call_expires_at: null, customer_name: 'Sari', created_at: new Date().toISOString() }] : [])));
    await page.route(`${API}/internal/reports/revenue**`, (route) => {
        const total = { '01': 30000, '02': 50000 }[code(route) ?? ''] ?? 80000;
        return route.fulfill(ok({ summary: { total_revenue: total, total_refund: 0, total_orders: 1 }, series: [] }));
    });

    await page.goto('/admin/meja');
    await expect(page.getByRole('region', { name: 'Pusat' })).toContainText('A1');
    await expect(page.getByRole('region', { name: 'Dago' })).toContainText('B7');
    await page.goto('/admin/antrean');
    await expect(page.getByRole('region', { name: 'Pusat' })).toContainText('Tidak ada antrean.');
    await expect(page.getByRole('region', { name: 'Dago' })).toContainText('Sari');

    await page.goto('/admin');
    const rows = page.getByTestId('branch-revenue');
    await expect(rows).toHaveText([/Dago.*Rp 50\.000/, /Pusat.*Rp 30\.000/]);
    await expect(page.getByRole('region', { name: 'Pendapatan per cabang' }).getByRole('row', { name: /Semua cabang/ })).toContainText('Rp 80.000');
    await page.getByRole('combobox', { name: 'Cabang' }).selectOption('01');
    await expect(page.getByRole('region', { name: 'Pendapatan per cabang' })).toHaveCount(0);
});

test('log: Super Admin bisa menyaring per cabang', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    const sent: (string | undefined)[] = [];
    const log = (id: number, branch: string | null) => ({ id, employee: null, role: 'kasir', action: 'pickup', target: `PES-${id}`, detail: null, branch, created_at: new Date().toISOString() });
    await page.route(`${API}/internal/activity-logs**`, (route) => {
        const code = route.request().headers()['x-branch'];
        sent.push(code);
        const data = code === '02' ? [log(2, 'Dago')] : [log(1, 'Pusat'), log(2, 'Dago'), log(3, null)];
        return route.fulfill({ json: { data, meta: { current_page: 1, per_page: 20, total: data.length, last_page: 1 } } });
    });
    await page.goto('/admin/log');
    await expect(page.getByRole('row', { name: /PES-1/ })).toContainText('Pusat');
    await expect(page.getByRole('row', { name: /PES-3/ })).toContainText('Umum');

    await page.getByRole('combobox', { name: 'Filter cabang' }).selectOption('02');
    await expect(page.getByRole('row', { name: /PES-1/ })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Cabang' })).toHaveCount(0);
    expect(sent.at(-1)).toBe('02');
});

test('log: admin cabang tidak punya filter cabang', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/activity-logs**`, (route) => route.fulfill({ json: { data: [], meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } } }));
    await page.goto('/admin/log');
    await expect(page.getByText('Belum ada aktivitas.')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Filter cabang' })).toHaveCount(0);
});
