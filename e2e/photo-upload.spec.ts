import { expect, test, type Page } from '@playwright/test';
import { API, branches, ok, seed } from './helpers';

const COMPANY = { name: 'Kopi Senja', tagline: null, slug: 'pesdul', logo_url: null, primary_color: '#533623' };
const MENU = { id: 1, name: 'Nasi Goreng', price: 25000, description: null, category: { id: 1, name: 'Makanan' }, image_url: '/default-menu.svg', has_photo: false, is_active: true, is_available_in_branch: true, has_spice_level: false, spice_levels: [] };

/** PNG berbintik halus seperti foto kamera, jadi ukurannya besar. Tepinya bisa dibuat transparan. */
async function makePhoto(page: Page, width: number, height: number, isTransparent = false) {
    const base64 = await page.evaluate(
        ([w, h, hasEdge]) => {
            const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
            const context = canvas.getContext('2d')!;
            const pixels = context.createImageData(w, h);
            for (let i = 0; i < pixels.data.length; i += 4) {
                const x = (i / 4) % w;
                for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] = 60 + (x / w) * 120 + Math.random() * 12;
                pixels.data[i + 3] = hasEdge && x < w / 4 ? 0 : 255;
            }
            context.putImageData(pixels, 0, 0);
            return canvas.toDataURL('image/png').split(',')[1];
        },
        [width, height, isTransparent] as const,
    );
    return Buffer.from(base64, 'base64');
}

/** Catat file saat dikirim. Isi file di postDataBuffer() tidak lengkap di WebKit. */
const recordSentFile = (page: Page) =>
    page.addInitScript(() => {
        const send = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.send = function (body) {
            const sent = body instanceof FormData && [...body.values()].find((value) => value instanceof File);
            if (sent) Object.assign(window, { sentFile: sent });
            return send.call(this, body);
        };
    });

async function sentFile(page: Page) {
    await page.waitForFunction(() => 'sentFile' in window);
    const base64 = await page.evaluate(
        () =>
            new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve((reader.result as string).split(',')[1]);
                reader.readAsDataURL((window as unknown as { sentFile: File }).sentFile);
            }),
    );
    return Buffer.from(base64, 'base64');
}

const inspect = (page: Page, file: Buffer) =>
    page.evaluate(async (base64) => {
        const image = new Image();
        image.src = `data:image/*;base64,${base64}`;
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        return { width: image.naturalWidth, height: image.naturalHeight, edgeAlpha: context.getImageData(2, 2, 1, 1).data[3] };
    }, file.toString('base64'));

type Form = { name: string; path: string; maxWidth: number; pick: (page: Page, buffer: Buffer) => Promise<void> };
const file = (buffer: Buffer) => ({ name: 'foto.png', mimeType: 'image/png', buffer });
const forms: Form[] = [
    {
        name: 'promo', path: '/admin/promo', maxWidth: 1200,
        pick: async (page, buffer) => {
            await page.getByRole('button', { name: 'Tambah Promo' }).click();
            await page.getByLabel('Judul').fill('Paket Hemat');
            await page.getByLabel('Gambar').setInputFiles(file(buffer));
        },
    },
    {
        name: 'foto menu', path: '/admin/menu', maxWidth: 800,
        pick: async (page, buffer) => {
            await page.getByRole('button', { name: 'Ubah Nasi Goreng' }).click();
            await page.getByLabel('Pilih foto').setInputFiles(file(buffer));
        },
    },
    { name: 'logo', path: '/admin/usaha', maxWidth: 512, pick: (page, buffer) => page.getByLabel('Logo (opsional)').setInputFiles(file(buffer)) },
];

/** Buka form, pilih foto, simpan, lalu kembalikan file yang benar-benar terkirim. */
async function upload(page: Page, form: Form, photo: (page: Page) => Promise<Buffer>) {
    await recordSentFile(page);
    await seed(page, 'super_admin');
    await page.route(`${API}/internal/**`, (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith('/branches')) return route.fulfill(ok(branches));
        if (path.endsWith('/categories')) return route.fulfill(ok([{ id: 1, name: 'Makanan' }]));
        if (path.endsWith('/menus')) return route.fulfill(ok([MENU]));
        if (path.endsWith('/company')) return route.fulfill(ok(COMPANY));
        return path.endsWith('/promos') ? route.fulfill(ok([])) : route.fallback();
    });
    await page.goto(form.path);
    const original = await photo(page);
    await form.pick(page, original);
    await page.getByRole('button', { name: 'Simpan', exact: true }).click();
    return { original, sent: await sentFile(page) };
}

for (const form of forms) {
    test(`${form.name}: foto besar dikecilkan di perangkat sebelum dikirim`, async ({ page }) => {
        const { original, sent } = await upload(page, form, (target) => makePhoto(target, 2400, 1600));
        expect(original.length).toBeGreaterThan(2 * 1024 * 1024);
        expect(sent.length).toBeLessThan(500 * 1024);
        expect(await inspect(page, sent)).toEqual({ width: form.maxWidth, height: Math.round((form.maxWidth * 2) / 3), edgeAlpha: 255 });
    });
}

test('logo: latar transparan tetap transparan setelah dikecilkan', async ({ page }) => {
    const { sent } = await upload(page, forms[2], (target) => makePhoto(target, 1200, 600, true));
    expect(await inspect(page, sent)).toEqual({ width: 512, height: 256, edgeAlpha: 0 });
});

test('promo: gambar yang sudah pas dan ringan dikirim apa adanya', async ({ page }) => {
    const { original, sent } = await upload(page, forms[0], (target) => makePhoto(target, 300, 120));
    expect(sent.equals(original)).toBe(true);
});
