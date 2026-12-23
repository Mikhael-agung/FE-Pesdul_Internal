import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { rupiah } from '../lib/format';
import { EASE_OUT } from '../lib/motion';
import type { Bucket } from '../lib/report';

const HEIGHT = 300;
const PAD = { top: 16, right: 20, bottom: 32, left: 60 };
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

type XY = { x: number; y: number };

/** Kurva halus yang tidak pernah melewati nilai datanya (monotone cubic). */
function smoothPath(points: XY[]) {
    if (points.length === 0) return '';
    const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
    const tangents = points.map((_, i) => {
        const before = slopes[i - 1] ?? slopes[i] ?? 0;
        const after = slopes[i] ?? before;
        return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    });
    return points.reduce((path, p, i) => {
        if (i === 0) return `M${p.x},${p.y}`;
        const prev = points[i - 1];
        const third = (p.x - prev.x) / 3;
        return `${path}C${prev.x + third},${prev.y + tangents[i - 1] * third} ${p.x - third},${p.y - tangents[i] * third} ${p.x},${p.y}`;
    }, '');
}

/** Batas atas dan jarak garis bantu yang bulat. */
function scaleFor(max: number) {
    const rough = Math.max(max, 1) / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough);
    const count = Math.max(1, Math.ceil(max / step));
    return { top: step * count, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) };
}

export function RevenueChart({ data, previous }: { data: Bucket[]; previous?: Bucket[] }) {
    const id = useId();
    const boxRef = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    const [hovered, setHovered] = useState<number | null>(null);

    useEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(box);
        return () => observer.disconnect();
    }, []);

    const plotWidth = Math.max(0, width - PAD.left - PAD.right);
    const baseline = HEIGHT - PAD.bottom;
    const { top, ticks } = scaleFor(Math.max(...data.map((b) => b.revenue), ...(previous ?? []).map((b) => b.revenue)));
    const xAt = (i: number) => PAD.left + (data.length === 1 ? plotWidth / 2 : (i / (data.length - 1)) * plotWidth);
    const yAt = (value: number) => baseline - (value / top) * (baseline - PAD.top);
    const toPoints = (buckets: Bucket[]) => buckets.map((b, i) => ({ x: xAt(i), y: yAt(b.revenue) }));
    const points = toPoints(data);
    const line = smoothPath(points);
    const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(plotWidth / 76))));

    const track = (e: PointerEvent) => {
        const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
        const ratio = plotWidth ? (x - PAD.left) / plotWidth : 0;
        setHovered(Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1)))));
    };

    const active = hovered !== null ? data[hovered] : undefined;
    const activeX = hovered !== null ? xAt(hovered) : 0;
    const before = hovered !== null ? previous?.[hovered] : undefined;

    return (
        <div ref={boxRef} className="relative touch-pan-y" style={{ height: HEIGHT }} onPointerMove={track} onPointerDown={track} onPointerLeave={() => setHovered(null)}>
            {width > 0 && (
                <svg width={width} height={HEIGHT} role="img" aria-label="Grafik pendapatan. Angka lengkap ada di tabel rincian." className="block">
                    <defs>
                        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="var(--color-ember)" stopOpacity="0.38" />
                            <stop offset="1" stopColor="var(--color-ember)" stopOpacity="0" />
                        </linearGradient>
                        <clipPath id={`${id}-reveal`}>
                            <motion.rect
                                key={`${data[0]?.key}-${data.length}`}
                                x={0}
                                y={0}
                                width={width}
                                height={HEIGHT}
                                style={{ originX: 0 }}
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{ duration: 0.8, ease: EASE_OUT }}
                            />
                        </clipPath>
                    </defs>

                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={PAD.left} x2={width - PAD.right} y1={yAt(t)} y2={yAt(t)} stroke="#fff" strokeOpacity={t === 0 ? 0.28 : 0.09} />
                            <text x={PAD.left - 12} y={yAt(t) + 4} textAnchor="end" fontSize="12" fill="#fff" fillOpacity="0.68" className="digits">
                                {compact.format(t)}
                            </text>
                        </g>
                    ))}
                    {data.map((b, i) =>
                        i % labelEvery === 0 ? (
                            <text key={b.key} x={xAt(i)} y={HEIGHT - 8} textAnchor="middle" fontSize="12" fill="#fff" fillOpacity="0.68">
                                {b.label}
                            </text>
                        ) : null,
                    )}

                    <g clipPath={`url(#${id}-reveal)`}>
                        {previous && <path d={smoothPath(toPoints(previous))} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 5" />}
                        <path d={`${line}L${points.at(-1)?.x},${baseline}L${points[0]?.x},${baseline}Z`} fill={`url(#${id}-fill)`} />
                        <path d={line} fill="none" stroke="var(--color-ember)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        {points.length === 1 && <circle cx={points[0].x} cy={points[0].y} r="5" fill="var(--color-ember)" />}
                    </g>

                    {active && (
                        <g pointerEvents="none">
                            <line x1={activeX} x2={activeX} y1={PAD.top} y2={baseline} stroke="#fff" strokeOpacity="0.4" />
                            <circle cx={activeX} cy={yAt(active.revenue)} r="6" fill="var(--color-ember)" stroke="var(--color-night)" strokeWidth="3" />
                        </g>
                    )}
                </svg>
            )}
            {active && (
                <div
                    className="digits pointer-events-none absolute top-1 w-48 rounded-lg bg-white p-3 text-sm text-on-surface shadow-lg"
                    style={{ transform: `translateX(${activeX + 212 > width ? activeX - 204 : activeX + 12}px)` }}
                >
                    <p className="text-on-surface-variant">{active.title}</p>
                    <p className="mt-0.5 text-lg font-extrabold">{rupiah(active.revenue)}</p>
                    <p>{active.orders} pesanan</p>
                    {before && <p className="mt-1.5 border-t border-surface-container-high pt-1.5 text-on-surface-variant">Sebelumnya {rupiah(before.revenue)}</p>}
                </div>
            )}
        </div>
    );
}
