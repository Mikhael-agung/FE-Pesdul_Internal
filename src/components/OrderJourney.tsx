import { useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'motion/react';
import menuScreen from '../assets/landing-screen-menu.webp';
import detailScreen from '../assets/landing-screen-detail.webp';
import cashierScreen from '../assets/landing-screen-cashier.webp';
import scanScreen from '../assets/landing-screen-scan.webp';
import kitchenScreen from '../assets/landing-screen-kitchen.webp';
import reportScreen from '../assets/landing-screen-report.webp';
import { rupiah } from '../lib/format';
import type { LandingText } from '../lib/landingText';
import { EASE_OUT } from '../lib/motion';
import { addonsOf, levelOf, menuOf, SAMPLE_ORDER, totalOf } from '../lib/simulation';

const PHONE = { width: 780, height: 1688, frame: 'max-w-[calc(50%-0.5rem)] rounded-[1.25rem] border-[5px]' };
/** Layar yang berdiri di atas rel, urutannya sama dengan `journey.stations`. */
const STATION_SCREENS = [
    { ...PHONE, sources: [menuScreen, detailScreen] },
    { ...PHONE, sources: [cashierScreen, scanScreen] },
    { width: 1620, height: 1215, frame: 'max-w-full rounded-2xl border-8', sources: [kitchenScreen] },
    { width: 1650, height: 1032, frame: 'max-w-full rounded-t-xl rounded-b-sm border-[7px]', sources: [reportScreen] },
];
const STAMP_TONES = ['', 'bg-ready-container text-ready', 'bg-late text-on-late', 'bg-ready text-white'];

/** Satu tiket meluncur di rel dari meja sampai laporan. Posisinya mengikuti gulir, dan tiap perhentian menambah cap. */
export function OrderJourney({ text, table, addons }: { text: LandingText['journey']; table: string; addons: LandingText['screen']['addons'] }) {
    const sectionRef = useRef<HTMLElement>(null);
    const headingId = useId();
    const [station, setStation] = useState(0);
    const prefersReducedMotion = useReducedMotion();
    const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
    useMotionValueEvent(scrollYProgress, 'change', (progress) => setStation(Math.min(text.stations.length - 1, Math.max(0, Math.floor(progress * text.stations.length)))));
    const left = useTransform(scrollYProgress, (progress) => `calc(${Math.min(1, Math.max(0, progress))} * (100% - var(--ticket-width)))`);
    const stamps = [null, text.paid, text.cooking, `+${rupiah(totalOf(SAMPLE_ORDER))}`];

    return (
        <section ref={sectionRef} aria-labelledby={headingId} className="steel relative h-[340svh]">
            <div className="sticky top-0 flex h-svh flex-col overflow-hidden pb-6 pt-8 lg:pb-8 lg:pt-10">
                <h2 id={headingId} className="call-name text-balance px-5 text-[clamp(2.25rem,7vw,5.5rem)] sm:px-10 lg:px-14 lg:text-[clamp(2.75rem,4.6vw,5rem)]">{text.title}</h2>

                <div className="mt-6 lg:mt-auto">
                    <div aria-hidden data-testid="journey-screens" className="journey-screens mx-14 hidden grid-cols-4 gap-8 lg:grid">
                        {STATION_SCREENS.map(({ sources, frame, width, height }, index) => (
                            <div key={index} data-active={index === station} className={`flex min-w-0 origin-bottom items-end justify-center gap-4 transition-[opacity,transform] duration-300 ease-out ${index === station ? '' : 'scale-[0.88] opacity-40'}`}>
                                {sources.map((source) => <img key={source} src={source} alt="" width={width} height={height} className={`lit-device border-[#0d1215] bg-[#0d1215] ${frame}`} />)}
                            </div>
                        ))}
                    </div>
                    {/* Rel dapur: layar berdiri di atasnya, tiket dijepit di bawahnya. */}
                    <div aria-hidden className="rail relative h-4" />
                    <div aria-hidden className="mx-5 sm:mx-10 lg:mx-14">
                        <div className="relative h-[calc(var(--ticket-height)+1.5rem)] [--ticket-height:clamp(15rem,48svh,26rem)] [--ticket-width:15rem] lg:[--ticket-height:11.5rem] lg:[--ticket-width:24rem]">
                            <motion.div
                                data-testid="journey-ticket"
                                style={{ left: prefersReducedMotion ? `calc(${station / (text.stations.length - 1)} * (100% - var(--ticket-width)))` : left }}
                                className="ticket-clip lit-paper absolute top-0 h-(--ticket-height) w-(--ticket-width)"
                            >
                                <div className="ticket flex h-full flex-col p-4 lg:grid lg:grid-cols-[1fr_8.5rem] lg:grid-rows-[auto_1fr_auto] lg:gap-x-4">
                                    <p className="flex items-start justify-between lg:justify-start lg:gap-3">
                                        <span className="call-name digits text-4xl">0042</span>
                                        <span className="rounded-sm border-2 border-on-surface px-1.5 text-sm font-bold">{table}</span>
                                    </p>
                                    <img src={menuOf(SAMPLE_ORDER).photo} alt="" className="mt-3 min-h-0 w-full flex-1 rounded-lg object-cover lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-0 lg:h-full" />
                                    <div className="mt-3 border-t-2 border-dashed border-outline-variant pt-2.5">
                                        <p className="font-bold leading-tight">1x {menuOf(SAMPLE_ORDER).name}</p>
                                        <p className="text-sm text-on-surface-variant">{[`Level ${levelOf(SAMPLE_ORDER)}`, ...addonsOf(SAMPLE_ORDER).map((addon) => addons[addon])].join(', ')}</p>
                                    </div>
                                    <div className="mt-3 h-8 shrink-0 lg:mt-0">
                                        <AnimatePresence mode="wait" initial={false}>
                                            {stamps[station] && (
                                                <motion.p
                                                    key={station}
                                                    initial={{ scale: 1.5, opacity: 0, rotate: -8 }}
                                                    animate={{ scale: 1, opacity: 1, rotate: -2 }}
                                                    exit={{ opacity: 0, transition: { duration: 0.08 } }}
                                                    transition={{ duration: 0.22, ease: EASE_OUT }}
                                                    className={`w-fit origin-left rounded-md px-2.5 py-1 text-[15px] font-bold ${STAMP_TONES[station]}`}
                                                >
                                                    {stamps[station]}
                                                </motion.p>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </div>
                            </motion.div>
                        </div>
                    </div>
                </div>

                {/* Di layar sempit hanya perhentian yang aktif yang tampil; pembaca layar tetap mendapat semuanya. */}
                <ol className="mt-3 grid px-5 sm:px-10 lg:mt-2 lg:grid-cols-4 lg:gap-8 lg:px-14">
                    {text.stations.map(({ title, text: description }, index) => (
                        <li key={index} className={`border-t-4 pt-3 transition-colors duration-200 ${index === station ? 'border-primary-container' : 'border-outline-variant max-lg:sr-only'}`}>
                            <h3 className={`text-xl font-bold ${index === station ? '' : 'text-on-surface-variant'}`}>{title}</h3>
                            <p className="mt-1 max-w-[40ch] leading-relaxed text-on-surface-variant">{description}</p>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
