import type { Locator, Page } from '@playwright/test';

export const API = '**/api/v1';
export const ok = (data: unknown, status = 200) => ({ status, json: { data } });
export const fail = (status: number, code: string, extra: object = {}) => ({ status, json: { message: 'Pesan server.', code, ...extra } });

type Role = 'kasir' | 'dapur' | 'admin' | 'super_admin';

export const employee = (role: Role, extra: object = {}) => ({
    id: '01ABC', name: 'Budi', role, employee_code: role === 'super_admin' ? null : '012602', must_change_pin: false,
    branch: role === 'super_admin' ? null : { id: '01B', code: '01', name: 'Pusat' },
    company: { name: 'Pesdul', slug: 'pesdul', logo_url: null, primary_color: null },
    ...extra,
});

export const ordering = (extra: object = {}) => ({ open: true, reason: null, reopens: null, open_time: null, close_time: null, ...extra });

export async function seed(page: Page, role: Role, extra: object = {}) {
    // API yang tidak ditiru tes tidak boleh tembus ke BE lokal: 401 dari sana mengeluarkan sesi di tengah tes.
    await page.route(`${API}/**`, (route) => route.abort());
    // Ditanyakan di semua halaman setelah login.
    await page.route(`${API}/internal/stocks/low`, (route) => route.fulfill(ok(lowStock())));
    // Ditanyakan di papan kasir dan halaman stok.
    await page.route(`${API}/internal/settings/ordering`, (route) => route.fulfill(ok(ordering())));
    await page.addInitScript((staff) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('pesduls_staff_token', 't');
        localStorage.setItem('pesduls_staff', JSON.stringify(staff));
    }, employee(role, extra));
}

/** Teks tombol atau judul tidak terpotong dan tidak keluar dari kotaknya. */
export const fits = (target: Locator) => target.evaluate((element) => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight + 1);

export type LowItem = { menu_id: number; name: string; stock: number; remaining: number };
export const lowStock = (items: LowItem[] = [], extra: object = {}) => ({ date: '2026-12-26', threshold: 5, needs_stock: false, items, ...extra });

export const branches = [
    { id: '01B', code: '01', name: 'Pusat', address: null, is_active: true },
    { id: '02B', code: '02', name: 'Dago', address: null, is_active: true },
];
