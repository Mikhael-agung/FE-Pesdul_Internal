import { expect, test, type Page } from '@playwright/test';
import { API, branches, employee, fail, lowStock, ok, ordering, seed } from './helpers';
import { BLUETOOTH, fakeBluetooth, readPaper, readPrinter, savedPrinter } from './printer';

const CODE = 'PSD-261226-0007';
const AT = '2026-12-26T08:05:00Z';
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const ENGLISH = { name: 'Switch to English' };
const INDONESIAN = { name: 'Switch to Indonesian' };

/** Kata yang hanya ada di teks aplikasi. Data tes di bawah sengaja tidak memakainya. */
const INDONESIAN_WORDS = /\b(yang|dan|atau|untuk|dengan|dari|sudah|belum|sedang|tidak|bisa|kamu|semua|pesanan|dibayar|bayar|tambah|tambahkan|ubah|hapus|simpan|menyimpan|batal|batalkan|ganti|kembali|lagi|cari|pilih|pilihan|masuk|keluar|akun|karyawan|cabang|usaha|meja|nomor|antrean|menunggu|dipanggil|panggil|lewati|dapur|kasir|stok|habis|sisa|terjual|ditahan|harga|kategori|laporan|pendapatan|penjualan|unduh|rincian|sebelumnya|hari|jam|menit|mnt|detik|minggu|bulan|senin|selasa|rabu|kamis|jumat|sabtu|perangkat|cetak|struk|nonaktif|aktif|dijual|opsional|wajib|gratis|catatan|alasan|orang|uang|tunai|kartu|selesai|siap|diambil|dimasak|discan|direfund|kedaluwarsa|dibatalkan|memuat|gagal|perbarui|tutup|buka|dibuat|diubah|dihapus|sekarang|baru|jumlah|biasanya|kurang|lebih|sampai|slogan|tersimpan|minta|coba)\b/gi;

async function expectNoIndonesian(page: Page) {
    const texts = await page.evaluate(() => [
        document.body.innerText,
        ...[...document.querySelectorAll('[aria-label], [placeholder], [alt], [title]')].flatMap((element) => ['aria-label', 'placeholder', 'alt', 'title'].map((name) => element.getAttribute(name) ?? '')),
    ].join('\n'));
    expect(texts.match(INDONESIAN_WORDS) ?? [], `di ${page.url()}`).toEqual([]);
}

const item = { menu_id: 1, name: 'Nasi Goreng', qty: 2, unit_price: 20000, spice_level: 2, note: null, addons: [{ addon_id: 5, group_name: 'Topping', name: 'Boba', price: 2000 }], subtotal: 44000 };
const order = (extra: object = {}) => ({
    code: CODE, customer_name: 'Agung', order_type: 'dine_in', table_number: '5', status: 'pending_payment', scanned_at: null, done_at: null, total: 44000, payment_method: 'cashier',
    requires_payment: true, amount_due: 44000, cashier_payment: null, cashier_name: null, paid_at: null, items: [{ ...item, stock_remaining: 9, available: true }], ...extra,
});
const menu = { id: 1, name: 'Nasi Goreng', price: 20000, category: { id: 1, name: 'Food' }, image_url: '', description: null, has_spice_level: true, spice_levels: [1, 2], stock_remaining: 0, is_available: true, is_active: false, is_available_in_branch: true, has_photo: false };
const cashierMenu = { ...menu, stock_remaining: 8, addon_groups: [{ id: 7, name: 'Topping', min_select: 0, max_select: 2, addons: [{ id: 71, name: 'Boba', price: 0, is_available: true }] }] };
const transaction = {
    code: CODE, transacted_at: AT, customer_name: null, branch: { code: '01', name: 'Pusat', address: null }, order_type: 'takeaway', table_number: null, status: 'done', payment_method: 'cashier', cashier_payment: 'cash',
    cashier_name: 'Budi', is_offline: true, total: 44000, refunded_total: 20000, company_name: 'Pesdul', created_at: AT, paid_at: AT, scanned_at: AT, done_at: AT, picked_up_at: AT, can_restock: true,
    items: [{ ...item, id: 1, refunded_qty: 1 }],
    refunds: [{ request_id: 'r1', refunded_at: AT, amount: 20000, method: 'cash', reason: 'Cold', is_restocked: true, staff_name: 'Budi', approver_name: 'Ani', items: [{ name: 'Nasi Goreng', qty: 1, amount: 20000 }] }],
};
const log = (id: number, action: string, detail: object | null, target: string | null = null) => ({ id, employee: { name: 'Ani', employee_code: '012601' }, role: 'admin', branch: null, action, target, detail, created_at: AT });
const LOGS = [
    log(1, 'update_stock', { items: [{ name: 'Nasi Goreng', from: 5, to: 9 }] }),
    log(2, 'refund', { total: 20000, method: 'cash', reason: 'Cold', restocked: true, approved_by: 'Ani', items: [{ name: 'Nasi Goreng', qty: 1 }] }, CODE),
    log(3, 'change_table', { from: '1', to: '2' }, CODE),
    log(4, 'update_menu', { name: 'Nasi Goreng', change: 'create' }),
    log(5, 'export_report', { from: '2026-12-01', to: '2026-12-20' }, 'stocks'),
    log(6, 'update_employee', { name: 'Ani', is_active: false, address: null }),
    log(7, 'offline_order', { total: 20000, sold_at: '2026-12-25 02:59:47', shortages: [{ name: 'Nasi Goreng', qty: 1 }], price_differences: [{ name: 'Nasi Goreng', charged: 1000, current: 2000 }] }),
    log(8, 'scan', { cashier_payment: 'card' }, CODE),
    log(9, 'transfer_employee', { name: 'Ani', from: 'Pusat', to: 'Dago', old_code: '012601', new_code: '022601' }),
    log(10, 'update_category', { from: 'Food', to: 'Rice', change: 'rename' }),
];
const meta = { current_page: 1, per_page: 20, total: 30, last_page: 2 };
const REPORTS: Record<string, object> = {
    revenue: { summary: { total_revenue: 1_000_000, total_refund: 20_000, total_orders: 40 }, series: [{ label: '2026-12-12', revenue: 1_000_000, refund: 20_000, orders: 40 }] },
    sales: {
        summary: { total_sales: 1_000_000, total_orders: 40, average_order: 25_000, items_per_order: 2.4 }, closed: { created: 50, cancelled: 2, expired: 8 },
        payments: [{ payment: 'app', total: 500_000, orders: 18 }, { payment: 'cash', total: 450_000, orders: 20 }, { payment: 'unrecorded', total: 50_000, orders: 2 }],
        order_types: [{ order_type: 'dine_in', total: 700_000, orders: 26 }, { order_type: 'takeaway', total: 300_000, orders: 14 }],
        hours: [{ hour: 10, total: 100_000, orders: 4 }, { hour: 12, total: 900_000, orders: 36 }], refunds: { total: 20_000, count: 1, methods: [{ method: 'cash', total: 20_000, count: 1 }] },
    },
    menus: { total_sales: 600_000, menus: [{ menu_id: 2, name: 'Nasi Goreng', category: null, qty: 30, sales: 600_000 }], categories: [{ name: null, qty: 30, sales: 600_000 }], addons: [{ group_name: 'Topping', name: 'Boba', qty: 12, sales: 0 }] },
    kitchen: { orders: 214, median_minutes: 12.4, slow_minutes: 21.2, hours: [{ hour: 11, orders: 90, median_minutes: 9 }, { hour: 13, orders: 101, median_minutes: 0.5 }] },
    stocks: { days: 20, menus: [{ menu_id: 1, name: 'Soto', days: 20, prepared: 400, sold: 396, sold_out_days: 12, left_over: 4 }] },
};
const table = (id: string, extra: object = {}) => ({ id, number: id, order_type: 'dine_in', is_active: true, qr_token: id, ...extra });
const session = (id: number, extra: object = {}) => ({ id, device: 'Chrome di Windows', is_current: false, logged_in_at: AT, last_used_at: AT, ...extra });

/** Jawaban untuk semua halaman karyawan. */
const REPLIES: Record<string, unknown> = {
    'auth/sessions': [session(1, { is_current: true }), session(2, { device: 'Perangkat tidak dikenal', last_used_at: null })],
    branches: [branches[0], { ...branches[1], is_active: false }],
    'cashier/board': { cooking: [order({ status: 'cooking', scanned_at: minutesAgo(12) })], done: [order({ code: 'PSD-261226-0008', status: 'done', scanned_at: minutesAgo(70), done_at: minutesAgo(65) })] },
    'cashier/menus': [cashierMenu],
    'kitchen/queue': [{ code: CODE, order_type: 'takeaway', table_number: null, scanned_at: minutesAgo(12), items: [{ ...item, note: 'Less oil' }] }],
    'addon-groups': [{ ...cashierMenu.addon_groups[0], menu_ids: [1] }, { id: 8, name: 'Size', min_select: 1, max_select: 1, menu_ids: [], addons: [{ id: 81, name: 'Large', price: 3000, is_available: false }] }],
    categories: [{ id: 1, name: 'Food' }],
    menus: [menu, { ...menu, id: 2, name: 'Soto', category: null, is_active: true }],
    promos: [{ id: 1, title: 'Friday deal', image_url: '', menu_id: 1, starts_on: '2020-01-01', ends_on: null, is_active: true }, { id: 2, title: 'Old deal', image_url: '', menu_id: null, starts_on: null, ends_on: '2020-01-01', is_active: true }],
    employees: [{ ...employee('kasir'), joined_year: 2026, is_active: true }, { ...employee('dapur'), id: '2', name: 'Sari', employee_code: '012603', must_change_pin: true, joined_year: 2026, is_active: false }],
    'settings/dine-in-full': { enabled: true },
    'settings/table-input': { mode: 'manual' },
    'settings/ordering': ordering({ open: false, reason: 'hours', reopens: 'besok jam 08.00', open_time: '08:00', close_time: '21:00' }),
    stocks: [{ menu_id: 1, name: 'Nasi Goreng', stock: 5, sold: 3, held: 2, remaining: 0 }, { menu_id: 2, name: 'Soto', stock: 9, sold: 0, held: 0, remaining: 9 }],
    'stocks/last': { date: '2026-12-25', items: [{ menu_id: 1, stock: 9 }] },
    'stocks/low': lowStock([{ menu_id: 1, name: 'Nasi Goreng', stock: 5, remaining: 0 }, { menu_id: 2, name: 'Soto', stock: 9, remaining: 2 }]),
    tables: [table('A1'), table('T1', { order_type: 'takeaway', is_active: false })],
    waitlist: [
        { id: 'w1', number: 4, party_size: 2, status: 'called', table_number: 'A2', call_expires_at: minutesAgo(-4), customer_name: 'Rina', created_at: minutesAgo(20) },
        { id: 'w2', number: 5, party_size: 3, status: 'waiting', table_number: null, call_expires_at: null, customer_name: 'Dewi', created_at: minutesAgo(0) },
    ],
    'waitlist/tables': [{ id: 'A1', number: 'A1', is_offered: false }, { id: 'A2', number: 'A2', is_offered: true }],
    [`orders/${CODE}`]: order({ status: 'cooking', scanned_at: AT }),
    'orders/lookup': order(),
    [`transactions/${CODE}`]: transaction,
};

type Role = Parameters<typeof seed>[1];

async function open(page: Page, role: Role, language: 'id' | 'en' = 'en', extra: object = {}) {
    await seed(page, role, extra);
    await page.route(`${API}/internal/**`, (route) => {
        const path = new URL(route.request().url()).pathname.split('/internal/')[1];
        if (path === 'auth/me') return route.fulfill(ok(employee(role, extra)));
        if (path.startsWith('reports/')) return route.fulfill(ok(REPORTS[path.split('/')[1]]));
        if (path === 'activity-logs') return route.fulfill({ json: { data: LOGS, meta } });
        if (path === 'transactions') return route.fulfill({ json: { data: [transaction], meta, summary: { total_sales: 44000, total_orders: 1 } } });
        return path in REPLIES ? route.fulfill(ok(REPLIES[path])) : route.abort();
    });
    await page.addInitScript((chosen) => {
        if (!localStorage.getItem('pesduls_language')) localStorage.setItem('pesduls_language', chosen);
    }, language);
}

test('halaman login: bahasa diganti sebelum masuk, diingat, dan sama dengan halaman depan', async ({ page }) => {
    await page.route(`${API}/**`, (route) => route.fulfill(ok({ name: 'Pesdul', slug: 'pesdul', logo_url: null, primary_color: null })));
    await page.goto('/pesdul/login');
    await expect(page.getByRole('heading', { name: 'Masuk', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await page.getByRole('button', ENGLISH).click();
    await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expectNoIndonesian(page);

    await page.reload();
    await page.getByRole('button', { name: 'Sign in as owner' }).click();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expectNoIndonesian(page);
    for (const link of ['Register a new business', 'Switch business']) {
        await page.goto('/pesdul/login');
        await page.getByRole('button', { name: 'Sign in as owner' }).click();
        await page.getByRole('link', { name: link }).click();
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectNoIndonesian(page);
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' }).click();
    await page.getByRole('link', { name: 'Masuk', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Masuk', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});

test('kasir: papan, scan, antrean, transaksi, refund, dan akun dalam bahasa Inggris', async ({ page }) => {
    await open(page, 'kasir');
    await page.goto('/kasir');
    await expect(page.getByRole('heading', { name: 'Ready to call' })).toBeVisible();
    await expect(page.getByText('1 h 5 min')).toBeVisible();
    await expectNoIndonesian(page);
    await page.getByText('0007').first().click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Change table' })).toBeVisible();
    await expectNoIndonesian(page);

    await page.goto(`/kasir/scan?code=${CODE}`);
    await expect(page.getByRole('radio', { name: 'Cash' })).toBeVisible();
    await expectNoIndonesian(page);
    await page.goto('/antrean');
    await expect(page.getByText('3 people, waiting just now')).toBeVisible();
    await expectNoIndonesian(page);
    await page.getByRole('button', { name: 'Call number 5' }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: /A2/ })).toBeVisible();
    await expectNoIndonesian(page);

    await page.goto('/kasir/transaksi');
    await page.getByText('0007').first().click();
    await expect(page.getByText('Refund history')).toBeVisible();
    await expectNoIndonesian(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Items to refund' })).toBeVisible();
    await expectNoIndonesian(page);
    await page.goto('/akun');
    await expect(page.getByText('Unknown device')).toBeVisible();
    await expect(page.getByText('Chrome on Windows')).toBeVisible();
    await expectNoIndonesian(page);
});

test('dapur dalam bahasa Inggris', async ({ page }) => {
    await open(page, 'dapur');
    await page.goto('/dapur');
    await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
    await expectNoIndonesian(page);
});

test('mode darurat dalam bahasa Inggris, dan pesanan yang sedang disusun tidak hilang saat bahasa diganti', async ({ page }) => {
    await open(page, 'kasir', 'id');
    await page.goto('/kasir');
    await page.waitForFunction(() => localStorage.getItem('pesduls_offline_menus:pesdul/01'));
    await page.goto('/kasir/darurat');
    await page.getByTestId('menu-card').first().click();
    await page.getByRole('button', { name: 'Level 1' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Tambah/ }).click();
    await page.getByRole('button', ENGLISH).click();
    await expect(page.getByRole('heading', { name: 'Emergency mode' })).toBeVisible();
    await expect(page.locator('body')).toContainText('Level 1');
    await expectNoIndonesian(page);
});

const ADMIN_PAGES = ['/admin', '/admin?tab=menu', '/admin?tab=dapur', '/admin?tab=stok', '/admin/transaksi', '/admin/kasir', '/admin/antrean', '/admin/menu', '/admin/stok', '/admin/meja', '/admin/addon', '/admin/karyawan', '/admin/log', '/admin/akun'];
test('semua halaman admin dalam bahasa Inggris', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page, 'admin');
    for (const path of ADMIN_PAGES) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('heading', { level: 2 })).first()).toBeVisible();
        await expect(page.getByText('Loading')).toHaveCount(0);
        await expectNoIndonesian(page);
    }
});

test('halaman pemilik dan formulirnya dalam bahasa Inggris', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page, 'super_admin');
    for (const path of ['/admin', '/admin/stok', '/admin/meja', '/admin/antrean', '/admin/cabang', '/admin/promo', '/admin/usaha']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByText('Loading')).toHaveCount(0);
        await expectNoIndonesian(page);
    }
    for (const [path, button] of [['/admin/cabang', 'Add branch'], ['/admin/promo', 'Add promo'], ['/admin/karyawan', 'Add employee'], ['/admin/menu', 'Add menu item'], ['/admin/addon', 'Add group']]) {
        await page.goto(path);
        await page.getByRole('button', { name: button, exact: true }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expectNoIndonesian(page);
    }
});

test('pesan error dari server ikut diterjemahkan, dan yang belum dikenal tetap berbahasa Inggris', async ({ page }) => {
    await open(page, 'super_admin');
    let reply = fail(422, 'VALIDATION_ERROR', { message: 'Data tidak valid.', errors: { name: ['Nama cabang wajib diisi.'], address: ['Aturan baru yang belum dikenal.'] } });
    await page.route(`${API}/internal/branches`, (route) => (route.request().method() === 'POST' ? route.fulfill(reply) : route.fulfill(ok(branches))));
    await page.goto('/admin/cabang');
    await page.getByRole('button', { name: 'Add branch' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Branch name').fill('Dago');
    const save = dialog.getByRole('button', { name: 'Save' });
    await save.click();
    await expect(dialog.getByText('Enter the branch name.')).toBeVisible();
    await expect(dialog.getByText('Check this field and try again.')).toBeVisible();
    await expectNoIndonesian(page);

    reply = fail(409, 'KODE_BARU', { message: 'Ada yang salah.' });
    await save.click();
    await expect(dialog.getByText('Something went wrong. Please try again.')).toBeVisible();
    reply = fail(409, 'LAST_ACTIVE_BRANCH', { message: 'Cabang aktif terakhir tidak bisa dinonaktifkan.' });
    await save.click();
    await expect(dialog.getByText('The last active branch can’t be deactivated.')).toBeVisible();
});

test('struk untuk pelanggan tetap berbahasa Indonesia', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await open(page, 'kasir');
    await page.route(`${API}/internal/orders/scan`, (route) => route.fulfill(ok(order({ status: 'cooking', requires_payment: false, cashier_payment: 'cash', cashier_name: 'Budi', paid_at: AT }))));
    await page.goto(`/kasir/scan?code=${CODE}`);
    await page.getByRole('radio', { name: 'Cash' }).check();
    await page.getByRole('button', { name: /Payment received/ }).click();
    await page.getByTestId('scan-success').getByRole('button', { name: 'Print receipt' }).click();
    await expect(page.getByText('Sent to the printer.')).toBeVisible();
    const printed = readPaper((await readPrinter(page)).chunks).texts.join('\n');
    expect(printed).toContain('TOTAL BELANJA');
    expect(printed).toContain('TUNAI (LUNAS)');
    expect(printed).toContain('TERIMA KASIH!');
    expect(printed).toContain('MEJA 5');
});

test('tombol bahasa: muat di HP kecil, dan isian yang belum disimpan tidak hilang', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, 'kasir', 'id');
    await page.goto('/kasir');
    const button = page.getByRole('button', ENGLISH);
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    // Sebelum font ikon termuat, nama ikonnya tampil sebagai tulisan yang lebih lebar.
    await expect(page.getByText('PSD-261226-0008')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.getByLabel('Kode pesanan manual').fill('PSD-1');
    await button.click();
    await expect(page.getByLabel('Order code')).toHaveValue('PSD-1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('admin mengganti bahasa di tengah mengisi stok', async ({ page }) => {
    await open(page, 'admin', 'id');
    await page.goto('/admin/stok');
    await page.getByLabel('Stok Soto').fill('77');
    if (await page.getByRole('button', { name: 'Menu', exact: true }).isVisible()) await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('button', ENGLISH).click();
    await expect(page.getByRole('heading', { name: 'Today’s stock' })).toBeVisible();
    await expect(page.getByLabel('Stock for Soto')).toHaveValue('77');
});
