import { expect, test, type Page } from '@playwright/test';
import { fakeCamera } from './camera';
import { API, fail, fits, ok, seed } from './helpers';

const CAMERA_FAILED = 'Kamera tidak bisa dibuka. Coba lagi, atau pakai kode manual di bawah.';
const QR_REJECTED = 'QR sudah tidak berlaku atau tidak dikenal.';
const order = {
    code: 'PES-1', customer_name: 'Agung', order_type: 'takeaway', table_number: null, status: 'paid', scanned_at: null, done_at: null, total: 5000,
    payment_method: 'qris', requires_payment: false, amount_due: 0,
    items: [{ menu_id: 1, name: 'Es Teh', qty: 1, unit_price: 5000, spice_level: null, note: null, addons: [], subtotal: 5000 }],
};

async function openScan(page: Page, cameraFailures: number) {
    await seed(page, 'kasir');
    // QR ditolak, kode manual diterima.
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(route.request().postDataJSON().code ? ok(order) : fail(404, 'QR_INVALID')));
    await fakeCamera(page, 'token-pesanan-123', cameraFailures);
    await page.goto('/kasir/scan');
}

test('kamera gagal dibuka → Coba lagi menyalakannya', async ({ page }) => {
    await openScan(page, 2);
    await expect(page.getByText(CAMERA_FAILED)).toBeVisible();
    // Masih gagal: pesannya kembali tampil, bukan layar kosong.
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await expect(page.getByText(CAMERA_FAILED)).toBeVisible();
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await expect(page.getByText(QR_REJECTED)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(CAMERA_FAILED)).toHaveCount(0);
});

test('kamera gagal dibuka → dicoba lagi untuk pesanan berikutnya', async ({ page }) => {
    await openScan(page, 1);
    await expect(page.getByText(CAMERA_FAILED)).toBeVisible();
    await page.getByLabel('Kode manual (cadangan)').fill('PES-1');
    await page.getByRole('button', { name: 'Cari' }).click();
    await expect(page.getByTestId('scan-preview')).toBeVisible();
    await page.getByRole('button', { name: 'Batal' }).click();
    await expect(page.getByText(QR_REJECTED)).toBeVisible({ timeout: 15_000 });
});

const unpaid = (code: string) => ({ ...order, code, status: 'pending_payment', payment_method: 'cashier', requires_payment: true, amount_due: 5000 });

test('uang diterima: cara bayar wajib dipilih dan ikut dikirim, lalu kosong lagi untuk pesanan berikutnya', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(unpaid(route.request().postDataJSON().code))));
    const sent: unknown[] = [];
    await page.route(`${API}/internal/orders/scan`, (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill(ok({ ...order, status: 'cooking', payment_method: 'cashier' }));
    });
    await fakeCamera(page, 'x', 99);
    await page.goto('/kasir/scan?code=PES-1');
    const choice = page.getByRole('radiogroup', { name: 'Uang diterima lewat apa?' });
    const accept = page.getByRole('button', { name: /Uang diterima/ });
    await expect(choice.getByRole('radio')).toHaveCount(3);
    await expect(choice.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(accept).toBeDisabled();
    await expect(accept).toHaveAccessibleDescription(/Pilih Tunai, QRIS, atau Kartu dulu/);
    await expect(page.getByText(/Pilih Tunai, QRIS, atau Kartu dulu/)).toBeVisible();
    for (const name of ['Tunai', 'QRIS', 'Kartu']) {
        const box = await choice.locator('label', { hasText: name }).boundingBox();
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
    }

    // Di HP, tulisan tombolnya tidak boleh terpotong.
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 360, height: 740 });
    for (const button of [accept, page.getByRole('button', { name: 'Batal' })]) expect(await fits(button)).toBe(true);
    await page.setViewportSize(size);

    // Bisa dipilih lewat keyboard, dan masih bisa diganti sebelum dikirim.
    await choice.getByRole('radio', { name: 'Tunai' }).focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await expect(choice.getByRole('radio', { name: 'QRIS' })).toBeChecked();
    await expect(page.getByText(/Pilih Tunai, QRIS, atau Kartu dulu/)).toHaveCount(0);
    await accept.click();
    await expect(page.getByTestId('scan-success')).toBeVisible();
    expect(sent).toEqual([{ code: 'PES-1', payment_received: true, cashier_payment: 'qris' }]);

    await page.getByRole('button', { name: 'Scan lagi' }).click();
    for (const next of ['PES-2', 'PES-3']) {
        await page.getByLabel('Kode manual (cadangan)').fill(next);
        await page.getByRole('button', { name: 'Cari' }).click();
        await expect(page.getByTestId('scan-preview')).toBeVisible();
        await expect(choice.getByRole('radio', { checked: true })).toHaveCount(0);
        await expect(accept).toBeDisabled();
        // Batal setelah memilih: pilihannya tidak terbawa ke pesanan berikutnya.
        await choice.getByRole('radio', { name: 'Kartu' }).check();
        await page.getByRole('button', { name: 'Batal' }).click();
    }
    expect(sent).toHaveLength(1);
});

test('pesanan yang sudah dibayar lewat aplikasi tidak menanyakan cara bayar', async ({ page }) => {
    await seed(page, 'kasir');
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(order)));
    let sent: unknown;
    await page.route(`${API}/internal/orders/scan`, (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill(ok({ ...order, status: 'cooking' }));
    });
    await page.goto('/kasir/scan?code=PES-1');
    await expect(page.getByTestId('scan-preview')).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
    await page.getByRole('button', { name: /Konfirmasi/ }).click();
    await expect(page.getByTestId('scan-success')).toBeVisible();
    expect(sent).toEqual({ code: 'PES-1' });
});
