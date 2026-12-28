import type { CSSProperties, ReactNode } from 'react';
import { motion } from 'motion/react';
import { shortCode } from '../lib/format';
import { EASE_OUT } from '../lib/motion';
import type { Company } from '../lib/types';
import { LanguageButton } from './LanguageButton';
import { BrandMark } from './BrandMark';

/** Rel tempat tiket dijepit. Tetap terlihat saat daftar digulir, tiket lewat di belakangnya. */
export function Rail({ title, count, tone = 'steel', as: Heading = 'h2', hasHeader = true }: { title: string; count: number; tone?: 'steel' | 'ready'; as?: 'h1' | 'h2'; /** Ada header lengket di atasnya. */ hasHeader?: boolean }) {
    return (
        <Heading
            className={`sticky ${hasHeader ? 'top-(--staff-header,3.5rem)' : 'top-0'} z-20 flex h-13 items-center justify-between gap-3 rounded-sm border-b-[5px] border-black/30 px-4 text-lg font-bold text-white ${tone === 'ready' ? 'bg-ready' : 'bg-inverse-surface'}`}
        >
            {title}
            <span className="digits overflow-hidden text-2xl font-extrabold">
                <motion.span key={count} className="block" initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.2, ease: EASE_OUT }}>
                    {count}
                </motion.span>
            </span>
        </Heading>
    );
}

/** Bagian akhir kode ditebalkan karena itu yang dipakai menyebut pesanan. */
export function OrderCode({ code }: { code: string }) {
    const short = shortCode(code);
    return (
        <span className="digits whitespace-nowrap text-sm text-on-surface-variant">
            {code.slice(0, code.length - short.length)}
            <strong className="font-bold text-on-surface">{short}</strong>
        </span>
    );
}

const PLATFORM = { name: "PESDUL'S", logo_url: null };

/** Huruf nama usaha sebesar mungkin tanpa memotong kata terpanjangnya. */
const nameSize = (name: string) => {
    const longestWord = Math.max(...name.split(/\s+/).map((word) => word.length), 1);
    return `min(${name.length > 24 ? 5.5 : 11}rem, ${Math.round(170 / longestWord)}cqi)`;
};

/** Halaman masuk: layar berwarna usaha, formulirnya struk yang keluar dari printer. company null berarti mereknya masih dimuat. */
export function TicketStage({ company = PLATFORM, children }: { company?: Pick<Company, 'name' | 'logo_url'> | null; children: ReactNode }) {
    return (
        <div
            className={`flex min-h-dvh flex-col items-center overflow-x-clip px-4 text-on-primary transition-colors duration-300 lg:flex-row lg:items-stretch lg:justify-between lg:gap-12 lg:px-[clamp(3.5rem,7vw,9rem)] sm:max-lg:pt-[8dvh] ${company ? 'bg-primary-container' : 'bg-inverse-surface'}`}
        >
            <header className="flex min-h-18 w-full max-w-md items-center gap-3 py-3 [--mark:2.25rem] sm:min-h-28 sm:[--mark:3.5rem] lg:sticky lg:top-0 lg:h-dvh lg:min-w-0 lg:max-w-none lg:flex-1 lg:flex-col lg:items-start lg:justify-between lg:py-14 lg:[--mark:6rem] lg:[container-type:inline-size]">
                {company && (
                    <>
                        <span className="shrink-0 rounded-xl bg-white p-1.5 lg:rounded-2xl lg:p-3">
                            <BrandMark company={company} size="var(--mark)" className="lg:max-w-64" />
                        </span>
                        <span
                            style={{ '--name': nameSize(company.name) } as CSSProperties}
                            className="call-name line-clamp-2 min-w-0 text-2xl wrap-anywhere sm:text-4xl lg:line-clamp-4 lg:pb-2 lg:text-(length:--name) lg:leading-[0.95]"
                        >
                            {company.name}
                        </span>
                    </>
                )}
                <LanguageButton className="ml-auto rounded-lg hover:bg-black/15 lg:absolute lg:right-0 lg:top-14" />
            </header>
            <div className="w-full max-w-md shrink-0 pb-8 lg:w-md">
                <div aria-hidden className="relative z-10 -mx-2 h-3 rounded-full bg-inverse-surface lg:rounded-t-none" />
                {/* Hanya sisi atas yang dipotong, supaya struk tampak keluar dari celah printer. */}
                <div className="-mt-1.5 [clip-path:inset(0_-3rem_-4rem)]">
                    <motion.main
                        initial={{ y: '-100%' }}
                        animate={{ y: 0 }}
                        transition={{ duration: 0.55, ease: EASE_OUT }}
                        className="ticket px-5 pb-3 pt-6 text-on-surface drop-shadow-[0_10px_24px_rgb(0_0_0/0.22)] sm:px-7"
                    >
                        {children}
                    </motion.main>
                </div>
            </div>
        </div>
    );
}
