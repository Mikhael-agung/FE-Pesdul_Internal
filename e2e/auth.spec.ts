import { expect, test, type Page } from '@playwright/test';
import { API, employee, fail, ok, seed } from './helpers';

const emptyBoard = (page: Page) => page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));

// Login lewat formulir tidak memakai seed(), jadi panggilan yang tidak ditiru diblokir di sini.
test.beforeEach(({ page }) => page.route(`${API}/**`, (route) => route.abort()));

async function typeDigits(page: Page, digits: string) {
    for (const digit of digits) await page.getByRole('button', { name: digit, exact: true }).click();
}

async function loginWithPin(page: Page, code: string, pin: string) {
    await typeDigits(page, code);
    await page.getByRole('button', { name: 'Lanjut' }).click();
    await typeDigits(page, pin);
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
}

test('kode dan PIN salah lalu benar → dashboard sesuai role', async ({ page }) => {
    const sent: { body: unknown; company: string }[] = [];
    await page.route(`${API}/internal/auth/pin`, (route) => {
        sent.push({ body: route.request().postDataJSON(), company: route.request().headers()['x-company'] });
        return route.fulfill(sent.length === 1 ? fail(401, 'PIN_INVALID') : ok({ token: 't', employee: employee('kasir') }));
    });
    await emptyBoard(page);
    await page.goto('/pesdul/login');
    await loginWithPin(page, '012602', '1234');
    await expect(page.getByText('Kode karyawan atau PIN salah.')).toBeVisible();

    await typeDigits(page, '482915');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/kasir$/);
    await expect(page.getByText('Sedang dimasak')).toBeVisible();
    expect(sent[1]).toEqual({ body: { employee_code: '012602', pin: '482915' }, company: 'pesdul' });
});

test('pesan PIN salah tidak menggeser keypad', async ({ page }) => {
    await page.route(`${API}/internal/auth/pin`, (route) => route.fulfill(fail(401, 'PIN_INVALID')));
    await page.goto('/pesdul/login');
    const key = page.getByRole('button', { name: '5', exact: true });
    await key.click();
    const before = await key.boundingBox();
    await page.getByRole('button', { name: 'Hapus' }).click();
    await loginWithPin(page, '012602', '1234');
    await expect(page.getByText('Kode karyawan atau PIN salah.')).toBeVisible();
    await expect.poll(async () => (await key.boundingBox())?.y).toBe(before?.y);
});

test('login lewat keyboard', async ({ page }) => {
    let body: unknown;
    await page.route(`${API}/internal/auth/pin`, (route) => {
        body = route.request().postDataJSON();
        return route.fulfill(ok({ token: 't', employee: employee('kasir') }));
    });
    await emptyBoard(page);
    await page.goto('/pesdul/login');
    await expect(page.getByRole('button', { name: 'Lanjut' })).toBeVisible();
    await page.keyboard.type('012602');
    await expect(page.getByTestId('employee-code')).toHaveText('012602');
    await page.keyboard.press('Enter');
    await page.keyboard.type('482915');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/kasir$/);
    expect(body).toEqual({ employee_code: '012602', pin: '482915' });
});

for (const [retryAfter, text] of [['30', /Coba lagi dalam \d+ detik/], ['86400', /Coba lagi dalam 24 jam/]] as const) {
    test(`batas percobaan ${retryAfter} detik → keypad terkunci`, async ({ page }) => {
        await page.route(`${API}/internal/auth/pin`, (route) => route.fulfill({ ...fail(429, 'TOO_MANY_ATTEMPTS'), headers: { 'Retry-After': retryAfter } }));
        await page.goto('/pesdul/login');
        await loginWithPin(page, '012602', '1234');
        await expect(page.getByText(text)).toBeVisible();
        await expect(page.getByRole('button', { name: '1', exact: true })).toBeDisabled();
    });
}

test('Super Admin masuk dengan email', async ({ page }) => {
    let calls = 0;
    await page.route(`${API}/internal/auth/login`, (route) => {
        calls++;
        expect(route.request().postDataJSON()).toEqual({ email: 'admin@pesdul.test', password: 'password' });
        expect(route.request().headers()['x-company']).toBe('warung-budi');
        return route.fulfill(calls === 1 ? fail(401, 'CREDENTIALS_INVALID') : ok({ token: 't', employee: employee('super_admin') }));
    });
    await page.route(`${API}/internal/**`, (route) => (route.request().url().includes('/auth/') ? route.fallback() : route.fulfill(ok([]))));
    await page.goto('/warung-budi/login');
    await page.getByRole('button', { name: 'Masuk sebagai pemilik' }).click();
    await page.getByLabel('Email').fill('admin@pesdul.test');
    await page.getByLabel('Password').fill('password');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page.getByText('Email atau password salah.')).toBeVisible();
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);
});

test('PIN awal wajib diganti dan tidak bisa dilewati', async ({ page }) => {
    let body: unknown;
    await page.route(`${API}/internal/auth/pin`, (route) => {
        if (route.request().method() === 'POST') return route.fulfill(ok({ token: 't', employee: employee('kasir', { must_change_pin: true }) }));
        body = route.request().postDataJSON();
        return route.fulfill(ok(employee('kasir')));
    });
    await emptyBoard(page);
    await page.goto('/pesdul/login');
    await loginWithPin(page, '012602', '482915');
    await expect(page).toHaveURL(/\/pin-baru$/);
    await page.goto('/kasir');
    await expect(page).toHaveURL(/\/pin-baru$/);

    await page.getByLabel('PIN sekarang').fill('482915');
    await page.getByLabel('PIN baru', { exact: true }).fill('730518');
    await page.getByLabel('Ulangi PIN baru').fill('730518');
    await page.getByRole('button', { name: 'Simpan PIN' }).click();
    await expect(page).toHaveURL(/\/kasir$/);
    expect(body).toEqual({ current_pin: '482915', pin: '730518', pin_confirmation: '730518' });
});

test('PIN baru ditolak → alasan dari BE tampil', async ({ page }) => {
    await seed(page, 'dapur', { must_change_pin: true });
    let calls = 0;
    await page.route(`${API}/internal/auth/pin`, (route) => {
        calls++;
        return route.fulfill(calls === 1
            ? fail(422, 'VALIDATION_ERROR', { errors: { pin: ['PIN terlalu mudah ditebak.'] } })
            : fail(422, 'PIN_INVALID'));
    });
    await page.goto('/dapur');
    for (const label of ['PIN sekarang', 'PIN baru', 'Ulangi PIN baru']) await page.getByLabel(label, { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Simpan PIN' }).click();
    await expect(page.getByText('PIN terlalu mudah ditebak.')).toBeVisible();
    await page.getByRole('button', { name: 'Simpan PIN' }).click();
    await expect(page.getByText('PIN sekarang salah.')).toBeVisible();
    await expect(page).toHaveURL(/\/pin-baru$/);
});

test('BE meminta ganti PIN di tengah sesi → /pin-baru', async ({ page }) => {
    await seed(page, 'dapur');
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(fail(403, 'PIN_CHANGE_REQUIRED')));
    await page.goto('/dapur');
    await expect(page).toHaveURL(/\/pin-baru$/);
});

test('tanpa sesi → login usaha terakhir', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/pesdul\/login$/);
    await page.goto('/warung-budi/login');
    await expect(page.getByRole('button', { name: 'Lanjut' })).toBeVisible();
    await page.goto('/pin');
    await expect(page).toHaveURL(/\/warung-budi\/login$/);
});

test('sesi versi lama tanpa data karyawan dianggap belum login', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('pesduls_staff_token', 'lama');
        localStorage.setItem('pesduls_staff_role', 'kasir');
    });
    await page.goto('/kasir');
    await expect(page).toHaveURL(/\/pesdul\/login$/);
});

test('token ditolak di tengah sesi → kembali ke login', async ({ page }) => {
    await seed(page, 'dapur');
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(fail(401, 'EMPLOYEE_INACTIVE')));
    await page.goto('/dapur');
    await expect(page).toHaveURL(/\/pesdul\/login$/);
});

test('role salah → dialihkan ke halamannya', async ({ page }) => {
    await seed(page, 'dapur');
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(ok([])));
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dapur$/);
});

test('ganti usaha: dari daftar perangkat atau dengan mengetik alamatnya', async ({ page }) => {
    const names: Record<string, string> = { pesdul: 'BiCopis', gacoan: 'Gacoan King' };
    await page.route(`${API}/companies/*`, (route) => {
        const slug = route.request().url().split('/').pop()!;
        return route.fulfill(names[slug] ? ok({ name: names[slug], slug, logo_url: null, primary_color: null }) : fail(404, 'COMPANY_NOT_FOUND'));
    });
    await page.goto('/gacoan/login');
    await expect(page.getByText('Gacoan King')).toBeVisible();
    await page.getByRole('link', { name: 'Ganti usaha' }).click();

    // Usaha utama tampil walaupun belum pernah dibuka di perangkat ini.
    await expect(page.getByRole('listitem')).toHaveText([/Gacoan King/, /BiCopis/]);
    const address = page.getByLabel('Usaha lain');
    await address.fill('tidak-ada');
    await page.getByRole('button', { name: 'Lanjut' }).click();
    await expect(page.getByText('Usaha tidak ditemukan. Periksa lagi alamatnya.')).toBeVisible();
    await address.fill('dua kata');
    await expect(page.getByRole('button', { name: 'Lanjut' })).toBeDisabled();
    await address.fill('http://localhost:5174/Pesdul/login');
    await page.getByRole('button', { name: 'Lanjut' }).click();
    await expect(page).toHaveURL(/\/pesdul\/login$/);
    await expect(page.getByText('BiCopis')).toBeVisible();

    await page.getByRole('link', { name: 'Ganti usaha' }).click();
    await expect(page.getByRole('listitem')).toHaveText([/BiCopis/, /Gacoan King/]);
    await page.getByRole('link', { name: 'Gacoan King' }).click();
    await expect(page).toHaveURL(/\/gacoan\/login$/);
    await expect(page.getByRole('banner')).toContainText('Gacoan King');
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/gacoan\/login$/);
});

test('usaha yang sedang login masuk daftar Ganti usaha setelah keluar', async ({ page }) => {
    await seed(page, 'super_admin', { company: { name: 'BiCopis', slug: 'pesdul', logo_url: null, primary_color: null } });
    await page.goto('/admin/usaha');
    await expect(page.getByLabel('Nama usaha')).toBeVisible();
    await page.evaluate(() => ['pesduls_staff', 'pesduls_staff_token'].forEach((key) => localStorage.removeItem(key)));

    await page.goto('/ganti-usaha');
    await expect(page.getByRole('listitem')).toHaveText([/BiCopis/]);
});
