import { expect, test, type Page } from '@playwright/test';
import { API, employee, ok, seed } from './helpers';
import { BLUETOOTH, cancelShare, fakeBluetooth, fakeShare, printedCount, readPaper, readPrinter, savedPrinter, setPrinter, sharedImages, withoutBluetooth } from './printer';

const CODE = 'PSD-261226-0007';
const branch = { id: '01B', code: '01', name: 'Cabang Pusat', address: 'Jl. Contoh No. 1, Sidoarjo' };
const items = [
    { menu_id: 1, name: 'Es Teh Manis', qty: 2, unit_price: 5000, spice_level: null, note: null, addons: [], subtotal: 10000 },
    {
        menu_id: 2, name: 'Ayam Geprek Sambal Matah Spesial Pesdul', qty: 2, unit_price: 15000, spice_level: 3, note: 'tanpa\ntimun “ya” 🌶️', subtotal: 35000,
        addons: [{ addon_id: 5, group_name: 'Tambahan', name: 'Télur Dadar', price: 2500 }, { addon_id: 6, group_name: 'Nasi', name: 'Nasi Biasa', price: 0 }],
    },
];
const order = (extra: object = {}) => ({
    code: CODE, customer_name: 'Agung', order_type: 'dine_in', table_number: '5', status: 'pending_payment', scanned_at: null, done_at: null, total: 45000,
    payment_method: 'cashier', requires_payment: true, amount_due: 45000, cashier_payment: null, cashier_name: null, paid_at: null, items, ...extra,
});
const accepted = (extra: object = {}) =>
    order({ status: 'cooking', requires_payment: false, amount_due: 0, cashier_payment: 'cash', cashier_name: 'Budi Santoso Wijaya Kusuma', paid_at: '2026-12-23T12:30:00+07:00', ...extra });

/** Pesanan sudah diterima, tombol Cetak struk tampil. */
async function openAccepted(page: Page, result: object = accepted()) {
    await seed(page, 'kasir', { branch });
    // Tanpa ini, jawaban /me mengganti alamat cabang yang tersimpan.
    await page.route(`${API}/internal/auth/me`, (route) => route.fulfill(ok(employee('kasir', { branch }))));
    await page.route(`${API}/internal/orders/lookup`, (route) => route.fulfill(ok(order())));
    await page.route(`${API}/internal/orders/scan`, (route) => route.fulfill(ok(result)));
    await page.goto(`/kasir/scan?code=${CODE}`);
    await page.getByRole('radio', { name: 'Tunai' }).check();
    await page.getByRole('button', { name: /Uang diterima/ }).click();
    await expect(page.getByTestId('scan-success')).toBeVisible();
}
const printButton = (page: Page) => page.getByTestId('scan-success').getByRole('button', { name: 'Cetak struk' });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Printer struk' });
const paper = async (page: Page) => readPaper((await readPrinter(page)).chunks);

test('struk 58 mm lewat Bluetooth: isi lengkap dan angkanya lurus', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await openAccepted(page);
    await printButton(page).click();
    await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();

    const { texts, lines, isCut, starts } = await paper(page);
    expect(texts).toEqual([
        '             PESDUL',
        '          CABANG PUSAT',
        '   JL. CONTOH NO. 1, SIDOARJO',
        '',
        '--------------------------------',
        '23.12.26-12:30/BUDI SANTOSO W/01',
        'PSD-261226-0007   DINE IN/MEJA 5',
        '--------------------------------',
        'ES TEH MANIS  2   5.000   10.000',
        'AYAM GEPREK SAMBAL MATAH SPESIAL',
        'PESDUL        2  15.000   30.000',
        '  + TELUR DADAR',
        '              2   2.500    5.000',
        '  + NASI BIASA',
        '  PEDAS LVL 3',
        '  TANPA TIMUN "YA"',
        '              ------------------',
        '        TOTAL BELANJA :   45.000',
        '              ------------------',
        '        TUNAI (LUNAS) :   45.000',
        '',
        '         TERIMA KASIH!',
    ]);
    expect(lines.find((line) => line.text.includes('TOTAL'))!.isBold).toBe(true);
    expect([isCut, starts]).toEqual([true, 1]);
    // Potongannya kecil: Chrome di Linux tidak memecah kiriman yang lebih besar dari batas sambungan.
    expect(Math.max(...(await readPrinter(page)).chunks.map((chunk) => chunk.length))).toBeLessThanOrEqual(100);
    expect(texts.join()).not.toContain('012602');
});

test('struk 80 mm: kolomnya melebar, isinya sama', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(80));
    await openAccepted(page, accepted({ cashier_payment: 'card' }));
    await printButton(page).click();
    await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();

    const { texts } = await paper(page);
    expect(texts).toContain('-'.repeat(48));
    expect(texts).toContain('ES TEH MANIS                  2   5.000   10.000');
    expect(texts).toContain('                              2  15.000   30.000');
    expect(texts).toContain('  + TELUR DADAR               2   2.500    5.000');
    expect(texts).toContain('                        KARTU (LUNAS) :   45.000');
    expect(Math.max(...texts.map((text) => text.length))).toBe(48);
});

for (const [columns, size] of [[32, 58], [48, 80]] as const)
    test(`teks panjang dan angka besar tidak keluar dari ${columns} kolom`, async ({ page }) => {
        await fakeBluetooth(page, { canRemember: true });
        await savedPrinter(page, BLUETOOTH(size));
        const huge = { ...items[1], name: 'N'.repeat(100), qty: 99, unit_price: 10_000_000, note: 'C'.repeat(200), addons: [{ addon_id: 5, group_name: 'Tambahan', name: 'Keju '.repeat(10), price: 1_000_000 }] };
        await openAccepted(page, accepted({ payment_method: 'va', cashier_payment: null, total: 1_089_000_000, code: 'PES-261223-K7MQ4X', table_number: 'ABCDEFGHIJ', cashier_name: 'A'.repeat(100), items: [huge] }));
        await printButton(page).click();
        await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();

        const { texts } = await paper(page);
        expect(Math.max(...texts.map((text) => text.length))).toBe(columns);
        for (const amount of ['99 10.000.000 990.000.000', '99 1.000.000 99.000.000']) expect(texts.find((text) => text.endsWith(amount))).toHaveLength(columns);
        expect(texts.filter((text) => text.endsWith(' 1.089.000.000'))).toHaveLength(2);
        expect(texts.join('')).toContain('PES-261223-K7MQ4X');
        expect(texts.join('')).toContain('MEJA ABCDEFGHIJ');
        expect(texts.join('')).toContain('VIRTUAL ACCOUNT (LUNAS)');
    });

test('belum ada printer: diarahkan ke pengaturan, dihubungkan, lalu mencetak', async ({ page }) => {
    await fakeBluetooth(page);
    await openAccepted(page);
    await printButton(page).click();
    await expect(settings(page).getByRole('radio', { name: /Printer Bluetooth/ })).toBeChecked();
    const continueButton = settings(page).getByRole('button', { name: 'Cetak struk' });
    await expect(continueButton).toBeDisabled();

    // Daftar perangkat ditutup tanpa memilih: bukan kesalahan.
    await setPrinter(page, { isCancelled: true });
    await settings(page).getByRole('button', { name: 'Hubungkan printer' }).click();
    await expect.poll(async () => (await readPrinter(page)).requests.length).toBe(1);
    await expect(settings(page).getByRole('button', { name: 'Hubungkan printer' })).toBeEnabled();
    await expect(settings(page).getByRole('alert')).toHaveCount(0);
    await expect(continueButton).toBeDisabled();

    await setPrinter(page, { isCancelled: false });
    await settings(page).getByRole('button', { name: 'Hubungkan printer' }).click();
    await expect(settings(page)).toContainText('RPP02N');
    await settings(page).getByRole('radio', { name: '80 mm' }).check();
    await continueButton.click();
    await expect(settings(page)).toHaveCount(0);
    await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();
    expect((await paper(page)).texts).toContain('-'.repeat(48));

    const { requests } = await readPrinter(page);
    expect(requests[1].filters).toHaveLength(5);
    expect(requests[1].optionalServices).toEqual([0x18f0, 0xff00, 0xffe0, '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2']);
});

test('printer yang tidak menyiarkan layanannya bisa dicari di semua perangkat', async ({ page }) => {
    // Karakteristiknya tidak dikenal, jadi yang dipakai karakteristik mana pun yang bisa ditulisi.
    await fakeBluetooth(page, { characteristic: '0000abcd-0000-1000-8000-00805f9b34fb', withResponse: false, services: ['0000ff00-0000-1000-8000-00805f9b34fb'] });
    await openAccepted(page);
    await printButton(page).click();
    await settings(page).getByRole('button', { name: 'Tampilkan semua perangkat Bluetooth' }).click();
    await expect(settings(page)).toContainText('RPP02N');
    expect((await readPrinter(page)).requests[0]).toMatchObject({ acceptAllDevices: true });
    await settings(page).getByRole('button', { name: 'Cetak struk' }).click();
    await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();
    expect((await paper(page)).texts).toContain('         TERIMA KASIH!');
});

test('perangkat yang bukan printer tidak disimpan', async ({ page }) => {
    await fakeBluetooth(page, { services: [] });
    await openAccepted(page);
    await printButton(page).click();
    await settings(page).getByRole('button', { name: 'Tampilkan semua perangkat Bluetooth' }).click();
    await expect(settings(page).getByRole('alert')).toContainText('RPP02N tidak dikenali sebagai printer struk');
    await expect(settings(page).getByRole('button', { name: 'Cetak struk' })).toBeDisabled();
});

test('dua kali tekan hanya mencetak satu struk', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await openAccepted(page);
    await printButton(page).evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
    });
    await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();
    expect((await paper(page)).starts).toBe(1);
});

test('sambungan putus di tengah: diberi tahu, lalu bisa dicetak lagi', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await openAccepted(page);
    await setPrinter(page, { lostAfter: 2 });
    await printButton(page).click();
    await expect(page.getByRole('alert')).toContainText('terputus saat mencetak');
    // Pesanannya tetap diterima.
    await expect(page.getByText('Pesanan masuk dapur')).toBeVisible();

    await setPrinter(page, { lostAfter: null, chunks: [] });
    await printButton(page).click();
    await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect((await paper(page)).texts).toContain('         TERIMA KASIH!');
});

test('printer mati dan Bluetooth mati punya pesan sendiri', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await openAccepted(page);
    // Izin printer sudah pernah diberikan.
    await page.evaluate(() => sessionStorage.setItem('printer-allowed', '1'));
    await setPrinter(page, { isOutOfRange: true });
    await printButton(page).click();
    await expect(page.getByRole('alert')).toContainText('RPP02N tidak bisa dihubungi. Pastikan printer menyala dan dekat');
    await setPrinter(page, { isOutOfRange: false, isBluetoothOff: true });
    await printButton(page).click();
    await expect(page.getByRole('alert')).toContainText('Bluetooth di perangkat ini mati');
    await page.getByRole('button', { name: 'Atur printer' }).click();
    await expect(settings(page)).toBeVisible();
});

for (const canRemember of [true, false])
    test(`setelah dimuat ulang, printer ${canRemember ? 'langsung dipakai lagi' : 'dipilih lagi saat mencetak'}`, async ({ page }) => {
        await fakeBluetooth(page, { canRemember });
        await openAccepted(page);
        await printButton(page).click();
        await settings(page).getByRole('button', { name: 'Hubungkan printer' }).click();
        await settings(page).getByRole('button', { name: 'Cetak struk' }).click();
        await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();
        expect((await readPrinter(page)).requests).toHaveLength(1);

        await page.reload();
        await page.getByRole('radio', { name: 'Tunai' }).check();
        await page.getByRole('button', { name: /Uang diterima/ }).click();
        await printButton(page).click();
        await expect(page.getByText('Sudah dikirim ke printer.')).toBeVisible();
        expect((await readPrinter(page)).requests).toHaveLength(canRemember ? 0 : 1);
        expect((await paper(page)).starts).toBe(1);
    });

test('tanpa Web Bluetooth: dialog cetak dengan teks yang sama, sekali saja', async ({ page }) => {
    await withoutBluetooth(page);
    await openAccepted(page);
    await printButton(page).click();
    await expect(settings(page)).toContainText('tidak bisa menyambung langsung ke printer Bluetooth');
    await expect(settings(page).getByRole('radio', { name: /Printer Bluetooth/ })).toHaveCount(0);
    await expect(settings(page).getByRole('radio', { name: /Dialog cetak/ })).toBeChecked();
    await settings(page).getByRole('button', { name: 'Cetak struk' }).click();

    const sheet = page.getByTestId('receipt-sheet');
    await expect.poll(() => printedCount(page)).toBe(1);
    const texts = await sheet.locator('p').allTextContents();
    expect(texts).toContain('PESDUL        2  15.000   30.000');
    expect(texts).toContain('        TUNAI (LUNAS) :   45.000');
    // Hanya struknya yang tampil di kertas selebar 58 mm.
    await page.emulateMedia({ media: 'print' });
    await expect(sheet).toBeVisible();
    await expect(page.locator('#root')).toBeHidden();
    expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(sheet).toHaveCount(0);

    // Sudah diatur: berikutnya langsung ke dialog cetak.
    await printButton(page).evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
    });
    await expect.poll(() => printedCount(page)).toBe(2);
    await page.waitForTimeout(200);
    expect(await printedCount(page)).toBe(2);
});

test('bagikan struk: gambar selebar kertas, batal bukan kesalahan', async ({ page }) => {
    await withoutBluetooth(page);
    await fakeShare(page);
    await openAccepted(page);
    await printButton(page).click();
    await settings(page).getByRole('radio', { name: /Bagikan struk/ }).check();
    await settings(page).getByRole('button', { name: 'Bagikan struk' }).click();
    await expect.poll(() => sharedImages(page)).toHaveLength(1);
    const [image] = await sharedImages(page);
    expect(image).toMatchObject({ name: `struk-${CODE}.png`, type: 'image/png', width: 384 });
    expect(image.height).toBeGreaterThan(500);
    expect(image.darkPixels).toBeGreaterThan(3000);

    await cancelShare(page);
    const shareButton = page.getByTestId('scan-success').getByRole('button', { name: 'Bagikan struk' });
    await shareButton.click();
    await expect(shareButton).toBeEnabled();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await sharedImages(page)).toHaveLength(1);
});

test('berbagi file tidak didukung: pilihannya tidak ditawarkan', async ({ page }) => {
    await withoutBluetooth(page);
    await fakeShare(page, { acceptsFiles: false });
    await openAccepted(page);
    await printButton(page).click();
    await expect(settings(page).getByRole('radio', { name: /Dialog cetak/ })).toBeChecked();
    await expect(settings(page).getByRole('radio', { name: /Bagikan struk/ })).toHaveCount(0);
});

for (const [role, path] of [['kasir', '/akun'], ['admin', '/admin/akun']] as const)
    test(`${role}: printer diatur dan dicoba di halaman akun`, async ({ page }) => {
        await fakeBluetooth(page);
        await fakeShare(page);
        await seed(page, role);
        await page.route(`${API}/internal/auth/sessions`, (route) => route.fulfill(ok([])));
        await page.goto(path);
        const card = page.getByRole('region', { name: 'Printer struk' });
        await expect(card.getByRole('button', { name: 'Cetak percobaan' })).toHaveCount(0);
        await card.getByRole('button', { name: 'Hubungkan printer' }).click();
        await card.getByRole('button', { name: 'Cetak percobaan' }).click();
        await expect(card.getByText('Sudah dikirim ke printer.')).toBeVisible();
        expect((await paper(page)).texts.join('\n')).toContain('CETAK PERCOBAAN');

        // Cara lain bisa dipilih kapan saja dan tetap tersimpan. Printernya tidak dilupakan.
        await card.getByRole('radio', { name: /Bagikan struk/ }).check();
        await card.getByRole('button', { name: 'Bagikan percobaan' }).click();
        await expect.poll(() => sharedImages(page)).toHaveLength(1);
        await page.reload();
        await expect(card.getByRole('radio', { name: /Bagikan struk/ })).toBeChecked();
        await card.getByRole('radio', { name: /Printer Bluetooth/ }).check();
        await expect(card).toContainText('RPP02N');
    });

test('dapur tidak punya pengaturan printer', async ({ page }) => {
    await seed(page, 'dapur');
    await page.route(`${API}/internal/auth/sessions`, (route) => route.fulfill(ok([])));
    await page.goto('/akun');
    await expect(page.getByText('Perangkat yang sedang login')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Printer struk' })).toHaveCount(0);
});
