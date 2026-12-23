import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { shortCode } from '../lib/format';
import { DROP_IN, EASE_OUT } from '../lib/motion';
import type { Company } from '../lib/types';
import { BrandMark } from './BrandMark';

/** Rel tempat tiket dijepit. Tetap terlihat saat daftar digulir, tiket lewat di belakangnya. */
export function Rail({ title, count, tone = 'steel', as: Heading = 'h2', hasHeader = true }: { title: string; count: number; tone?: 'steel' | 'ready'; as?: 'h1' | 'h2'; /** Ada header lengket di atasnya. */ hasHeader?: boolean }) {
    return (
        <Heading
            className={`sticky ${hasHeader ? 'top-14' : 'top-0'} z-20 flex h-13 items-center justify-between gap-3 rounded-sm border-b-[5px] border-black/30 px-4 text-lg font-bold text-white ${tone === 'ready' ? 'bg-ready' : 'bg-inverse-surface'}`}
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

/** Halaman masuk: satu tiket tergantung di rel. company null berarti mereknya masih dimuat. */
export function TicketStage({ company = PLATFORM, children }: { company?: Pick<Company, 'name' | 'logo_url'> | null; children: ReactNode }) {
    return (
        <div className="min-h-dvh overflow-x-clip">
            <header className="relative z-10 flex h-14 items-center justify-center gap-2.5 border-b-[5px] border-black/30 bg-inverse-surface text-white">
                {company && (
                    <>
                        <BrandMark company={company} size={28} />
                        <span className="max-w-[70%] truncate font-extrabold tracking-tight">{company.name}</span>
                    </>
                )}
            </header>
            <motion.main
                initial={DROP_IN}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="ticket mx-auto mb-10 w-[calc(100%-2rem)] max-w-sm px-5 pb-4 pt-6"
            >
                {children}
            </motion.main>
        </div>
    );
}
