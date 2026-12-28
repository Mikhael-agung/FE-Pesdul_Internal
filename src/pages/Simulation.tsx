import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react';
import { LandingHeader } from '../components/LandingHeader';
import { CashierScreen, CheckoutScreen, DetailScreen, KitchenScreen, MenuScreen, OrderScreen, ReportScreen } from '../components/SimulationScreens';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { usePublicPage } from '../hooks/usePublicPage';
import { EASE_OUT } from '../lib/motion';
import { SAMPLE_MENUS, SAMPLE_ORDER } from '../lib/simulation';
import './landing.css';
import './simulation.css';

type DeviceShape = 'phone' | 'tablet' | 'laptop';
/** Layar dan perangkat di setiap langkah cerita. */
const STORY_SCREENS = [MenuScreen, DetailScreen, CheckoutScreen, OrderScreen, CashierScreen, KitchenScreen, ReportScreen];
const STORY_SHAPES: DeviceShape[] = ['phone', 'phone', 'phone', 'phone', 'phone', 'tablet', 'laptop'];

/** Garis baca: langkah yang melewatinya menjadi langkah aktif. Di layar sempit panggung menutupi bagian atas, jadi garisnya lebih rendah. */
const READING_LINE = { wide: '-50% 0px -50% 0px', narrow: '-80% 0px -20% 0px' };
/** Milidetik untuk menunggu halaman mulai bergeser sendiri, dan jeda yang menandakan geserannya sudah berhenti. */
const AUTO_SCROLL_WAIT = { start: 1500, stop: 400 };

const slide = {
    enter: (direction: number) => ({ x: `${direction * 100}%`, opacity: direction ? 1 : 0 }),
    center: { x: '0%', opacity: 1 },
    leave: (direction: number) => ({ x: `${direction * -30}%`, opacity: 0 }),
};

type Position = { active: number; direction: number; wasPressed: boolean };
const moveTo = (next: number, wasPressed: boolean) => (current: Position): Position => {
    if (next === current.active) return current;
    // Perangkat yang berganti bentuk cukup memudar; menggeser layar sambil melebar terlihat kacau.
    const isSameShape = STORY_SHAPES[next] === STORY_SHAPES[current.active];
    return { active: next, direction: isSameShape ? Math.sign(next - current.active) : 0, wasPressed };
};

function SimulatedScreen({ label, shape, direction, takesFocus, children }: { label: string; shape: DeviceShape; direction: number; takesFocus: boolean; children: ReactNode }) {
    const isPresent = useIsPresent();
    const screenRef = useRef<HTMLDivElement>(null);
    // Tombol yang baru ditekan sudah hilang. Fokus pindah ke layar baru supaya pengguna keyboard bisa langsung lanjut.
    useEffect(() => {
        if (takesFocus) screenRef.current?.focus({ preventScroll: true });
        // Hanya saat layar ini muncul.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
        <motion.div
            ref={screenRef}
            role="group"
            aria-label={label}
            tabIndex={-1}
            inert={!isPresent}
            data-shape={shape}
            custom={direction}
            variants={slide}
            initial="enter"
            animate="center"
            exit="leave"
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="simulation"
        >
            {children}
        </motion.div>
    );
}

/** Halaman untuk mengenalkan aplikasinya: satu pesanan yang bisa dimainkan dari meja sampai laporan. */
export default function Simulation() {
    const { language, text, switchLanguage } = usePublicPage((landingText) => landingText.simulationPageTitle);
    const [order, setOrder] = useState(SAMPLE_ORDER);
    const [{ active, direction, wasPressed }, setPosition] = useState<Position>({ active: 0, direction: 0, wasPressed: false });
    const isWide = useMediaQuery('(min-width: 1024px)');
    const prefersReducedMotion = useReducedMotion();
    const storySteps = useRef<(HTMLLIElement | null)[]>([]);
    const autoScroll = useRef<{ target: number; until: number } | null>(null);

    const shape = STORY_SHAPES[active];
    const Screen = STORY_SCREENS[active];
    const { owner, hint } = text.story[active];

    const activateByScroll = (next: number) => {
        const running = autoScroll.current;
        if (running && next !== running.target && Date.now() < running.until) return;
        autoScroll.current = null;
        setPosition(moveTo(next, false));
    };
    const goTo = (next: number) => {
        autoScroll.current = { target: next, until: Date.now() + AUTO_SCROLL_WAIT.start };
        setPosition(moveTo(next, true));
        storySteps.current[next]?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion ? 'instant' : 'smooth' });
    };
    const stopAutoScroll = () => {
        autoScroll.current = null;
    };
    // Selama halaman masih bergeser sendiri, langkah yang hanya terlewati tidak ikut diaktifkan, selambat apa pun geserannya.
    useEffect(() => {
        const extendAutoScroll = () => {
            const running = autoScroll.current;
            if (running && Date.now() < running.until) running.until = Math.max(running.until, Date.now() + AUTO_SCROLL_WAIT.stop);
        };
        window.addEventListener('scroll', extendAutoScroll, { passive: true });
        return () => window.removeEventListener('scroll', extendAutoScroll);
    }, []);

    // Dimuat lebih dulu supaya foto besar tidak kosong saat menu dipilih.
    useEffect(() => {
        for (const { photo } of SAMPLE_MENUS) new Image().src = photo;
    }, []);

    return (
        <main className="steel" onWheel={stopAutoScroll} onTouchMove={stopAutoScroll}>
            <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <section className="flex flex-col px-5 pb-8 pt-4 sm:px-10 lg:col-start-1 lg:row-start-1 lg:min-h-svh lg:px-14 lg:pb-14">
                    <LandingHeader text={text} language={language} onSwitchLanguage={switchLanguage} />
                    <div className="my-auto pt-9">
                        <h1 className="call-name text-balance text-[clamp(2.75rem,12vw,5.5rem)] lg:text-[clamp(3.5rem,6.2vw,6.5rem)]">{text.simulationTitle}</h1>
                        <p className="mt-4 max-w-[42ch] text-lg leading-relaxed text-on-surface-variant">{text.about}</p>
                        <p className="mt-3 max-w-[42ch] text-lg font-semibold leading-relaxed">{text.intro}</p>
                    </div>
                </section>

                <div className="heat-lamp sticky top-0 z-10 flex h-[64svh] flex-col gap-3 bg-night px-5 pb-3 pt-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-svh lg:self-start lg:px-12 lg:pb-7 lg:pt-10">
                    <div className="device-stage min-h-0 flex-1">
                        <div className="device" data-testid="device" data-shape={shape}>
                            <div className="device-screen">
                                <AnimatePresence initial={false} custom={direction}>
                                    <SimulatedScreen key={active} label={owner} shape={shape} direction={direction} takesFocus={wasPressed}>
                                        <Screen
                                            text={text.screen}
                                            order={order}
                                            onChange={(changes) => setOrder((current) => ({ ...current, ...changes }))}
                                            onNext={() => goTo(active + 1)}
                                            onBack={() => goTo(active - 1)}
                                            onReplay={() => { setOrder(SAMPLE_ORDER); goTo(0); }}
                                        />
                                    </SimulatedScreen>
                                </AnimatePresence>
                            </div>
                        </div>
                    </div>
                    <p className="text-center text-[15px] leading-snug text-surface"><strong className="block">{owner}</strong>{hint}</p>
                </div>

                <ol className="px-5 sm:px-10 lg:col-start-1 lg:row-start-2 lg:px-14">
                    {text.story.map((step, index) => (
                        <motion.li
                            key={index}
                            ref={(element) => { storySteps.current[index] = element; }}
                            onViewportEnter={() => activateByScroll(index)}
                            viewport={{ margin: isWide ? READING_LINE.wide : READING_LINE.narrow }}
                            className="flex min-h-[60svh] scroll-mt-[64svh] flex-col pt-6 lg:min-h-[85svh] lg:scroll-mt-[7.5svh] lg:justify-center lg:pt-0"
                        >
                            <h2 className="call-name text-balance text-3xl sm:text-5xl lg:text-[clamp(3.5rem,5.2vw,5.5rem)]">{step.title}</h2>
                            <p className="mt-2.5 max-w-[46ch] text-base leading-relaxed text-on-surface-variant sm:text-[17px] lg:mt-4 lg:text-xl">{step.text}</p>
                        </motion.li>
                    ))}
                </ol>
            </div>

            <section className="relative z-10 bg-primary px-5 py-16 text-on-primary sm:px-10 lg:flex lg:items-end lg:justify-between lg:gap-14 lg:px-14 lg:py-20">
                <h2 className="call-name max-w-[12ch] text-balance text-5xl lg:text-8xl">{text.closingTitle}</h2>
                <div className="max-lg:mt-4">
                    <p className="max-w-[46ch] text-lg leading-relaxed">{text.closingText}</p>
                    {text.languageNote && <p className="mt-2 text-[15px]">{text.languageNote}</p>}
                    <Link to="/daftar" className="press mt-7 inline-flex h-12 items-center rounded-lg bg-white px-6 text-base font-bold text-primary focus-visible:outline-white">{text.register}</Link>
                </div>
            </section>
        </main>
    );
}
