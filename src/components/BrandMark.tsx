import { useState } from 'react';
import type { Company } from '../lib/types';

/** Sama dengan app pelanggan: di atas perbandingan lebar:tinggi ini logo dianggap memanjang. */
const MAX_SQUARE_RATIO = 1.25;

/** Logo usaha, dipotong jadi kotak kecuali yang memanjang. Usaha tanpa logo memakai huruf awal namanya dengan warna usahanya. */
export function BrandMark({ company, size = 32, className = '' }: { company: Pick<Company, 'name' | 'logo_url'>; /** Piksel, atau panjang CSS. */ size?: number | string; className?: string }) {
    const edge = typeof size === 'number' ? `${size}px` : size;
    const [wideUrl, setWideUrl] = useState<string | null>(null);
    const isWide = wideUrl === company.logo_url;
    // Latar putih hanya terlihat di logo transparan, supaya terbaca di header gelap.
    if (company.logo_url) {
        return (
            <img
                src={company.logo_url}
                alt=""
                // Bentuknya baru diketahui setelah dimuat; sampai saat itu dianggap kotak.
                onLoad={({ currentTarget: image }) => setWideUrl(image.naturalWidth > image.naturalHeight * MAX_SQUARE_RATIO ? company.logo_url : null)}
                className={`max-w-24 shrink-0 rounded-lg bg-white ${isWide ? 'object-contain' : 'object-cover'} ${className}`}
                style={{ width: isWide ? 'auto' : edge, height: edge }}
            />
        );
    }
    return (
        <span aria-hidden className="call-name flex shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary" style={{ width: edge, height: edge, fontSize: `calc(${edge} * 0.62)` }}>
            {company.name.trim().charAt(0).toUpperCase()}
        </span>
    );
}
