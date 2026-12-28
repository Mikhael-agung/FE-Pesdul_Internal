import { useId, useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import menuScreen from '../assets/landing-screen-menu.webp';
import detailScreen from '../assets/landing-screen-detail.webp';
import checkoutScreen from '../assets/landing-screen-checkout.webp';
import orderScreen from '../assets/landing-screen-order.webp';
import cashierScreen from '../assets/landing-screen-cashier.webp';
import scanScreen from '../assets/landing-screen-scan.webp';
import kitchenScreen from '../assets/landing-screen-kitchen.webp';
import reportScreen from '../assets/landing-screen-report.webp';
import menuReportScreen from '../assets/landing-screen-report-menu.webp';
import stockScreen from '../assets/landing-screen-stock.webp';
import type { LandingText } from '../lib/landingText';
import { TICKET_MOVE } from '../lib/motion';

const PHONE = { width: 780, height: 1688 };
const TABLET = { width: 1620, height: 1215 };
const LAPTOP = { width: 1650, height: 1032 };
/** Foto layar asli per peran. Urutannya sama dengan `preview.roles` di landingText.ts. */
const PICTURES = [
    { size: PHONE, sources: [menuScreen, detailScreen, checkoutScreen, orderScreen] },
    { size: PHONE, sources: [cashierScreen, scanScreen] },
    { size: TABLET, sources: [kitchenScreen] },
    { size: LAPTOP, sources: [reportScreen, menuReportScreen, stockScreen] },
];

/** Tampilan asli aplikasi, dikelompokkan menurut siapa yang memakainya. */
export function LandingPreview({ text }: { text: LandingText['preview'] }) {
    const [open, setOpen] = useState(0);
    const panelId = useId();
    const headingId = `${panelId}-heading`;
    const tabId = (index: number) => `${panelId}-${index}`;
    const { size, sources } = PICTURES[open];

    const move = (event: KeyboardEvent<HTMLDivElement>) => {
        const target = { ArrowRight: open + 1, ArrowLeft: open - 1, Home: 0, End: PICTURES.length - 1 }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        const next = (target + PICTURES.length) % PICTURES.length;
        setOpen(next);
        document.getElementById(tabId(next))?.focus();
    };

    return (
        <section aria-labelledby={headingId} className="relative z-10 bg-surface-container-lowest py-16 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,11fr)] lg:py-0">
            <div className="px-5 sm:px-10 lg:self-center lg:pl-14 lg:pr-8">
                <h2 id={headingId} className="call-name text-balance text-5xl lg:text-6xl">{text.title}</h2>
                <p className="mt-3 max-w-[52ch] text-[17px] leading-relaxed text-on-surface-variant">{text.note}</p>
                <div role="tablist" aria-labelledby={headingId} onKeyDown={move} className="mt-7 flex border-b border-outline-variant">
                    {text.roles.map(({ name }, index) => (
                        <button
                            key={index}
                            type="button"
                            id={tabId(index)}
                            role="tab"
                            aria-selected={open === index}
                            aria-controls={panelId}
                            tabIndex={open === index ? 0 : -1}
                            onClick={() => setOpen(index)}
                            className={`relative h-12 flex-auto whitespace-nowrap px-2 text-[15px] font-semibold sm:flex-none sm:px-5 lg:flex-auto lg:px-1 ${open === index ? '' : 'text-on-surface-variant hover:text-on-surface'}`}
                        >
                            {name}
                            {open === index && <motion.span layoutId={`${panelId}-line`} transition={TICKET_MOVE} className="absolute inset-x-0 -bottom-px h-[3px] rounded-t bg-primary-container" />}
                        </button>
                    ))}
                </div>
            </div>
            {/* Digeser ke samping di dalam bagian ini saja. key mengembalikan geserannya ke awal saat peran diganti. */}
            <div
                key={open}
                id={panelId}
                role="tabpanel"
                aria-labelledby={tabId(open)}
                tabIndex={0}
                className="flex snap-x scroll-px-5 gap-5 overflow-x-auto px-5 pb-10 pt-8 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-primary sm:scroll-px-10 sm:px-10 steel-stage lg:scroll-px-12 lg:[justify-content:safe_center] lg:gap-8 lg:px-12 lg:py-20"
            >
                {sources.map((source, index) => (
                    <figure key={source} className="shrink-0 snap-start">
                        <img src={source} alt={text.roles[open].screens[index]} {...size} loading="lazy" className="h-[26rem] w-auto max-w-none lit-photo rounded-2xl border border-outline-variant lg:h-[33rem]" />
                        <figcaption aria-hidden className="mt-3 w-0 min-w-full text-[15px] font-semibold">{text.roles[open].screens[index]}</figcaption>
                    </figure>
                ))}
            </div>
        </section>
    );
}
