import { expect, test, type Page } from '@playwright/test';
import { fakeCamera } from './camera';
import { API, fail, ok, seed } from './helpers';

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
