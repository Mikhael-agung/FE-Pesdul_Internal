import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Page } from '@playwright/test';
import { QRCodeSVG } from 'qrcode.react';

/** Kamera tiruan: kanvas yang menampilkan QR. `failures` = berapa kali gagal dibuka sebelum berhasil. */
export async function fakeCamera(page: Page, value: string, failures = 0) {
    const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value, size: 300, xmlns: 'http://www.w3.org/2000/svg' }));
    await page.addInitScript(([qrSvg, failCount]) => {
        const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
        const qr = Object.assign(new Image(), { src: `data:image/svg+xml,${encodeURIComponent(qrSvg)}` });
        setInterval(() => {
            const context = canvas.getContext('2d')!;
            context.fillStyle = '#fff';
            context.fillRect(0, 0, 640, 480);
            if (qr.complete) context.drawImage(qr, 170, 90, 300, 300);
        }, 100);
        let failuresLeft = failCount;
        // Di prototype: WebKit bisa membuang objek navigator.mediaDevices beserta tiruan yang dipasang di sana.
        MediaDevices.prototype.getUserMedia = async () => {
            if (failuresLeft-- > 0) throw new DOMException('Kamera sedang dipakai.', 'NotReadableError');
            return canvas.captureStream(10);
        };
    }, [svg, failures] as const);
}
