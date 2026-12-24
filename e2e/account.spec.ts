import { expect, test } from '@playwright/test';
import { API, employee, fail, ok, seed } from './helpers';

const sessions = [
    { id: 1, device: 'Chrome di Android', is_current: true, logged_in_at: '2026-12-20T03:00:00+07:00', last_used_at: '2026-12-23T03:00:00+07:00' },
    { id: 2, device: 'Safari di iPhone', is_current: false, logged_in_at: '2026-12-18T03:00:00+07:00', last_used_at: null },
];

test('Karyawan: ganti PIN sendiri dan keluarkan perangkat lain', async ({ page }) => {
    await seed(page, 'dapur');
    let list = sessions;
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(ok([])));
    await page.route(`${API}/internal/auth/sessions`, (route) => route.fulfill(ok(list)));
    await page.route(`${API}/internal/auth/sessions/2`, (route) => {
        expect(route.request().method()).toBe('DELETE');
        list = [sessions[0]];
        return route.fulfill({ status: 204 });
    });
    let attempt = 0;
    await page.route(`${API}/internal/auth/pin`, (route) => {
        expect(route.request().postDataJSON()).toEqual({ current_pin: '482915', pin: '730518', pin_confirmation: '730518' });
        if (++attempt === 1) return route.fulfill(fail(422, 'PIN_INVALID', { errors: { current_pin: ['PIN lama salah.'] } }));
        if (attempt === 2) return route.fulfill(fail(429, 'TOO_MANY_ATTEMPTS', { retry_after: 120 }));
        return route.fulfill(ok(employee('dapur')));
    });

    await page.goto('/dapur');
    await page.getByRole('link', { name: 'Akun' }).click();
    await expect(page.getByTestId('device-row').filter({ hasText: 'Perangkat ini' }).getByRole('button')).toHaveCount(0);
    page.on('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Keluarkan Safari di iPhone' }).click();
    await expect(page.getByTestId('device-row')).toHaveCount(1);

    await page.getByLabel('PIN sekarang').fill('482915');
    await page.getByLabel('PIN baru', { exact: true }).fill('730518');
    await page.getByLabel('Ulangi PIN baru').fill('730518');
    const save = page.getByRole('button', { name: 'Simpan PIN' });
    await save.click();
    await expect(page.getByLabel('PIN sekarang')).toHaveAccessibleDescription('PIN lama salah.');
    await save.click();
    await expect(page.getByRole('alert')).toContainText('Coba lagi dalam 2 menit');
    await save.click();
    await expect(page.getByText('PIN sudah diganti.')).toBeVisible();
    await expect(page.getByLabel('PIN sekarang')).toHaveValue('');
});

test('Super Admin: ganti password', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/auth/sessions`, (route) => route.fulfill(ok(sessions)));
    await page.route(`${API}/internal/auth/password`, (route) => {
        expect(route.request().postDataJSON()).toEqual({ current_password: 'password1', password: 'rahasia22', password_confirmation: 'rahasia22' });
        return route.fulfill(ok(employee('super_admin')));
    });
    await page.goto('/admin/akun');
    await page.getByLabel('Password sekarang').fill('password1');
    await page.getByLabel('Password baru', { exact: true }).fill('rahasia22');
    await page.getByLabel('Ulangi password baru').fill('rahasia22');
    await page.getByRole('button', { name: 'Simpan password' }).click();
    await expect(page.getByText('Password sudah diganti.')).toBeVisible();
});

test('nama usaha di perangkat mengikuti perubahan pemilik', async ({ page }) => {
    await seed(page, 'dapur');
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(ok([])));
    await page.route(`${API}/internal/auth/me`, (route) => route.fulfill(ok(employee('dapur', { company: { name: 'Kopi Senja', slug: 'pesdul', logo_url: null, primary_color: '#0a5c8a' } }))));
    await page.goto('/dapur');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('pesduls_staff')!).company.name)).toBe('Kopi Senja');
    await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--color-primary-container'))).toBe('#0a5c8a');
});

test('data lama yang terlambat datang tidak membatalkan ganti PIN', async ({ page }) => {
    await seed(page, 'dapur', { must_change_pin: true });
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(`${API}/internal/kitchen/queue`, (route) => route.fulfill(ok([])));
    await page.route(`${API}/internal/auth/me`, async (route) => {
        await held;
        await route.fulfill(ok(employee('dapur', { must_change_pin: true }))).catch(() => {});
    });
    await page.route(`${API}/internal/auth/pin`, (route) => route.fulfill(ok(employee('dapur'))));
    await page.goto('/pin-baru');
    await page.getByLabel('PIN sekarang').fill('482915');
    await page.getByLabel('PIN baru', { exact: true }).fill('730518');
    await page.getByLabel('Ulangi PIN baru').fill('730518');
    await page.getByRole('button', { name: 'Simpan PIN' }).click();
    await expect(page).toHaveURL(/\/dapur$/);
    release();
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/dapur$/);
});

test('daftar usaha baru langsung masuk sebagai pemilik', async ({ page }) => {
    await page.route(`${API}/**`, (route) => route.abort());
    await page.route(`${API}/companies/pesdul`, (route) => route.fulfill(ok({ name: 'Pesdul', slug: 'pesdul', logo_url: null, primary_color: null })));
    let attempt = 0;
    await page.route(`${API}/companies`, (route) => {
        const body = route.request().postDataJSON();
        expect(body).toMatchObject({ company_name: "Kopi Senja's", owner_name: 'Rina', email: 'rina@kopi.test', password: 'rahasia22', password_confirmation: 'rahasia22' });
        if (++attempt === 1) {
            expect(body.slug).toBe('kopi-senjas');
            return route.fulfill(fail(422, 'VALIDATION_ERROR', { errors: { slug: ['Alamat usaha ini sudah dipakai.'] } }));
        }
        expect(body.slug).toBe('kopi-rina');
        const owner = employee('super_admin', { name: 'Rina', company: { name: "Kopi Senja's", slug: 'kopi-rina', logo_url: null, primary_color: null } });
        return route.fulfill(ok({ token: 'baru', employee: owner }, 201));
    });
    await page.goto('/pesdul/login');
    await page.getByRole('button', { name: 'Masuk sebagai pemilik' }).click();
    await page.getByRole('link', { name: 'Daftarkan usaha baru' }).click();
    await page.getByLabel('Nama usaha').fill("Kopi Senja's");
    await page.getByLabel('Nama pemilik').fill('Rina');
    await page.getByLabel('Email').fill('rina@kopi.test');
    await page.getByLabel('Password', { exact: true }).fill('rahasia22');
    await page.getByLabel('Ulangi password').fill('rahasia22');
    await page.getByRole('button', { name: 'Daftar' }).click();
    await expect(page.getByLabel('Alamat usaha')).toHaveAccessibleDescription('Alamat usaha ini sudah dipakai.');
    await page.getByLabel('Alamat usaha').fill('kopi-rina');
    await page.getByRole('button', { name: 'Daftar' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('complementary')).toContainText("Kopi Senja's");
    expect(await page.evaluate(() => localStorage.getItem('pesduls_company'))).toBe('kopi-rina');
});

test('pemilik baru: panel terkunci sampai kode dari email benar', async ({ page }) => {
    await seed(page, 'super_admin', { email_to_verify: 'rina@salah.test' });
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok([])));
    const resent: unknown[] = [];
    await page.route(`${API}/internal/auth/email/code`, (route) => {
        const { email } = route.request().postDataJSON();
        resent.push(email);
        if (!email) return route.fulfill({ ...fail(429, 'TOO_MANY_ATTEMPTS'), headers: { 'Retry-After': '45' } });
        return route.fulfill(ok(employee('super_admin', { email_to_verify: email })));
    });
    const codes: string[] = [];
    await page.route(`${API}/internal/auth/email/verify`, (route) => {
        const { code } = route.request().postDataJSON();
        codes.push(code);
        return route.fulfill(code === '482915' ? ok(employee('super_admin', { email_to_verify: null })) : fail(422, 'CODE_INVALID', { errors: { code: ['Kode salah.'] } }));
    });

    await page.goto('/admin/usaha');
    await expect(page).toHaveURL(/\/verifikasi-email$/);
    await expect(page.getByText('rina@salah.test')).toBeVisible();
    await page.getByRole('button', { name: 'Kirim ulang kode' }).click();
    await expect(page.getByText('Coba lagi dalam 45 detik')).toBeVisible();

    await page.getByRole('button', { name: 'Email salah? Ganti' }).click();
    await page.getByLabel('Email yang benar').fill('rina@kopi.test');
    await page.getByRole('button', { name: 'Simpan dan kirim kode' }).click();
    await expect(page.getByText('rina@kopi.test')).toBeVisible();
    await expect(page.getByText('Kode baru sudah dikirim.')).toBeVisible();
    expect(resent).toEqual([undefined, 'rina@kopi.test']);

    const code = page.getByLabel('Kode verifikasi');
    const submit = page.getByRole('button', { name: 'Verifikasi', exact: true });
    await code.fill('12345');
    await expect(submit).toBeDisabled();
    await code.fill('123 456');
    await submit.click();
    await expect(code).toHaveAccessibleDescription('Kode salah.');
    await code.fill('482915');
    await submit.click();
    await expect(page).toHaveURL(/\/admin$/);
    expect(codes).toEqual(['123456', '482915']);
});
