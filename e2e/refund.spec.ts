import { expect, test, type Page, type Route } from '@playwright/test';
import { API, fail, fits, ok, seed } from './helpers';
import { BLUETOOTH, fakeBluetooth, readPaper, readPrinter, savedPrinter } from './printer';

const CODE = 'PSD-261226-0007';
const now = new Date().toISOString();
type Line = { id: number; name: string; qty: number; subtotal: number; refunded_qty: number };
const soto: Line = { id: 11, name: 'Soto', qty: 2, subtotal: 45000, refunded_qty: 0 };
const tea: Line = { id: 12, name: 'Es Teh', qty: 3, subtotal: 15000, refunded_qty: 0 };
const item = (line: Line) => ({ ...line, unit_price: line.subtotal / line.qty, spice_level: null, note: null, addons: [] });
const row = (extra: object = {}) => ({
    code: CODE, transacted_at: now, customer_name: 'Budi', branch: { code: '01', name: 'Pusat' }, order_type: 'dine_in', table_number: '5',
    status: 'cooking', payment_method: 'cashier', cashier_payment: 'cash', cashier_name: 'Sari', is_offline: false, total: 60000, refunded_total: 0, ...extra,
});
const detail = (extra: object = {}) => ({
    ...row(), company_name: 'Pesdul', branch: { code: '01', name: 'Pusat', address: null }, created_at: now, paid_at: now, scanned_at: now, done_at: null, picked_up_at: null,
    can_restock: false, items: [soto, tea].map(item), refunds: [], ...extra,
});
const refund = (extra: object = {}) => ({
    request_id: 'dari-perangkat-lain', refunded_at: now, amount: 22500, method: 'transfer', reason: 'Kuah tumpah', is_restocked: false, staff_name: 'Sari', approver_name: 'Rina', items: [{ name: 'Soto', qty: 1, amount: 22500 }], ...extra,
});
const partlyRefunded = detail({ refunded_total: 22500, items: [{ ...soto, refunded_qty: 1 }, tea].map(item), refunds: [refund()] });
const fullyRefunded = detail({ status: 'refunded', refunded_total: 60000, items: [{ ...soto, refunded_qty: 2 }, { ...tea, refunded_qty: 3 }].map(item), refunds: [refund({ amount: 60000, method: 'cash' })] });

type Detail = ReturnType<typeof detail> & { refunds: object[] };
/** Refund terakhir memakai nomor yang dikirim layar, seperti di server. */
const recorded = (after: object, requestId: string) => ({ ...after, refunds: (after as Detail).refunds.map((entry, index, all) => (index === all.length - 1 ? { ...entry, request_id: requestId } : entry)) });

type Sent = { request_id: string; items: { order_item_id: number; qty: number }[]; [field: string]: unknown };
type Options = { role?: 'kasir' | 'admin'; before?: object; after?: object; reply?: (route: Route, attempt: number, requestId: string) => Promise<void> | void };

/** Rincian berubah menjadi `after` begitu satu refund diterima. */
async function openDetail(page: Page, { role = 'admin', before = detail(), after = fullyRefunded, reply }: Options = {}) {
    const sent: Sent[] = [];
    const shown = { current: before, lists: 0 };
    await seed(page, role);
    await page.route(`${API}/internal/transactions?**`, (route) => {
        shown.lists++;
        return route.fulfill({ json: { data: [row(shown.current)], summary: null, meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 } } });
    });
    await page.route(`${API}/internal/transactions/${CODE}`, (route) => route.fulfill(ok(shown.current)));
    await page.route(`${API}/internal/transactions/${CODE}/refunds`, (route) => {
        sent.push(route.request().postDataJSON());
        if (reply) return reply(route, sent.length, sent.at(-1)!.request_id);
        shown.current = recorded(after, sent.at(-1)!.request_id);
        return route.fulfill(ok(shown.current, 201));
    });
    await page.goto(role === 'kasir' ? '/kasir/transaksi' : '/admin/transaksi');
    await page.getByTestId('transaction').click();
    await expect(dialogOf(page)).toContainText('Total');
    return { sent, shown };
}
const dialogOf = (page: Page) => page.getByRole('dialog');
const startRefund = (page: Page) => dialogOf(page).getByRole('button', { name: 'Refund', exact: true }).click();
const confirmButton = (page: Page) => dialogOf(page).getByRole('button', { name: /^Refund Rp/ });
const add = (page: Page, name: string) => dialogOf(page).getByRole('button', { name: `Tambah ${name}` });
async function fill(page: Page, { method = 'Tunai', reason = 'Kuah tumpah' } = {}) {
    await dialogOf(page).getByRole('radio', { name: method }).check();
    await dialogOf(page).getByLabel('Alasan refund').fill(reason);
}

test('admin: refund semua makanan tanpa diminta PIN', async ({ page }) => {
    const { sent, shown } = await openDetail(page);
    const lists = shown.lists;
    await startRefund(page);
    await expect(dialogOf(page).getByLabel('PIN admin')).toHaveCount(0);
    // Belum ada yang dipilih, jadi tidak bisa salah tekan.
    await expect(dialogOf(page).getByRole('button', { name: 'Refund', exact: true })).toBeDisabled();
    await dialogOf(page).getByRole('button', { name: 'Pilih semua' }).click();
    await expect(dialogOf(page).getByRole('button', { name: 'Refund Rp 60.000' })).toBeDisabled();
    await fill(page);
    await dialogOf(page).getByRole('button', { name: 'Refund Rp 60.000' }).click();

    await expect(dialogOf(page).getByRole('status')).toContainText('Refund tercatat');
    expect(sent).toEqual([{ request_id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/), items: [{ order_item_id: 11, qty: 2 }, { order_item_id: 12, qty: 3 }], method: 'cash', reason: 'Kuah tumpah' }]);
    await expect(dialogOf(page)).toContainText('Direfund');
    // Sudah direfund semua, jadi tidak ada lagi yang bisa direfund.
    await expect(dialogOf(page).getByRole('button', { name: 'Refund', exact: true })).toHaveCount(0);
    await expect.poll(() => shown.lists).toBeGreaterThan(lists);
});

test('kasir: refund sebagian dengan kode dan PIN admin', async ({ page }) => {
    const { sent } = await openDetail(page, { role: 'kasir', after: partlyRefunded });
    await startRefund(page);
    await add(page, 'Soto').click();
    await fill(page, { method: 'Transfer', reason: '  Kuah tumpah  ' });
    await expect(confirmButton(page)).toHaveText('Refund Rp 22.500');
    await expect(confirmButton(page)).toBeDisabled();
    await dialogOf(page).getByLabel('Kode admin').fill('012602');
    await dialogOf(page).getByLabel('PIN admin').fill('333333');
    await confirmButton(page).click();

    const history = dialogOf(page).getByRole('region', { name: 'Riwayat refund' });
    for (const text of ['Rp 22.500', 'Transfer', '1× Soto', 'Kuah tumpah', 'Sari', 'Rina']) await expect(history).toContainText(text);
    expect(sent[0]).toMatchObject({ items: [{ order_item_id: 11, qty: 1 }], method: 'transfer', reason: 'Kuah tumpah', approver_code: '012602', approver_pin: '333333' });
    await expect(dialogOf(page)).toContainText('1 direfund');
    await expect(dialogOf(page)).toContainText('Rp 37.500');

    // Sisanya masih bisa direfund, dengan nomor kiriman yang baru dan isian yang kosong lagi.
    await startRefund(page);
    await expect(dialogOf(page).getByLabel('PIN admin')).toHaveValue('');
    await add(page, 'Soto').click();
    await expect(add(page, 'Soto')).toBeDisabled();
    await fill(page);
    await dialogOf(page).getByLabel('Kode admin').fill('012602');
    await dialogOf(page).getByLabel('PIN admin').fill('333333');
    await confirmButton(page).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1].request_id).not.toBe(sent[0].request_id);
});

test('kasir: PIN admin salah tidak mengeluarkan kasir, PIN dikosongkan', async ({ page }) => {
    const { sent } = await openDetail(page, {
        role: 'kasir',
        reply: (route, attempt) => route.fulfill(attempt === 1 ? fail(422, 'PIN_INVALID', { message: 'Kode atau PIN admin salah.', errors: { approver_pin: ['Kode atau PIN admin salah.'] } }) : fail(429, 'TOO_MANY_ATTEMPTS', { retry_after: 120 })),
    });
    await startRefund(page);
    await add(page, 'Es Teh').click();
    await fill(page);
    const pin = dialogOf(page).getByLabel('PIN admin');
    await dialogOf(page).getByLabel('Kode admin').fill('012602');
    await pin.fill('999999');
    await confirmButton(page).click();
    await expect(dialogOf(page).getByRole('alert')).toHaveText('Kode atau PIN admin salah.');
    await expect(pin).toHaveValue('');
    await expect(dialogOf(page).getByLabel('Alasan refund')).toHaveValue('Kuah tumpah');
    await expect(page).toHaveURL(/kasir\/transaksi/);
    await pin.fill('333333');
    await confirmButton(page).click();
    await expect(dialogOf(page).getByRole('alert')).toContainText('Coba lagi dalam 2 menit');
    expect(sent[1].request_id).toBe(sent[0].request_id);
});

test('jaringan putus: kiriman ulang memakai nomor yang sama, juga setelah kembali ke rincian', async ({ page }) => {
    const { sent, shown } = await openDetail(page, { reply: (route, attempt, requestId) => {
        if (attempt === 1) return route.abort();
        shown.current = recorded(partlyRefunded, requestId);
        return route.fulfill(ok(shown.current));
    } });
    await startRefund(page);
    await add(page, 'Soto').click();
    await fill(page);
    await confirmButton(page).click();
    await expect(dialogOf(page).getByRole('alert')).toContainText('tidak akan dihitung dua kali');
    await dialogOf(page).getByRole('button', { name: 'Kembali' }).click();
    await startRefund(page);
    await add(page, 'Soto').click();
    await fill(page);
    await confirmButton(page).click();
    await expect(dialogOf(page).getByRole('status')).toContainText('Refund tercatat');
    expect(sent.map((request) => request.request_id)).toEqual([sent[0].request_id, sent[0].request_id]);
});

test('jawaban hilang padahal sudah tercatat: langsung terlihat di rincian', async ({ page }) => {
    const { sent, shown } = await openDetail(page, { reply: (route, _attempt, requestId) => {
        shown.current = recorded(partlyRefunded, requestId);
        return route.abort();
    } });
    await startRefund(page);
    await add(page, 'Soto').click();
    await fill(page);
    await confirmButton(page).click();
    await expect(dialogOf(page).getByRole('status')).toContainText('Refund tercatat');
    await expect(dialogOf(page).getByRole('region', { name: 'Riwayat refund' })).toContainText('1× Soto');
    // Refund berikutnya memang refund baru.
    await startRefund(page);
    await add(page, 'Es Teh').click();
    await fill(page);
    await confirmButton(page).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1].request_id).not.toBe(sent[0].request_id);
});

test('ditekan dua kali hanya terkirim sekali', async ({ page }) => {
    let release = () => {};
    const { sent, shown } = await openDetail(page, { reply: async (route, _attempt, requestId) => {
        await new Promise<void>((resolve) => (release = resolve));
        shown.current = recorded(fullyRefunded, requestId);
        await route.fulfill(ok(shown.current, 201));
    } });
    await startRefund(page);
    await dialogOf(page).getByRole('button', { name: 'Pilih semua' }).click();
    await fill(page);
    await confirmButton(page).dblclick();
    await expect(dialogOf(page).getByRole('button', { name: 'Mencatat...' })).toBeDisabled();
    // Klik di luar dan Escape tidak membuang isian yang sedang diproses.
    await page.keyboard.press('Escape');
    release();
    await expect(dialogOf(page).getByRole('status')).toContainText('Refund tercatat');
    expect(sent).toHaveLength(1);
});

test('sudah direfund dari perangkat lain: jumlahnya diperbarui', async ({ page }) => {
    const { shown } = await openDetail(page, { reply: (route) => {
        shown.current = partlyRefunded;
        return route.fulfill(fail(409, 'REFUND_EXCEEDS_ORDER', { message: 'Soto tinggal 1 yang bisa direfund.' }));
    } });
    await startRefund(page);
    await add(page, 'Soto').click();
    await add(page, 'Soto').click();
    await fill(page);
    await expect(confirmButton(page)).toHaveText('Refund Rp 45.000');
    await confirmButton(page).click();
    await expect(dialogOf(page).getByRole('alert')).toHaveText('Soto tinggal 1 yang bisa direfund.');
    await expect(confirmButton(page)).toHaveText('Refund Rp 22.500');
    await expect(add(page, 'Soto')).toBeDisabled();
});

test('stok kembali hanya ditawarkan kalau makanannya belum selesai dimasak', async ({ page }) => {
    const { sent } = await openDetail(page, { before: detail({ can_restock: true }) });
    await startRefund(page);
    const restock = dialogOf(page).getByRole('checkbox', { name: /Belum dimasak/ });
    await expect(restock).not.toBeChecked();
    await restock.check();
    await dialogOf(page).getByRole('button', { name: 'Pilih semua' }).click();
    await fill(page, { method: 'Kartu' });
    await confirmButton(page).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ restock: true, method: 'card' });
});

test('tanpa pilihan stok, dan pengingat uang aplikasi tidak kembali sendiri', async ({ page }) => {
    await openDetail(page, { before: detail({ payment_method: 'qris', cashier_payment: null, status: 'done' }) });
    await startRefund(page);
    await expect(dialogOf(page)).toContainText('tidak kembali otomatis');
    await expect(dialogOf(page).getByRole('checkbox')).toHaveCount(0);
    await dialogOf(page).getByRole('button', { name: 'Kembali' }).click();
    await expect(dialogOf(page)).toContainText('Total');
});

for (const status of ['pending_payment', 'cancelled', 'expired', 'refunded'])
    test(`transaksi ${status} tidak bisa direfund`, async ({ page }) => {
        await openDetail(page, { before: status === 'refunded' ? fullyRefunded : detail({ status, paid_at: null }) });
        await expect(dialogOf(page).getByRole('button', { name: 'Refund', exact: true })).toHaveCount(0);
    });

test('daftar transaksi: saringan Direfund dan jumlahnya di baris', async ({ page }) => {
    const queries: (string | null)[] = [];
    await seed(page, 'admin');
    await page.route(`${API}/internal/transactions?**`, (route) => {
        queries.push(new URL(route.request().url()).searchParams.get('status'));
        return route.fulfill({ json: { data: [row({ refunded_total: 22500 }), row({ code: 'PSD-261226-0008', status: 'refunded', refunded_total: 60000 }), row({ code: 'PSD-261226-0009' })], summary: null, meta: { current_page: 1, per_page: 20, total: 3, last_page: 1 } } });
    });
    await page.goto('/admin/transaksi');
    const rows = page.getByTestId('transaction');
    await expect(rows.nth(0)).toContainText('Direfund Rp 22.500');
    await expect(rows.nth(1).getByText('Direfund', { exact: true })).toBeVisible();
    await expect(rows.nth(2)).not.toContainText('Direfund');
    await page.getByLabel('Status').selectOption({ label: 'Direfund' });
    await expect.poll(() => queries.at(-1)).toBe('refunded');
});

test('cetak ulang struk memuat jumlah refundnya', async ({ page }) => {
    await fakeBluetooth(page, { canRemember: true });
    await savedPrinter(page, BLUETOOTH(58));
    await openDetail(page, { before: partlyRefunded });
    await dialogOf(page).getByRole('button', { name: 'Cetak ulang struk' }).click();
    await expect(dialogOf(page).getByText('Sudah dikirim ke printer.')).toBeVisible();
    const { texts } = readPaper((await readPrinter(page)).chunks);
    const lines = texts.map((text) => text.trim());
    expect(lines.indexOf('DIREFUND :  -22.500')).toBe(lines.findIndex((text) => text.startsWith('TUNAI (LUNAS)')) + 1);
});

test('papan kasir: makanan yang direfund ditandai supaya tidak diserahkan', async ({ page }) => {
    await seed(page, 'kasir');
    const summary = { code: CODE, customer_name: 'Budi', order_type: 'takeaway', table_number: null, status: 'done', scanned_at: now, done_at: now };
    await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [summary] })));
    await page.route(`${API}/internal/orders/${CODE}`, (route) => route.fulfill(ok({ ...summary, total: 60000, items: [{ ...item(soto), menu_id: 1, refunded_qty: 1 }, { ...item(tea), menu_id: 2, refunded_qty: 0 }] })));
    await page.goto('/kasir');
    await page.getByRole('button', { name: /Rincian|Budi/ }).first().click();
    await expect(dialogOf(page).getByRole('listitem').filter({ hasText: 'Soto' })).toContainText('1 direfund');
    await expect(dialogOf(page).getByRole('listitem').filter({ hasText: 'Es Teh' })).not.toContainText('direfund');
});

test('log aktivitas menjelaskan refund dengan kalimat', async ({ page }) => {
    await seed(page, 'admin');
    await page.route(`${API}/internal/activity-logs**`, (route) => route.fulfill({
        json: {
            data: [{ id: 1, employee: { name: 'Sari', employee_code: '012601' }, role: 'kasir', action: 'refund', target: CODE, detail: { total: 22500, method: 'transfer', reason: 'Kuah tumpah', items: [{ name: 'Soto', qty: 1 }], restocked: true, approved_by: 'Rina' }, created_at: now }],
            meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 },
        },
    }));
    await page.goto('/admin/log');
    for (const text of ['Refund', 'Rp 22.500 lewat transfer: 1× Soto', 'Alasan: Kuah tumpah', 'Stok dikembalikan', 'Disetujui Rina']) await expect(page.getByRole('main')).toContainText(text);
});

for (const width of [360, 820])
    test(`isian refund muat di lebar ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 740 });
        const long = { ...soto, name: 'A'.repeat(60), qty: 99, subtotal: 99 * 1_250_000 };
        await openDetail(page, { role: 'kasir', before: detail({ can_restock: true, total: 123_750_000, items: [long, tea].map(item) }) });
        await startRefund(page);
        await dialogOf(page).getByRole('button', { name: 'Pilih semua' }).click();
        await expect(confirmButton(page)).toHaveText('Refund Rp 123.765.000');
        expect(await fits(confirmButton(page))).toBe(true);
        expect(await dialogOf(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
        for (const target of await dialogOf(page).getByRole('button').all()) {
            const box = (await target.boundingBox())!;
            if ((await target.getAttribute('aria-label')) !== 'Tutup') expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        }
    });
