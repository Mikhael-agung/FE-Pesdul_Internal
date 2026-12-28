import { useState, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { useWidth } from '../hooks/useWidth';
import { EASE_OUT } from '../lib/motion';
import { hourText } from '../lib/report';
import { cardClass } from './ReportParts';
import { text } from '../lib/language';

const PLOT = 190;
const DETAIL_WIDTH = 220;

/** `short` ditulis di atas batang, `text` kalimat lengkapnya. */
export type HourBar = { hour: number; value: number; short: string; text: string };

function HourChart({ bars, peak, label }: { bars: HourBar[]; peak: HourBar; label: string }) {
    const [boxRef, width] = useWidth<HTMLDivElement>();
    const [touched, setTouched] = useState<number | null>(null);
    const slot = width / bars.length;
    const hasRoomForValues = slot >= Math.max(...bars.map((bar) => bar.short.length)) * 7 + 4;
    const labelEvery = Math.max(1, Math.ceil(42 / Math.max(slot, 1)));

    const track = (event: PointerEvent) => {
        const pointerLeft = event.clientX - event.currentTarget.getBoundingClientRect().left;
        setTouched(Math.min(bars.length - 1, Math.max(0, Math.floor(pointerLeft / slot))));
    };
    const active = touched === null ? undefined : bars[touched];

    return (
        <div ref={boxRef} className="relative mt-3 touch-pan-y" onPointerMove={track} onPointerDown={track} onPointerLeave={(event) => event.pointerType === 'mouse' && setTouched(null)}>
            <ul aria-label={label} className="grid" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
                {bars.map((bar, index) => (
                    <li key={bar.hour} className="digits flex flex-col items-center text-xs">
                        <span className="sr-only">{`${hourText(bar.hour)}: ${bar.text}`}</span>
                        <span aria-hidden className="flex w-full flex-col items-center justify-end border-b border-outline" style={{ height: PLOT + 22 }}>
                            {(hasRoomForValues || bar === peak) && <span className={`mb-1 whitespace-nowrap ${bar === peak ? 'font-extrabold' : ''}`}>{bar.short}</span>}
                            <motion.span
                                className={`block w-[72%] max-w-12 rounded-t ${bar === peak ? 'bg-primary-container' : 'bg-outline/75'} ${bar === active ? 'brightness-75' : ''}`}
                                style={{ height: peak.value ? (bar.value / peak.value) * PLOT : 0, originY: 1 }}
                                initial={{ scaleY: 0 }}
                                animate={{ scaleY: 1 }}
                                transition={{ duration: 0.5, ease: EASE_OUT }}
                            />
                        </span>
                        <span aria-hidden className={`mt-1.5 h-4 whitespace-nowrap ${bar === peak ? 'font-extrabold' : 'text-on-surface-variant'}`}>
                            {index % labelEvery === 0 && hourText(bar.hour)}
                        </span>
                    </li>
                ))}
            </ul>
            {!hasRoomForValues && (
                <p aria-hidden className="mt-2 text-sm text-on-surface-variant">
                    {text.reports.touchBar}
                </p>
            )}
            {active && touched !== null && (
                <div
                    data-testid="hour-detail"
                    aria-hidden
                    className="digits pointer-events-none absolute left-0 top-0 rounded-lg bg-night p-3 text-sm text-white shadow-lg"
                    style={{ width: DETAIL_WIDTH, transform: `translateX(${Math.max(0, (touched + 1) * slot + 8 + DETAIL_WIDTH > width ? touched * slot - 8 - DETAIL_WIDTH : (touched + 1) * slot + 8)}px)` }}
                >
                    <p className="text-white/75">{text.reports.hour(hourText(active.hour))}</p>
                    <p className="mt-0.5 font-bold">{active.text}</p>
                </div>
            )}
        </div>
    );
}

/** Jam yang menonjol disebut dengan kata, grafiknya menunjukkan jam lain di sekitarnya. */
export function PeakHours({ title, caption, bars, peak, note }: { title: string; caption: string; bars: HourBar[]; peak: HourBar; note: string }) {
    return (
        <section aria-label={title} className={cardClass}>
            <h2 className="text-base font-bold">{title}</h2>
            <p data-testid="peak-hour" className="call-name digits mt-2 text-4xl">
                {hourText(peak.hour)}
            </p>
            <p className="digits mt-1.5 text-sm text-on-surface-variant">{note}</p>
            <p className="mt-6 text-sm font-semibold">{caption}</p>
            <HourChart bars={bars} peak={peak} label={caption} />
        </section>
    );
}
