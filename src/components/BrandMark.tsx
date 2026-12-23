import type { Company } from '../lib/types';

/** Logo usaha. Usaha tanpa logo memakai huruf awal namanya dengan warna usahanya. */
export function BrandMark({ company, size = 32, className = '' }: { company: Pick<Company, 'name' | 'logo_url'>; size?: number; className?: string }) {
    // Lebarnya mengikuti bentuk logo. Latar putih hanya terlihat di logo transparan, supaya terbaca di header gelap.
    if (company.logo_url) return <img src={company.logo_url} alt="" className={`max-w-24 shrink-0 rounded-lg bg-white object-contain ${className}`} style={{ width: 'auto', height: size }} />;
    return (
        <span aria-hidden className="call-name flex shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary" style={{ width: size, height: size, fontSize: size * 0.62 }}>
            {company.name.trim().charAt(0).toUpperCase()}
        </span>
    );
}
