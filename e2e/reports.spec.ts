import { expect, test, type Page, type Route } from '@playwright/test';
import { API, branches, fail, fits, ok, seed } from './helpers';

const todayText = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const daysAgo = (days: number) => new Date(Date.parse(`${todayText()}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
const DATES = { from: '2026-12-01', to: '2026-12-20' };
const DATES_QUERY = 'from=2026-12-01&to=2026-12-20';

const revenue = { summary: { total_revenue: 1_000_000, total_refund: 0, total_orders: 40 }, series: [{ label: '2026-12-12', revenue: 1_000_000, refund: 0, orders: 40 }] };
const sales = {
    summary: { total_sales: 1_000_000, total_orders: 40, average_order: 25_000, items_per_order: 2.4 },
    closed: { created: 50, cancelled: 2, expired: 8 },
    payments: [{ payment: 'app', total: 500_000, orders: 18 }, { payment: 'cash', total: 125_000, orders: 6 }, { payment: 'qris', total: 325_000, orders: 14 }, { payment: 'unrecorded', total: 50_000, orders: 2 }],
    order_types: [{ order_type: 'dine_in', total: 700_000, orders: 26 }, { order_type: 'takeaway', total: 300_000, orders: 14 }],
    hours: [{ hour: 10, total: 100_000, orders: 4 }, { hour: 12, total: 400_000, orders: 22 }, { hour: 15, total: 500_000, orders: 14 }],
    refunds: { total: 0, count: 0, methods: [] },
};
const menus = {
    total_sales: 1_000_000,
    menus: [
        { menu_id: 1, name: 'Es Teh', category: 'Minuman', qty: 60, sales: 300_000 },
        { menu_id: 2, name: 'Nasi Goreng', category: 'Makanan', qty: 30, sales: 600_000 },
        { menu_id: 3, name: 'Kerupuk', category: null, qty: 10, sales: 100_000 },
    ],
    categories: [{ name: 'Minuman', qty: 60, sales: 300_000 }, { name: 'Makanan', qty: 30, sales: 600_000 }, { name: null, qty: 10, sales: 100_000 }],
    addons: [{ group_name: 'Topping', name: 'Telur', qty: 12, sales: 60_000 }, { group_name: 'Es', name: 'Sedikit', qty: 9, sales: 0 }],
};
const kitchen = { orders: 214, median_minutes: 12.4, slow_minutes: 21.2, hours: [{ hour: 11, orders: 90, median_minutes: 9 }, { hour: 13, orders: 101, median_minutes: 0.5 }, { hour: 19, orders: 23, median_minutes: 18.3 }] };
const stocks = {
    days: 20,
    menus: [
        { menu_id: 1, name: 'Ayam Geprek', days: 20, prepared: 400, sold: 396, sold_out_days: 12, left_over: 4 },
        { menu_id: 2, name: 'Soto', days: 18, prepared: 180, sold: 120, sold_out_days: 1, left_over: 60 },
        { menu_id: 3, name: 'Es Teh', days: 20, prepared: 1000, sold: 850, sold_out_days: 0, left_over: 150 },
    ],
};
const REPLIES: Record<string, object> = { revenue, sales, menus, kitchen, stocks };

type Asked = { report: string; from: string; to: string; branch?: string };

/** Meniru semua laporan dan mencatat apa yang diminta. `changes` mengganti jawaban satu laporan. */
async function serve(page: Page, changes: Record<string, object | ((route: Route) => unknown)> = {}) {
    const asked: Asked[] = [];
    await page.route(`${API}/internal/reports/**`, (route) => {
        const url = new URL(route.request().url());
        const report = url.pathname.split('/').at(-1)!;
        asked.push({ report, from: url.searchParams.get('from')!, to: url.searchParams.get('to')!, branch: route.request().headers()['x-branch'] });
        const reply = changes[report] ?? REPLIES[report];
        return typeof reply === 'function' ? reply(route) : route.fulfill(ok(reply));
    });
    return asked;
}
const reportsAsked = (asked: Asked[]) => [...new Set(asked.map((request) => request.report))].sort();
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const TABS = { Pendapatan: 'total-revenue', Menu: 'menu-row', Dapur: 'cooking-time', Stok: 'stock-row' };

test('pendapatan: cara bayar, jam ramai, jenis pesanan, dan pesanan yang tidak jadi', async ({ page }) => {
    await seed(page, 'admin');
    const asked = await serve(page);
    await page.goto(`/admin?${DATES_QUERY}`);
    await expect(tab(page, 'Pendapatan')).toHaveAttribute('aria-selected', 'true');

    const total = region(page, 'Pendapatan');
    await expect(total.getByTestId('total-revenue')).toHaveText('Rp 1.000.000');
    await expect(total).toContainText('Belum dikurangi modal bahan dan pengeluaran lain.');
    await expect(total.getByRole('definition').filter({ hasText: 'Rp 25.000' })).toBeVisible();
    await expect(total.getByRole('definition').filter({ hasText: '2,4' })).toBeVisible();

    // Yang terbesar lebih dulu, dan persennya berjumlah 100.
    await expect(region(page, 'Cara bayar').getByTestId('share-row')).toHaveText([
        /Lewat aplikasi.*Rp 500\.000.*50%.*18 pesanan/, /QRIS kasir.*Rp 325\.000.*32,5%.*14 pesanan/, /Tunai.*Rp 125\.000.*12,5%.*6 pesanan/, /Kasir, tidak tercatat.*Rp 50\.000.*5%.*2 pesanan/,
    ]);
    await expect(region(page, 'Cara bayar')).toContainText('sebelum kasir bisa mencatat cara bayar');
    await expect(region(page, 'Jenis pesanan').getByTestId('share-row')).toHaveText([/Makan di Tempat.*Rp 700\.000.*70%.*26 pesanan/, /Takeaway.*Rp 300\.000.*30%.*14 pesanan/]);

    // Ramai berarti banyak pesanan, bukan banyak uang. Jam sepi di antaranya tetap ada.
    const hours = region(page, 'Jam paling ramai');
    await expect(hours.getByTestId('peak-hour')).toHaveText('12.00');
    await expect(hours).toContainText('22 pesanan');
    await expect(hours.getByRole('listitem')).toHaveText([/10\.00.*4 pesanan.*Rp 100\.000/, /11\.00.*0 pesanan/, /12\.00.*22 pesanan/, /13\.00.*0 pesanan/, /14\.00.*0 pesanan/, /15\.00.*14 pesanan/]);

    const lost = region(page, 'Pesanan yang tidak jadi');
    await expect(lost).toContainText('50 pesanan');
    await expect(lost.getByRole('definition')).toHaveText([/2.*4%/, /8.*16%/]);

    await expect(page.getByRole('main')).not.toContainText(/untung|laba|profit/i);
    // Tab lain belum dibuka, jadi datanya belum diminta.
    expect(reportsAsked(asked)).toEqual(['revenue', 'sales']);
    expect(asked.filter((request) => request.report === 'sales')).toEqual([{ report: 'sales', ...DATES, branch: undefined }]);
});

test('pendapatan: penjelasan "tidak tercatat" hanya muncul kalau memang ada', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page, { sales: { ...sales, payments: sales.payments.slice(0, 3) } });
    await page.goto('/admin');
    await expect(region(page, 'Cara bayar').getByTestId('share-row')).toHaveCount(3);
    await expect(page.getByText('tidak tercatat')).toHaveCount(0);
    await expect(page.getByText('sebelum kasir bisa mencatat')).toHaveCount(0);
});

test('refund: pendapatan bersih, rincian harian, dan lewat apa uangnya kembali', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page, {
        revenue: { summary: { total_revenue: 1_000_000, total_refund: 50_000, total_orders: 40 }, series: [{ label: '2026-12-12', revenue: 1_000_000, refund: 20_000, orders: 40 }, { label: '2026-12-19', revenue: 0, refund: 30_000, orders: 0 }] },
        sales: { ...sales, refunds: { total: 50_000, count: 3, methods: [{ method: 'cash', total: 20_000, count: 1 }, { method: 'transfer', total: 30_000, count: 2 }] } },
    });
    await page.goto(`/admin?${DATES_QUERY}`);
    const total = region(page, 'Pendapatan');
    await expect(total.getByTestId('total-revenue')).toHaveText('Rp 950.000');
    await expect(total).toContainText('Penjualan Rp 1.000.000 dikurangi refund Rp 50.000');
    await expect(total).toContainText('Grafik ini penjualan sebelum dikurangi refund.');
    // Rata-rata per pesanan tetap dari penjualannya.
    await expect(total.getByRole('definition').filter({ hasText: 'Rp 25.000' })).toBeVisible();

    await expect(region(page, 'Refund')).toContainText('3 refund');
    await expect(region(page, 'Refund').getByTestId('share-row')).toHaveText([/Transfer.*Rp 30\.000.*60%.*2 refund/, /Tunai.*Rp 20\.000.*40%.*1 refund/]);

    // Refund di hari tanpa penjualan membuat hari itu minus.
    await page.getByRole('button', { name: /Tampilkan semua/ }).last().click();
    const rows = region(page, 'Rincian harian').getByTestId('revenue-row');
    await expect(rows.filter({ hasText: '19 Des' })).toContainText(/-Rp 30\.000.*Refund Rp 30\.000/);
    await expect(rows.filter({ hasText: '12 Des' })).toContainText(/Rp 980\.000.*Refund Rp 20\.000/);
    await expect(rows.filter({ hasText: '15 Des' })).not.toContainText('Refund');
});

test('refund: periode yang isinya hanya refund tetap terbaca', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page, {
        revenue: { summary: { total_revenue: 0, total_refund: 20_000, total_orders: 0 }, series: [{ label: '2026-12-20', revenue: 0, refund: 20_000, orders: 0 }] },
        sales: { summary: { total_sales: 0, total_orders: 0, average_order: 0, items_per_order: 0 }, closed: { created: 0, cancelled: 0, expired: 0 }, payments: [], order_types: [], hours: [], refunds: { total: 20_000, count: 1, methods: [{ method: 'cash', total: 20_000, count: 1 }] } },
    });
    await page.goto(`/admin?${DATES_QUERY}`);
    await expect(page.getByTestId('total-revenue')).toHaveText('-Rp 20.000');
    await expect(page.getByText('Tidak ada penjualan pada periode ini, hanya refund.')).toBeVisible();
    await expect(page.getByText('Belum ada data pada periode ini.')).toHaveCount(0);
    await expect(region(page, 'Refund')).toContainText('Tunai');
    await expect(region(page, 'Rincian harian').getByTestId('revenue-row').first()).toContainText('-Rp 20.000');
});

test('tanpa refund, tidak ada bagian refund', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page);
    await page.goto(`/admin?${DATES_QUERY}`);
    await expect(region(page, 'Cara bayar')).toBeVisible();
    await expect(region(page, 'Rincian harian')).toBeVisible();
    await expect(region(page, 'Refund')).toHaveCount(0);
    await expect(page.getByText('dikurangi refund')).toHaveCount(0);
});

test('Super Admin: pendapatan per cabang sudah dikurangi refund', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    const report = (total_revenue: number, total_refund: number) => ok({ summary: { total_revenue, total_refund, total_orders: 10 }, series: [{ label: '2026-12-12', revenue: total_revenue, refund: total_refund, orders: 10 }] });
    await serve(page, { revenue: (route: Route) => route.fulfill({ '01': report(300_000, 0), '02': report(400_000, 150_000) }[route.request().headers()['x-branch']] ?? report(700_000, 150_000)) });
    await page.goto(`/admin?${DATES_QUERY}`);
    await expect(page.getByTestId('total-revenue')).toHaveText('Rp 550.000');
    // Yang bersihnya lebih besar lebih dulu.
    await expect(page.getByTestId('branch-revenue')).toHaveText([/Pusat.*Rp 300\.000/, /Dago.*Rp 250\.000.*Refund Rp 150\.000/]);
    await expect(region(page, 'Pendapatan per cabang')).toContainText(/Semua cabang.*Rp 550\.000/);
});

test('pendapatan: satu bagian gagal, bagian lain tetap tampil', async ({ page }) => {
    await seed(page, 'admin');
    let isUp = false;
    await serve(page, { sales: (route: Route) => route.fulfill(isUp ? ok(sales) : fail(500, 'SERVER_ERROR')) });
    await page.goto(`/admin?${DATES_QUERY}`);
    await expect(page.getByTestId('total-revenue')).toHaveText('Rp 1.000.000');
    await expect(page.getByText('Rincian penjualan gagal dimuat.')).toBeVisible();
    await expect(region(page, 'Rincian harian')).toBeVisible();
    isUp = true;
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await expect(region(page, 'Cara bayar')).toBeVisible();
    await expect(page.getByText('Rincian penjualan gagal dimuat.')).toHaveCount(0);
});

test('pendapatan: total gagal, rincian lain tetap tampil', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page, { revenue: (route: Route) => route.fulfill(fail(500, 'SERVER_ERROR')) });
    await page.goto('/admin');
    await expect(region(page, 'Cara bayar')).toBeVisible();
    await expect(page.getByText('Pendapatan gagal dimuat.')).toBeVisible();
    await expect(page.getByTestId('total-revenue')).toHaveCount(0);
});

test('pendapatan: tanpa penjualan, pesanan yang tidak jadi tetap terlihat', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page, {
        revenue: { summary: { total_revenue: 0, total_refund: 0, total_orders: 0 }, series: [] },
        sales: { summary: { total_sales: 0, total_orders: 0, average_order: 0, items_per_order: 0 }, closed: { created: 3, cancelled: 0, expired: 3 }, payments: [], order_types: [], hours: [], refunds: { total: 0, count: 0, methods: [] } },
    });
    await page.goto('/admin');
    await expect(page.getByText('Belum ada data pada periode ini.')).toBeVisible();
    await expect(region(page, 'Pesanan yang tidak jadi').getByRole('definition').last()).toHaveText(/3.*100%/);
    for (const name of ['Cara bayar', 'Jenis pesanan', 'Jam paling ramai']) await expect(region(page, name)).toHaveCount(0);
});

test('tab dan tanggal ada di alamat: tahan muat ulang dan tombol kembali', async ({ page }) => {
    await seed(page, 'admin');
    const asked = await serve(page);
    await page.goto('/admin');
    await page.getByRole('button', { name: '7 hari' }).click();
    await tab(page, 'Menu').click();
    await expect(page.getByTestId('menu-row')).toHaveCount(3);
    expect(asked.filter((request) => request.report === 'menus')).toEqual([{ report: 'menus', from: daysAgo(6), to: todayText(), branch: undefined }]);
    expect(reportsAsked(asked)).toEqual(['menus', 'revenue', 'sales']);

    await page.reload();
    await expect(tab(page, 'Menu')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: '7 hari' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('menu-row')).toHaveCount(3);

    await tab(page, 'Dapur').click();
    await expect(page.getByTestId('cooking-time')).toBeVisible();
    await tab(page, 'Stok').click();
    await expect(page.getByTestId('stock-row').first()).toBeVisible();
    for (const report of ['kitchen', 'stocks']) expect(asked.filter((request) => request.report === report)).toEqual([{ report, from: daysAgo(6), to: todayText(), branch: undefined }]);

    await page.goBack();
    await expect(tab(page, 'Dapur')).toHaveAttribute('aria-selected', 'true');
    await page.goBack();
    await expect(tab(page, 'Menu')).toHaveAttribute('aria-selected', 'true');
    await page.goBack();
    await expect(tab(page, 'Pendapatan')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: '7 hari' })).toHaveAttribute('aria-pressed', 'true');
    await page.goBack();
    await expect(page.getByRole('button', { name: '30 hari' })).toHaveAttribute('aria-pressed', 'true');
});

test('tanggal pilihan sendiri berlaku di semua tab dan ikut tersimpan', async ({ page }) => {
    await seed(page, 'admin');
    const asked = await serve(page);
    await page.goto('/admin?tab=stok');
    await expect(page.getByTestId('stock-row').first()).toBeVisible();
    await page.getByRole('button', { name: 'Pilih tanggal' }).click();
    // Diisi dengan rentang yang sedang tampil.
    await expect(page.getByLabel('Dari')).toHaveValue(daysAgo(29));
    await page.getByLabel('Dari').fill(DATES.from);
    await page.getByLabel('Sampai').fill(DATES.to);
    await expect.poll(() => asked.at(-1)).toEqual({ report: 'stocks', ...DATES, branch: undefined });
    // Kelompok harian, mingguan, bulanan hanya dipakai di Pendapatan.
    await expect(page.getByLabel('Kelompokkan')).toHaveCount(0);

    await tab(page, 'Pendapatan').click();
    await page.getByLabel('Kelompokkan').selectOption({ label: 'Mingguan' });
    await expect(region(page, 'Rincian mingguan')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Dari')).toHaveValue(DATES.from);
    await expect(page.getByLabel('Sampai')).toHaveValue(DATES.to);
    await expect(region(page, 'Rincian mingguan')).toBeVisible();
    await expect.poll(() => asked.at(-1)!.to).toMatch(/2026-12-20|2026-11-30/);
});

test('mengetik tanggal angka demi angka tidak terganggu', async ({ page }) => {
    await seed(page, 'admin');
    const asked = await serve(page);
    await page.goto(`/admin?tab=menu&${DATES_QUERY}`);
    await expect(page.getByTestId('menu-row')).toHaveCount(3);
    await page.getByLabel('Dari').click({ position: { x: 20, y: 20 } });
    await page.keyboard.type('11052026', { delay: 40 });
    await expect(page.getByLabel('Dari')).toHaveValue('2026-11-05');
    await expect.poll(() => asked.at(-1)).toEqual({ report: 'menus', from: '2026-11-05', to: DATES.to, branch: undefined });
    // Tahun yang belum selesai diketik terlalu jauh, jadi tidak diminta.
    expect(asked.every((request) => request.from >= '2026')).toBe(true);
});

test('alamat yang ngawur tidak merusak halaman', async ({ page }) => {
    await seed(page, 'admin');
    const asked = await serve(page);
    await page.goto('/admin?tab=apa&from=2026-02-30&to=besok');
    await expect(tab(page, 'Pendapatan')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Isi tanggal awal dan akhir.')).toBeVisible();
    await page.goto('/admin?from=2026-12-20&to=2026-12-01');
    await expect(page.getByText('Isi tanggal awal dan akhir.')).toBeVisible();
    await page.goto('/admin?from=2020-01-01&to=2026-12-01');
    await expect(page.getByText('Rentang paling panjang 366 hari.')).toBeVisible();
    expect(asked).toEqual([]);
    await page.goto('/admin?range=ngawur');
    await expect(page.getByRole('button', { name: '30 hari' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('total-revenue')).toBeVisible();
});

test('Super Admin: cabang ikut dikirim, tab dan tanggal tetap saat cabang diganti', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    const asked = await serve(page);
    await page.goto(`/admin?tab=stok&${DATES_QUERY}`);
    await expect(page.getByTestId('stock-row').first()).toContainText('Habis 12 dari 20 kali diisi');
    await expect(page.getByText('Stok tiap cabang dihitung sendiri')).toBeVisible();
    expect(asked).toEqual([{ report: 'stocks', ...DATES, branch: undefined }]);

    await page.getByRole('combobox', { name: 'Cabang' }).selectOption('02');
    await expect(page.getByTestId('stock-row').first()).toContainText('Habis 12 dari 20 hari');
    await expect(page.getByText('Stok tiap cabang dihitung sendiri')).toHaveCount(0);
    expect(asked.at(-1)).toEqual({ report: 'stocks', ...DATES, branch: '02' });
    await tab(page, 'Dapur').click();
    await expect(page.getByTestId('cooking-time')).toBeVisible();
    expect(asked.at(-1)).toEqual({ report: 'kitchen', ...DATES, branch: '02' });
});

test('menu: urut jumlah atau penjualan, bagiannya, kategori, dan add-on', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page);
    await page.goto('/admin?tab=menu');
    const rows = page.getByTestId('menu-row');
    await expect(rows).toHaveText([/Es Teh.*60%.*60.*Rp 300\.000/, /Nasi Goreng.*30%.*30.*Rp 600\.000/, /Kerupuk.*10%.*10.*Rp 100\.000/]);
    await expect(page.getByRole('row', { name: /Semua menu/ })).toContainText(/100.*Rp 1\.000\.000/);
    await expect(page.getByText('Penjualan menu sudah termasuk add-on-nya dan belum dikurangi refund.')).toBeVisible();

    await page.getByRole('button', { name: 'Penjualan', exact: true }).click();
    await expect(rows).toHaveText([/Nasi Goreng.*60%/, /Es Teh.*30%/, /Kerupuk.*10%/]);
    await expect(page.getByRole('button', { name: 'Penjualan', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await expect(region(page, 'Kategori').getByTestId('share-row')).toHaveText([/Makanan.*Rp 600\.000.*60%/, /Minuman.*Rp 300\.000.*30%/, /Tanpa kategori.*Rp 100\.000.*10%/]);
    const addons = region(page, 'Add-on favorit');
    await expect(addons.getByTestId('addon-row')).toHaveText([/Telur.*Topping.*12.*Rp 60\.000/, /Sedikit.*Es.*9.*Rp 0/]);
    await expect(addons).toContainText('Sudah termasuk di penjualan menu');
});

test('menu: sepuluh teratas dulu, sisanya lewat tombol', async ({ page }) => {
    await seed(page, 'admin');
    const many = Array.from({ length: 23 }, (_unused, index) => ({ menu_id: index + 1, name: `Menu ${index + 1}`, category: 'Makanan', qty: 23 - index, sales: 10_000 }));
    await serve(page, { menus: { total_sales: 230_000, menus: many, categories: [{ name: 'Makanan', qty: 276, sales: 230_000 }], addons: [] } });
    await page.goto('/admin?tab=menu');
    await expect(page.getByTestId('menu-row')).toHaveCount(10);
    await expect(page.getByRole('row', { name: /Semua menu/ })).toContainText('276');
    await expect(region(page, 'Add-on favorit')).toHaveCount(0);
    await page.getByRole('button', { name: 'Tampilkan semua (23)' }).click();
    await expect(page.getByTestId('menu-row')).toHaveCount(23);
});

test('dapur: waktu biasa, yang lama, dan jam paling lama dalam kata biasa', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page);
    await page.goto('/admin?tab=dapur');
    await expect(page.getByTestId('cooking-time')).toHaveText('12 menit');
    // Dibulatkan ke atas, supaya "selesai dalam" tetap benar.
    await expect(region(page, 'Waktu masak')).toContainText('9 dari 10 pesanan selesai dalam 22 menit atau kurang');
    await expect(region(page, 'Waktu masak')).toContainText('214 pesanan');
    const hours = region(page, 'Jam masak paling lama');
    await expect(hours.getByTestId('peak-hour')).toHaveText('19.00');
    await expect(hours).toContainText('Biasanya 18 menit, dari 23 pesanan');
    await expect(hours.getByRole('listitem').filter({ hasText: '13.00' })).toContainText('kurang dari 1 menit');
    await expect(hours.getByRole('listitem').filter({ hasText: '12.00' })).toContainText('tidak ada pesanan');
    await expect(page.getByRole('main')).not.toContainText(/median|persentil/i);
    await expect(page.getByRole('button', { name: /Unduh/ })).toHaveCount(0);
});

test('stok: sering habis, banyak sisa, dan hari ini belum dihitung', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page);
    await page.goto('/admin?tab=stok');
    const rows = page.getByTestId('stock-row');
    // Yang tidak pernah habis tidak ikut di daftar "sering habis".
    await expect(rows).toHaveText([/Ayam Geprek.*Habis 12 dari 20 hari.*400.*396.*4/, /Soto.*Habis 1 dari 18 hari.*180.*120.*60/]);
    await expect(page.getByText('Hari ini belum dihitung')).toBeVisible();
    await expect(page.getByText('mode darurat')).toHaveCount(0);
    await page.getByRole('button', { name: 'Banyak sisa' }).click();
    await expect(rows).toHaveText([/Es Teh.*Sisa 15% dari stok.*1\.000.*850.*150/, /Soto.*Sisa 33,3% dari stok/, /Ayam Geprek.*Sisa 1% dari stok/]);
});

test('stok: terjual melebihi stok dijelaskan', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page, { stocks: { days: 1, menus: [{ menu_id: 1, name: 'Soto', days: 1, prepared: 10, sold: 12, sold_out_days: 1, left_over: 0 }] } });
    await page.goto('/admin?tab=stok');
    await expect(page.getByText('Terjual bisa melebihi stok karena pesanan mode darurat.')).toBeVisible();
    await page.getByRole('button', { name: 'Banyak sisa' }).click();
    await expect(page.getByText('Tidak ada stok yang tersisa')).toBeVisible();
});

test('keadaan kosong tiap tab menjelaskan sebabnya', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page, {
        menus: { total_sales: 0, menus: [], categories: [], addons: [] },
        kitchen: { orders: 0, median_minutes: null, slow_minutes: null, hours: [] },
        stocks: { days: 0, menus: [] },
    });
    await page.goto(`/admin?tab=menu&${DATES_QUERY}`);
    await expect(page.getByText('Belum ada menu yang terjual di rentang ini.')).toBeVisible();
    await tab(page, 'Dapur').click();
    await expect(page.getByText('Belum ada pesanan yang selesai dimasak di rentang ini.')).toBeVisible();
    await tab(page, 'Stok').click();
    await expect(page.getByText('Belum ada stok yang diisi di rentang ini.')).toBeVisible();
    await page.goto(`/admin?tab=stok&from=${todayText()}&to=${todayText()}`);
    await expect(page.getByText('Pilih rentang yang mencakup kemarin atau sebelumnya.')).toBeVisible();
});

for (const [name, report] of [['Menu', 'menus'], ['Dapur', 'kitchen'], ['Stok', 'stocks']] as const)
    test(`${name}: gagal dimuat bisa dicoba lagi, tab lain tetap jalan`, async ({ page }) => {
        await seed(page, 'admin');
        let isUp = false;
        await serve(page, { [report]: (route: Route) => route.fulfill(isUp ? ok(REPLIES[report]) : fail(500, 'SERVER_ERROR')) });
        await page.goto(`/admin?tab=${name.toLowerCase()}`);
        await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
        await tab(page, 'Pendapatan').click();
        await expect(page.getByTestId('total-revenue')).toBeVisible();
        await tab(page, name).click();
        isUp = true;
        // Bisa sudah tersambung sendiri, karena tab yang dibuka lagi meminta ulang.
        await page.getByRole('button', { name: 'Perbarui laporan' }).click();
        await expect(page.getByTestId(TABS[name]).first()).toBeVisible();
    });

const csv = (route: Route, name: string) => route.fulfill({
    status: 200, contentType: 'text/csv; charset=UTF-8', body: '\uFEFFKode;Total\r\nPSD-1;45000\r\n',
    headers: { 'Content-Disposition': `attachment; filename=${name}`, 'Access-Control-Expose-Headers': 'Content-Disposition, Retry-After' },
});

for (const [name, type, button, fileName] of [['pendapatan', 'transactions', 'Unduh transaksi', 'transaksi'], ['menu', 'menus', 'Unduh menu', 'menu'], ['stok', 'stocks', 'Unduh stok', 'stok']])
    test(`unduh ${name}: tanggal, cabang, dan nama file`, async ({ page }) => {
        await seed(page, 'super_admin');
        await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
        const sent: object[] = [];
        await serve(page, {
            export: (route: Route) => {
                const { authorization, 'x-branch': branch } = route.request().headers();
                sent.push({ ...Object.fromEntries(new URL(route.request().url()).searchParams), authorization, branch });
                return csv(route, `${fileName}_2026-12-01_2026-12-20.csv`);
            },
        });
        await page.goto(`/admin?tab=${name}&${DATES_QUERY}`);
        await page.getByRole('combobox', { name: 'Cabang' }).selectOption('02');
        await expect(page.getByText('bisa dibuka di Excel')).toBeVisible();
        const waiting = page.waitForEvent('download');
        await page.getByRole('button', { name: button }).click();
        const download = await waiting;
        expect(download.suggestedFilename()).toBe(`${fileName}_2026-12-01_2026-12-20.csv`);
        const chunks: Buffer[] = [];
        for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
        // Tanda di awal file harus utuh, dari situ Excel tahu hurufnya UTF-8.
        expect(Buffer.concat(chunks).toString('utf8')).toBe('\uFEFFKode;Total\r\nPSD-1;45000\r\n');
        expect(sent).toEqual([{ type, ...DATES, authorization: 'Bearer t', branch: '02' }]);
        await expect(page.getByRole('button', { name: button })).toBeEnabled();
    });

test('unduh: terlalu sering, gagal, lalu berhasil', async ({ page }) => {
    await seed(page, 'admin');
    let answer: (route: Route) => unknown = (route) => route.fulfill({ ...fail(429, 'TOO_MANY_ATTEMPTS', { retry_after: 45 }), headers: { 'Retry-After': '45' } });
    const release: (() => void)[] = [];
    await serve(page, { export: (route: Route) => answer(route) });
    await page.goto('/admin?tab=menu');
    const button = page.getByRole('button', { name: 'Unduh menu' });
    const message = page.getByRole('tabpanel').getByRole('alert');
    await button.click();
    await expect(message).toHaveText('Terlalu sering mengunduh. Coba lagi dalam 45 detik.');

    answer = (route) => route.abort();
    await button.click();
    await expect(message).toHaveText('Gagal mengunduh. Tidak bisa terhubung ke server.');

    // Halaman error dari perantara bukan JSON.
    answer = (route) => route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad gateway</h1>' });
    await button.click();
    await expect(message).toHaveText('Gagal mengunduh. Tidak bisa terhubung ke server.');

    answer = async (route) => {
        await new Promise<void>((resolve) => release.push(resolve));
        return csv(route, 'menu.csv');
    };
    const waiting = page.waitForEvent('download');
    await button.click();
    await expect(page.getByRole('button', { name: 'Mengunduh...' })).toBeDisabled();
    await expect(message).toHaveCount(0);
    await expect.poll(() => release.length).toBe(1);
    release[0]();
    expect((await waiting).suggestedFilename()).toBe('menu.csv');
    await expect(button).toBeEnabled();
    expect(release).toHaveLength(1);
});

test('dari Pendapatan ke Transaksi dengan tanggal yang sama', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page);
    const queries: Record<string, string>[] = [];
    await page.route(`${API}/internal/transactions?**`, (route) => {
        queries.push(Object.fromEntries(new URL(route.request().url()).searchParams));
        return route.fulfill({ json: { data: [], summary: { total_sales: 0, total_orders: 0 }, meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } } });
    });
    await page.goto(`/admin?${DATES_QUERY}`);
    await page.getByRole('link', { name: 'Lihat transaksi' }).click();
    await expect(page.getByRole('heading', { name: 'Transaksi' })).toBeVisible();
    await expect(page.getByLabel('Dari')).toHaveValue(DATES.from);
    await expect(page.getByLabel('Sampai')).toHaveValue(DATES.to);
    expect(queries).toEqual([{ ...DATES, status: 'paid', page: '1', per_page: '20' }]);
    await page.goBack();
    await expect(page.getByLabel('Dari')).toHaveValue(DATES.from);

    // Tanggal di alamat yang tidak masuk akal diabaikan.
    for (const query of ['from=2026-02-30&to=2026-03-01', 'from=2026-12-20&to=2026-12-01', 'from=2020-01-01&to=2026-12-01', 'from=2026-12-01']) {
        await page.goto(`/admin/transaksi?${query}`);
        await expect(page.getByLabel('Dari')).toHaveValue(todayText());
        await expect(page.getByLabel('Sampai')).toHaveValue(todayText());
    }
});

test('kasir dan dapur tidak bisa membuka laporan', async ({ page }) => {
    await seed(page, 'kasir');
    const asked = await serve(page);
    await page.goto(`/admin?tab=menu&${DATES_QUERY}`);
    await expect(page).toHaveURL(/\/kasir$/);
    await expect(page.getByRole('tab')).toHaveCount(0);
    expect(asked).toEqual([]);
});

test('tab bisa dipakai lewat keyboard', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page);
    await page.goto('/admin');
    await tab(page, 'Pendapatan').focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Menu')).toBeFocused();
    await expect(page.getByRole('tabpanel', { name: 'Menu' })).toBeVisible();
    await page.keyboard.press('End');
    await expect(tab(page, 'Stok')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Pendapatan')).toBeFocused();
    await expect(tab(page, 'Pendapatan')).toHaveAttribute('aria-selected', 'true');
});

test('grafik jam: sentuh batangnya untuk melihat angkanya', async ({ page }) => {
    await seed(page, 'admin');
    await serve(page);
    await page.goto('/admin');
    const chart = region(page, 'Jam paling ramai').getByRole('list');
    await chart.scrollIntoViewIfNeeded();
    const box = (await chart.boundingBox())!;
    await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2);
    await expect(page.getByTestId('hour-detail')).toHaveText(/15\.00.*14 pesanan.*Rp 500\.000/);
    await page.mouse.move(0, 0);
    await expect(page.getByTestId('hour-detail')).toHaveCount(0);
});

test('HP 360 px: semua tab muat tanpa geser ke samping', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page, 'admin');
    await serve(page, {
        menus: { ...menus, menus: [{ menu_id: 1, name: 'Nasi Goreng Seafood Pedas Ikan Asin Pete Jengkol', category: 'Makanan berat pilihan keluarga', qty: 12_345, sales: 1_234_567_000 }, ...menus.menus.slice(1)] },
        stocks: { ...stocks, menus: [{ menu_id: 1, name: 'Nasi Goreng Seafood Pedas Ikan Asin Pete Jengkol', days: 366, prepared: 123_456, sold: 123_400, sold_out_days: 300, left_over: 56 }] },
    });
    await page.goto('/admin');
    for (const [name, marker] of Object.entries(TABS)) {
        await tab(page, name).click();
        await expect(page.getByTestId(marker).first()).toBeVisible();
        expect(await fits(tab(page, name))).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name).toBe(true);
        for (const button of await page.getByRole('tabpanel').getByRole('button').all()) expect(await fits(button), name).toBe(true);
    }
});

test('log: unduhan laporan tampil dalam kata biasa', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/activity-logs**`, (route) => route.fulfill({
        json: {
            data: [{ id: 1, employee: { name: 'Sari', employee_code: '012601' }, role: 'admin', action: 'export_report', target: 'transactions', detail: DATES, created_at: new Date().toISOString() }],
            meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 },
        },
    }));
    await page.goto('/admin/log');
    const row = page.getByRole('row').filter({ hasText: 'Sari' });
    await expect(row).toContainText('Unduh laporan');
    await expect(row).toContainText('Transaksi');
    await expect(row).toContainText('1 Des – 20 Des 2026');
    await expect(row).not.toContainText(/transactions|from|2026-12/);
});
