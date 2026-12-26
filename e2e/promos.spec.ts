import { expect, test, type Locator, type Page } from '@playwright/test';
import { API, branches, fail, ok, seed } from './helpers';

type Promo = { id: number; title: string; image_url: string; menu_id: number | null; starts_on: string | null; ends_on: string | null; is_active: boolean };
const promo = (id: number, title: string, extra: Partial<Promo> = {}): Promo => ({ id, title, image_url: 'https://foto.supabase.co/promo.svg', menu_id: null, starts_on: null, ends_on: null, is_active: true, ...extra });
const menus = [{ id: 1, name: 'Nasi Goreng', is_active: true }, { id: 2, name: 'Mie Ayam', is_active: false }];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const image = { name: 'promo.png', mimeType: 'image/png', buffer: PNG };
/** Isian teks dari FormData. */
const field = (body: string, name: string) => new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(body)?.[1];

async function openPromos(page: Page, list: Promo[]) {
    await seed(page, 'super_admin');
    await page.route('https://foto.supabase.co/**', (route) =>
        route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${route.request().url().includes('pas') ? 480 : 675}"/>` }),
    );
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await page.route(`${API}/internal/menus**`, (route) => route.fulfill(ok(menus)));
    await page.route(`${API}/internal/promos`, (route) => route.fulfill(ok(list)));
    await page.goto('/admin/promo');
    await expect(page.getByRole('heading', { level: 1, name: 'Promo' })).toBeVisible();
}

test('promo: pemilik membuat promo', async ({ page }) => {
    await openPromos(page, []);
    await expect(page.getByText('Belum ada promo.')).toBeVisible();
    await expect(page.getByText('tidak mengubah harga')).toBeVisible();
    let body = '';
    await page.route(`${API}/internal/promos`, (route) => {
        if (route.request().method() !== 'POST') return route.fulfill(ok(body ? [promo(1, 'Paket Hemat', { menu_id: 1 })] : []));
        body = route.request().postDataBuffer()!.toString('latin1');
        return route.fulfill(ok(promo(1, 'Paket Hemat', { menu_id: 1 }), 201));
    });
    await page.getByRole('button', { name: 'Tambah Promo' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Judul').fill('  Paket Hemat ');
    await dialog.getByLabel('Gambar').setInputFiles(image);
    await expect(dialog.getByRole('img', { name: 'Pratinjau banner' })).toHaveAttribute('src', /^blob:/);
    await dialog.getByLabel('Dibuka saat diketuk').selectOption({ label: 'Nasi Goreng' });
    await dialog.getByLabel('Mulai').fill('2026-12-28');
    await dialog.getByLabel('Selesai').fill('2026-12-31');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog).toHaveCount(0);
    expect(['title', 'menu_id', 'starts_on', 'ends_on', 'is_active', '_method'].map((name) => field(body, name))).toEqual(['Paket Hemat', '1', '2026-12-28', '2026-12-31', '1', undefined]);
    expect(body).toContain('name="image"; filename="promo.png"');
    await expect(page.getByRole('listitem').filter({ hasText: 'Paket Hemat' })).toContainText('Membuka Nasi Goreng');
});

test('promo: ukuran yang disarankan sama dengan bentuk banner di pratinjau dan daftar', async ({ page }) => {
    await openPromos(page, [promo(1, 'Paket Hemat'), promo(2, 'Sudah Pas', { image_url: 'https://foto.supabase.co/pas.svg' })]);
    const fitting = page.getByRole('listitem').filter({ hasText: 'Sudah Pas' }).locator('img');
    await expect(fitting).toHaveCSS('object-fit', 'cover');
    await expect(fitting).toHaveCount(1);
    const expectWholeImage = async (image: Locator) => {
        const box = await image.boundingBox();
        expect(box!.width / box!.height).toBeCloseTo(1200 / 480, 1);
        await expect(image).toHaveCSS('object-fit', 'contain');
    };
    const taller = page.getByRole('listitem').filter({ hasText: 'Paket Hemat' }).locator('img');
    await expect(taller).toHaveCount(2);
    await expectWholeImage(taller.last());
    await page.getByRole('button', { name: 'Tambah Promo' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('1200 × 480 piksel')).toBeVisible();
    await dialog.getByLabel('Gambar').setInputFiles(image);
    await expectWholeImage(dialog.getByRole('img', { name: 'Pratinjau banner' }));
});

test('promo: mengubah tanpa mengganti gambar', async ({ page }) => {
    await openPromos(page, [promo(3, 'Tahun Baru', { menu_id: 2, starts_on: '2026-12-28' })]);
    let body = '';
    await page.route(`${API}/internal/promos/3`, (route) => {
        body = route.request().postDataBuffer()!.toString('latin1');
        return route.fulfill(ok(promo(3, 'Tahun Baru 2027')));
    });
    await page.getByRole('button', { name: 'Ubah Tahun Baru' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Dibuka saat diketuk').locator('option:checked')).toHaveText('Mie Ayam (nonaktif)');
    await dialog.getByLabel('Judul').fill('Tahun Baru 2027');
    await dialog.getByLabel('Dibuka saat diketuk').selectOption({ label: 'Tidak membuka apa-apa' });
    await dialog.getByLabel('Mulai').fill('');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog).toHaveCount(0);
    expect(['_method', 'title', 'menu_id', 'starts_on', 'ends_on'].map((name) => field(body, name))).toEqual(['PATCH', 'Tahun Baru 2027', '', '', '']);
    expect(body).not.toContain('name="image"');
});

test('promo: gambar yang salah ditolak sebelum dikirim, pesan server tampil di isiannya', async ({ page }) => {
    await openPromos(page, []);
    await page.route(`${API}/internal/promos`, (route) =>
        route.request().method() === 'POST' ? route.fulfill(fail(422, 'VALIDATION_ERROR', { errors: { ends_on: ['Tanggal selesai tidak boleh sebelum tanggal mulai.'] } })) : route.fulfill(ok([])),
    );
    await page.getByRole('button', { name: 'Tambah Promo' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Judul').fill('Promo');
    const save = dialog.getByRole('button', { name: 'Simpan' });
    await dialog.getByLabel('Gambar').setInputFiles({ ...image, name: 'promo.gif', mimeType: 'image/gif' });
    await expect(dialog.getByText('Gambar harus JPG, PNG, atau WebP.')).toBeVisible();
    await expect(save).toBeDisabled();
    await dialog.getByLabel('Gambar').setInputFiles({ ...image, buffer: Buffer.alloc(20 * 1024 * 1024 + 1) });
    await expect(dialog.getByText('Ukuran gambar maksimal 20 MB.')).toBeVisible();
    await dialog.getByLabel('Gambar').setInputFiles(image);
    await save.click();
    await expect(dialog.getByText('Tanggal selesai tidak boleh sebelum tanggal mulai.')).toBeVisible();
    await expect(dialog.getByLabel('Selesai')).toHaveAttribute('aria-invalid', 'true');
});

test('promo: status mengikuti tanggal dan sakelar', async ({ page }) => {
    // 27 Desember jam 00.30 di Jakarta, masih tanggal 26 di UTC.
    await page.clock.setFixedTime('2026-12-26T17:30:00Z');
    await openPromos(page, [
        promo(1, 'Selalu'),
        promo(2, 'Terakhir', { ends_on: '2026-12-27' }),
        promo(3, 'Nanti', { starts_on: '2026-12-28', ends_on: '2026-12-31' }),
        promo(4, 'Lewat', { ends_on: '2026-12-26' }),
        promo(5, 'Mati', { is_active: false }),
    ]);
    const status = (title: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) }).getByTestId('promo-status');
    await expect(status('Selalu')).toHaveText('Tampil');
    await expect(status('Terakhir')).toHaveText('Tampil');
    await expect(status('Nanti')).toHaveText('Belum mulai');
    await expect(status('Lewat')).toHaveText('Sudah selesai');
    await expect(status('Mati')).toHaveText('Dimatikan');
    await expect(page.getByText('28 Des – 31 Des 2026')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tambah Promo' })).toBeDisabled();
    await expect(page.getByText('Paling banyak 5 promo')).toBeVisible();
});

test('promo: mengurutkan, dan daftar usang dimuat ulang', async ({ page }) => {
    const list = [promo(1, 'Satu'), promo(2, 'Dua'), promo(3, 'Tiga')];
    await openPromos(page, list);
    const titles = page.getByRole('listitem').getByRole('heading');
    const sent: number[][] = [];
    await page.route(`${API}/internal/promos/order`, (route) => {
        const { ids } = route.request().postDataJSON() as { ids: number[] };
        sent.push(ids);
        if (sent.length === 2) return route.fulfill(fail(409, 'PROMO_LIST_CHANGED', { message: 'Daftar promo sudah berubah. Muat ulang halaman ini.' }));
        return route.fulfill(ok(ids.map((id) => list.find((entry) => entry.id === id))));
    });
    await expect(page.getByRole('button', { name: 'Naikkan Satu' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Turunkan Tiga' })).toBeDisabled();
    await page.getByRole('button', { name: 'Naikkan Tiga' }).click();
    await expect(titles).toHaveText(['Satu', 'Tiga', 'Dua']);
    await page.getByRole('button', { name: 'Turunkan Satu' }).click();
    await expect(page.getByRole('alert')).toContainText('Daftar promo sudah berubah');
    await expect(titles).toHaveText(['Satu', 'Dua', 'Tiga']);
    expect(sent).toEqual([[1, 3, 2], [3, 1, 2]]);
});

test('promo: mematikan dan menghapus', async ({ page }) => {
    let list = [promo(1, 'Satu')];
    await openPromos(page, list);
    await page.route(`${API}/internal/promos`, (route) => route.fulfill(ok(list)));
    await page.route(`${API}/internal/promos/1`, (route) => {
        if (route.request().method() === 'DELETE') {
            list = [];
            return route.fulfill({ status: 204 });
        }
        const body = route.request().postDataBuffer()!.toString('latin1');
        expect([field(body, '_method'), field(body, 'is_active'), field(body, 'title')]).toEqual(['PATCH', '0', undefined]);
        list = [promo(1, 'Satu', { is_active: false })];
        return route.fulfill(ok(list[0]));
    });
    await page.getByRole('switch', { name: 'Aktif Satu' }).click();
    await expect(page.getByTestId('promo-status')).toHaveText('Dimatikan');

    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('button', { name: 'Hapus Satu' }).click();
    await expect(page.getByRole('heading', { name: 'Satu' })).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Hapus Satu' }).click();
    await expect(page.getByText('Belum ada promo.')).toBeVisible();
});

test('promo: admin cabang tidak bisa membukanya', async ({ page }) => {
    await seed(page, 'admin');
    await page.goto('/admin/promo');
    await expect(page).not.toHaveURL(/promo/);
    await expect(page.getByRole('link', { name: 'Promo' })).toHaveCount(0);
});

for (const width of [360, 810, 1024, 1280]) {
    test(`promo: judul terpanjang tetap terbaca di lebar ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await openPromos(page, [promo(1, 'M'.repeat(60), { menu_id: 1, starts_on: '2026-12-28', ends_on: '2027-12-31' })]);
        const title = page.getByRole('listitem').getByRole('heading');
        await expect(title).toBeVisible();
        // Tidak terjepit gambar dan tombol, dan tidak melebarkan halaman.
        expect((await title.boundingBox())!.width).toBeGreaterThan(200);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
}

test('log: perubahan promo ditulis sebagai kalimat', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    const log = (id: number, detail: object) => ({ id, employee: { name: 'Budi', employee_code: null }, role: 'super_admin', branch: null, action: 'update_promo', target: 'promo#1', detail, created_at: '2026-12-26T03:00:00Z' });
    await page.route(`${API}/internal/activity-logs**`, (route) =>
        route.fulfill({ json: { data: [log(1, { change: 'create', title: 'Paket Hemat' }), log(2, { change: 'update', title: 'Paket Hemat', fields: ['image_path', 'ends_on'] }), log(3, { change: 'reorder' })], meta: { current_page: 1, last_page: 1, per_page: 20, total: 3 } } }),
    );
    await page.goto('/admin/log');
    await expect(page.getByText('Ubah promo').first()).toBeVisible();
    for (const text of ['Promo Paket Hemat dibuat', 'Paket Hemat: ubah gambar, tanggal selesai', 'Urutan promo diubah']) await expect(page.getByText(text).first()).toBeAttached();
});
