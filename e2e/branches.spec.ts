import { expect, test } from '@playwright/test';
import { API, branches, fail, ok, seed } from './helpers';

test('Super Admin: tambah cabang, lalu nonaktifkan setelah konfirmasi', async ({ page }) => {
    await seed(page, 'super_admin');
    const list = structuredClone(branches) as { id: string; code: string; name: string; address: string | null; is_active: boolean }[];
    await page.route(`${API}/internal/branches`, (route) => {
        if (route.request().method() === 'GET') return route.fulfill(ok(list));
        const body = route.request().postDataJSON();
        if (body.name === 'X') return route.fulfill(fail(422, 'VALIDATION_ERROR', { errors: { name: ['Nama cabang tidak valid.'] } }));
        expect(body).toEqual({ name: 'Buah Batu', address: null });
        list.push({ id: '03B', code: '03', name: 'Buah Batu', address: null, is_active: true });
        return route.fulfill(ok(list[2], 201));
    });
    let hasOrders = true;
    await page.route(`${API}/internal/branches/02B`, (route) => {
        expect(route.request().postDataJSON()).toEqual({ name: 'Dago', address: null, is_active: false });
        if (hasOrders) return route.fulfill(fail(409, 'BRANCH_HAS_ACTIVE_ORDERS'));
        list[1].is_active = false;
        return route.fulfill(ok(list[1]));
    });

    await page.goto('/admin/cabang');
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Tambah Cabang' }).click();
    await dialog.getByLabel('Nama cabang').fill('X');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog.getByLabel('Nama cabang')).toHaveAccessibleDescription('Nama cabang tidak valid.');
    await dialog.getByLabel('Nama cabang').fill('Buah Batu');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByTestId('branch-card').filter({ hasText: 'Buah Batu' })).toContainText('03');
    await expect(page.getByLabel('Cabang').getByRole('option', { name: 'Buah Batu' })).toHaveCount(1);

    page.on('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Ubah Dago' }).click();
    await dialog.getByRole('switch', { name: 'Aktif' }).click();
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Masih ada pesanan hari ini');
    hasOrders = false;
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByTestId('branch-card').filter({ hasText: 'Dago' })).toContainText('Nonaktif');
});

test('Admin: tidak bisa membuka cabang dan profil usaha', async ({ page }) => {
    await seed(page, 'admin');
    for (const path of ['/admin/cabang', '/admin/usaha']) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/admin$/);
    }
    for (const name of ['Cabang', 'Profil Usaha']) await expect(page.getByRole('link', { name })).toHaveCount(0);
});

test('Super Admin: ganti nama, warna, dan logo usaha langsung terpasang', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    let sent = '';
    await page.route(`${API}/internal/company`, (route) => {
        expect(route.request().method()).toBe('POST');
        sent = route.request().postDataBuffer()!.toString('latin1');
        return route.fulfill(ok({ name: 'Kopi Senja', tagline: 'Kopi enak, harga pas', slug: 'pesdul', logo_url: null, primary_color: '#ffd400' }));
    });
    await page.goto('/admin/usaha');
    await page.getByLabel('Nama usaha').fill('Kopi Senja');
    const customer = page.getByRole('region', { name: 'Pratinjau aplikasi pelanggan' });
    await expect(customer).toContainText('Pesan Dulu Bebas Antre');
    await page.getByLabel('Slogan (opsional)').fill(' Kopi enak, harga pas ');
    await expect(customer).toContainText('Kopi enak, harga pas');
    await page.getByLabel('Warna usaha').fill('kuning');
    await expect(page.getByRole('button', { name: 'Simpan' })).toBeDisabled();
    await page.getByLabel('Warna usaha').fill('#FFD400');
    await page.getByLabel('Logo (opsional)').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('png') });
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByText('Tersimpan')).toBeVisible();
    for (const part of ['name="_method"\r\n\r\nPATCH', 'Kopi Senja', 'name="tagline"\r\n\r\nKopi enak, harga pas\r\n', '#ffd400', 'filename="logo.png"']) expect(sent).toContain(part);

    await expect(page.getByRole('complementary')).toContainText('Kopi Senja');
    // Kuning terlalu terang untuk teks putih, jadi teks tombol harus gelap.
    const colors = () => page.getByRole('button', { name: 'Simpan' }).evaluate((element) => [getComputedStyle(element).backgroundColor, getComputedStyle(element).color]);
    await page.mouse.move(0, 0);
    await expect.poll(colors).toEqual(['rgb(255, 212, 0)', 'rgb(26, 33, 38)']);
    await page.reload();
    await expect(page.getByRole('complementary')).toContainText('Kopi Senja');
});

test('Super Admin: slogan hanya dikirim kalau diubah', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    let sent = '';
    await page.route(`${API}/internal/company`, (route) => {
        sent = route.request().postDataBuffer()!.toString('latin1');
        return route.fulfill(ok({ name: 'Kopi Senja', tagline: null, slug: 'pesdul', logo_url: null, primary_color: null }));
    });
    await page.goto('/admin/usaha');
    await page.getByLabel('Nama usaha').fill('Kopi Senja');
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByText('Tersimpan')).toBeVisible();
    expect(sent).toContain('Kopi Senja');
    expect(sent).not.toContain('tagline');
});
