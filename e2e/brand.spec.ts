import { expect, test } from '@playwright/test';
import { API, ok, seed } from './helpers';

const svg = (width: number, height: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#3a2015"/></svg>`;

for (const [bentuk, width, height, isSquare] of [['tinggi', 40, 60, true], ['sedikit lebar', 60, 50, true], ['memanjang', 300, 60, false]] as const) {
    test(`logo ${bentuk} di header kasir ${isSquare ? 'dipotong kotak' : 'tampil utuh'}`, async ({ page }) => {
        // data: karena CSP memblokir gambar dari domain lain.
        const logo_url = `data:image/svg+xml,${encodeURIComponent(svg(width, height))}`;
        await seed(page, 'kasir', { company: { name: 'BiCopis', slug: 'pesdul', logo_url, primary_color: null } });
        await page.route(`${API}/internal/cashier/board`, (route) => route.fulfill(ok({ cooking: [], done: [] })));
        await page.goto('/kasir');
        const logo = page.locator('header img[src^="data:image/svg"]');
        await expect(logo).toHaveJSProperty('naturalWidth', width);
        // Yang memanjang tidak boleh terpotong. Di header sempit ia hanya dikecilkan.
        await expect(logo).toHaveCSS('object-fit', isSquare ? 'cover' : 'contain');
        if (isSquare) {
            const box = (await logo.boundingBox())!;
            expect(Math.round(box.width)).toBe(Math.round(box.height));
        }
    });
}
