import { expect, test, type Page } from '@playwright/test';
import { API, branches, employee, fail, ok, seed } from './helpers';

type Row = ReturnType<typeof managed>;
const managed = (id: string, name: string, role: 'kasir' | 'dapur' | 'admin', extra: object = {}) => ({
    ...employee(role), id, name, employee_code: `0126${id}`, joined_year: 2026, is_active: true, ...extra,
});

async function mockEmployees(page: Page, list: Row[]) {
    const sentBranches: (string | undefined)[] = [];
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok(branches)));
    await page.route(`${API}/internal/employees`, (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        sentBranches.push(route.request().headers()['x-branch']);
        return route.fulfill(ok(list));
    });
    return sentBranches;
}

const row = (page: Page, name: string) => page.getByTestId('employee-row').filter({ hasText: name });
const storage = (page: Page) => page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));

test('Super Admin: tambah karyawan sampai PIN awal muncul sekali', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void ((window as never as { copied: string }).copied = text) } });
    });
    const list: Row[] = [];
    const sent = await mockEmployees(page, list);
    let attempts = 0;
    await page.route(`${API}/internal/employees`, (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        // branch_id memakai id cabang, bukan kodenya. Tahun kosong tidak dikirim.
        expect(route.request().postDataJSON()).toEqual({ name: 'Ani', role: 'kasir', branch_id: '02B' });
        if (++attempts === 1) return route.fulfill(fail(422, 'VALIDATION_ERROR', { errors: { name: ['Nama karyawan tidak valid.'] } }));
        const created = managed('07', 'Ani', 'kasir', { must_change_pin: true, branch: { id: '02B', code: '02', name: 'Dago' } });
        list.push(created);
        return route.fulfill(ok({ employee: created, initial_pin: '482915' }, 201));
    });

    await page.goto('/admin');
    await page.getByRole('link', { name: 'Karyawan' }).click();
    await expect(page.getByText('Belum ada karyawan di sini')).toBeVisible();
    // Tanpa memilih cabang, daftar tetap dimuat untuk semua cabang.
    expect(sent[0]).toBeUndefined();

    await page.getByRole('button', { name: 'Tambah Karyawan' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nama').fill('Ani');
    await dialog.getByLabel('Peran').selectOption('kasir');
    await dialog.getByLabel('Cabang').selectOption({ label: 'Dago' });
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog.getByLabel('Nama')).toHaveAccessibleDescription('Nama karyawan tidak valid.');
    await dialog.getByRole('button', { name: 'Simpan' }).click();

    await expect(page.getByTestId('issued-code')).toHaveText('012607');
    await expect(page.getByTestId('issued-pin')).toHaveText('482915');
    await expect(dialog).toContainText('hanya muncul sekali');
    await expect(dialog).toContainText('7 hari');
    expect(await storage(page)).not.toContain('482915');

    await dialog.getByRole('button', { name: /Salin/ }).click();
    await expect(dialog.getByText('Tersalin')).toBeVisible();
    expect(await page.evaluate(() => (window as never as { copied: string }).copied)).toBe('Kode karyawan: 012607\nPIN awal: 482915');

    // Salah tekan tidak boleh menghilangkan PIN.
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    await expect(page.getByTestId('issued-pin')).toBeVisible();
    await dialog.getByRole('button', { name: 'Selesai' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('482915')).toHaveCount(0);
    await expect(row(page, 'Ani')).toContainText('Belum ganti PIN');
    await expect(row(page, 'Ani')).toContainText('Dago');
});

test('Super Admin: daftar mengikuti cabang yang dipilih', async ({ page }) => {
    await seed(page, 'super_admin');
    const sent = await mockEmployees(page, [managed('02', 'Budi', 'kasir')]);
    await page.goto('/admin/karyawan');
    await expect(row(page, 'Budi')).toBeVisible();
    await page.getByRole('combobox', { name: 'Cabang' }).selectOption('02');
    await expect.poll(() => sent.at(-1)).toBe('02');
    await page.getByRole('button', { name: 'Tambah Karyawan' }).click();
    await expect(page.getByRole('dialog').getByLabel('Cabang')).toHaveValue('02B');
});

test('Super Admin: nonaktifkan karyawan setelah konfirmasi', async ({ page }) => {
    await seed(page, 'super_admin');
    const list = [managed('02', 'Budi', 'kasir')];
    await mockEmployees(page, list);
    let patches = 0;
    await page.route(`${API}/internal/employees/02`, (route) => {
        patches++;
        expect(route.request().method()).toBe('PATCH');
        expect(route.request().postDataJSON()).toEqual({ is_active: false });
        list[0] = { ...list[0], is_active: false };
        return route.fulfill(ok(list[0]));
    });
    await page.goto('/admin/karyawan');
    await page.getByRole('button', { name: 'Ubah Budi' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('switch', { name: 'Aktif' }).click();

    page.once('dialog', (dialog) => dialog.dismiss());
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog).toBeVisible();
    expect(patches).toBe(0);

    page.once('dialog', (dialog) => {
        expect(dialog.message()).toContain('dikeluarkan dari semua perangkat');
        return dialog.accept();
    });
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, 'Budi')).toContainText('Nonaktif');
    expect(patches).toBe(1);
});

test('Super Admin: ganti nama saja tidak meminta konfirmasi', async ({ page }) => {
    await seed(page, 'super_admin');
    const list = [managed('02', 'Budi', 'kasir')];
    await mockEmployees(page, list);
    let confirms = 0;
    page.on('dialog', (dialog) => {
        confirms++;
        return dialog.accept();
    });
    await page.route(`${API}/internal/employees/02`, (route) => {
        expect(route.request().postDataJSON()).toEqual({ name: 'Budi Santoso' });
        list[0] = { ...list[0], name: 'Budi Santoso' };
        return route.fulfill(ok(list[0]));
    });
    await page.goto('/admin/karyawan');
    await page.getByRole('button', { name: 'Ubah Budi' }).click();
    await page.getByRole('dialog').getByLabel('Nama').fill('Budi Santoso');
    await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
    await expect(row(page, 'Budi Santoso')).toBeVisible();
    expect(confirms).toBe(0);
});

test('Admin: reset PIN kasir, tanpa tombol tambah, ubah, atau reset sesama admin', async ({ page }) => {
    await seed(page, 'admin');
    await mockEmployees(page, [managed('02', 'Budi', 'kasir'), managed('03', 'Citra', 'dapur'), managed('04', 'Dewi', 'admin')]);
    let isForbidden = true;
    await page.route(`${API}/internal/employees/02/reset-pin`, (route) => {
        expect(route.request().method()).toBe('POST');
        if (isForbidden) return route.fulfill(fail(403, 'EMPLOYEE_FORBIDDEN'));
        return route.fulfill(ok({ employee: managed('02', 'Budi', 'kasir', { must_change_pin: true }), initial_pin: '730518' }));
    });
    await page.goto('/admin/karyawan');
    await expect(page.getByTestId('employee-row')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Tambah Karyawan' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Ubah/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Pindah cabang/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Reset PIN Citra' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reset PIN Dewi' })).toHaveCount(0);

    page.on('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Reset PIN Budi' }).click();
    await expect(page.getByRole('alert')).toContainText('Hanya Super Admin');
    await expect(page).toHaveURL(/\/admin\/karyawan$/);

    isForbidden = false;
    await page.getByRole('button', { name: 'Reset PIN Budi' }).click();
    await expect(page.getByTestId('issued-code')).toHaveText('012602');
    await expect(page.getByTestId('issued-pin')).toHaveText('730518');
    expect(await storage(page)).not.toContain('730518');
});

test('Super Admin: pindah cabang menampilkan kode baru', async ({ page }) => {
    await seed(page, 'super_admin');
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void ((window as never as { copied: string }).copied = text) } });
    });
    const list = [managed('02', 'Budi', 'kasir', { branch: { id: '01B', code: '01', name: 'Pusat' } })];
    await mockEmployees(page, list);
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok([...branches, { id: '03B', code: '03', name: 'Lembang', address: null, is_active: false }])));
    let attempts = 0;
    await page.route(`${API}/internal/employees/02`, (route) => {
        expect(route.request().method()).toBe('PATCH');
        expect(route.request().postDataJSON()).toEqual({ branch_id: '02B' });
        if (++attempts === 1) return route.fulfill(fail(422, 'VALIDATION_ERROR', { errors: { branch_id: ['Cabang tujuan sedang nonaktif.'] } }));
        list[0] = { ...list[0], employee_code: '022602', branch: { id: '02B', code: '02', name: 'Dago' } };
        return route.fulfill(ok(list[0]));
    });
    await page.goto('/admin/karyawan');
    await page.getByRole('button', { name: 'Pindah cabang Budi' }).click();
    const dialog = page.getByRole('dialog');

    // Hanya cabang lain yang aktif.
    await expect(dialog.getByLabel('Cabang tujuan').getByRole('option')).toHaveText(['Pilih cabang', 'Dago']);
    await expect(dialog.getByRole('button', { name: 'Pindahkan' })).toBeDisabled();
    await dialog.getByLabel('Cabang tujuan').selectOption({ label: 'Dago' });
    await expect(dialog).toContainText('Budi: Pusat → Dago');
    await expect(dialog).toContainText('dikeluarkan dari semua perangkat');
    await expect(dialog).toContainText('012602 tidak bisa dipakai lagi');
    await expect(dialog).toContainText('penjualan mode offline');

    await dialog.getByRole('button', { name: 'Pindahkan' }).click();
    await expect(dialog.getByLabel('Cabang tujuan')).toHaveAccessibleDescription('Cabang tujuan sedang nonaktif.');
    await dialog.getByRole('button', { name: 'Pindahkan' }).click();

    await expect(page.getByTestId('issued-code')).toHaveText('022602');
    await expect(dialog).toContainText('PIN tetap sama');
    await dialog.getByRole('button', { name: /Salin/ }).click();
    await expect(dialog.getByText('Tersalin')).toBeVisible();
    expect(await page.evaluate(() => (window as never as { copied: string }).copied)).toBe('Kode karyawan: 022602');
    await dialog.getByRole('button', { name: 'Selesai' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, 'Budi')).toContainText('022602');
    await expect(row(page, 'Budi')).toContainText('Dago');
});

test('Super Admin: cabang hanya bisa diganti lewat Pindah cabang', async ({ page }) => {
    await seed(page, 'super_admin');
    await mockEmployees(page, [managed('03', 'Citra', 'dapur', { branch: { id: '01B', code: '01', name: 'Pusat' } })]);
    await page.route(`${API}/internal/branches`, (route) => route.fulfill(ok([branches[0]])));
    await page.goto('/admin/karyawan');
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Ubah Citra' }).click();
    await expect(dialog.getByLabel('Nama')).toHaveValue('Citra');
    await expect(dialog.getByLabel('Cabang')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Batal' }).click();

    await page.getByRole('button', { name: 'Pindah cabang Citra' }).click();
    await expect(dialog).toContainText('Belum ada cabang lain yang aktif');
    await expect(dialog.getByRole('button', { name: 'Pindahkan' })).toHaveCount(0);
});
