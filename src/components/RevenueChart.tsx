import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { rupiah } from '../lib/format';
import { EASE_OUT } from '../lib/motion';
import type { Bucket } from '../lib/report';

const HEIGHT = 300;
const PAD = { top: 16, right: 20, bottom: 32, left: 60 };
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

type Point = { left: number; top: number };

/** Kurva halus yang tidak pernah melewati nilai datanya (monotone cubic). */
function smoothPath(points: Point[]) {
    if (points.length === 0) return '';
    const slopes = points.slice(1).map((point, index) => (point.top - points[index].top) / (point.left - points[index].left));
    const tangents = points.map((_point, index) => {
        const before = slopes[index - 1] ?? slopes[index] ?? 0;
        const after = slopes[index] ?? before;
        return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    });
    return points.reduce((path, point, index) => {
        if (index === 0) return `M${point.left},${point.top}`;
        const previousPoint = points[index - 1];
        const third = (point.left - previousPoint.left) / 3;
        return `${path}C${previousPoint.left + third},${previousPoint.top + tangents[index - 1] * third} ${point.left - third},${point.top - tangents[index] * third} ${point.left},${point.top}`;
    }, '');
}

/** Batas atas dan jarak garis bantu yang bulat. */
function scaleFor(max: number) {
    const rough = Math.max(max, 1) / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(1, [1, 2, 2.5, 5, 10].map((multiplier) => multiplier * power).find((candidate) => candidate >= rough) ?? rough);
    const count = Math.max(1, Math.ceil(max / step));
    return { top: step * count, ticks: Array.from({ length: count + 1 }, (_unused, index) => index * step) };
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
    const { top, ticks } = scaleFor(Math.max(...data.map((bucket) => bucket.revenue), ...(previous ?? []).map((bucket) => bucket.revenue)));
    const leftAt = (index: number) => PAD.left + (data.length === 1 ? plotWidth / 2 : (index / (data.length - 1)) * plotWidth);
    const topAt = (value: number) => baseline - (value / top) * (baseline - PAD.top);
    const toPoints = (buckets: Bucket[]) => buckets.map((bucket, index) => ({ left: leftAt(index), top: topAt(bucket.revenue) }));
    const points = toPoints(data);
    const line = smoothPath(points);
    const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(plotWidth / 76))));

    const track = (event: PointerEvent) => {
        const pointerLeft = event.clientX - event.currentTarget.getBoundingClientRect().left;
        const ratio = plotWidth ? (pointerLeft - PAD.left) / plotWidth : 0;
        setHovered(Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1)))));
    };

    const active = hovered !== null ? data[hovered] : undefined;
    const activeLeft = hovered !== null ? leftAt(hovered) : 0;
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

                    {ticks.map((tick) => (
                        <g key={tick}>
                            <line x1={PAD.left} x2={width - PAD.right} y1={topAt(tick)} y2={topAt(tick)} stroke="#fff" strokeOpacity={tick === 0 ? 0.28 : 0.09} />
                            <text x={PAD.left - 12} y={topAt(tick) + 4} textAnchor="end" fontSize="12" fill="#fff" fillOpacity="0.68" className="digits">
                                {compact.format(tick)}
                            </text>
                        </g>
                    ))}
                    {data.map((bucket, index) =>
                        index % labelEvery === 0 ? (
                            <text key={bucket.key} x={leftAt(index)} y={HEIGHT - 8} textAnchor="middle" fontSize="12" fill="#fff" fillOpacity="0.68">
                                {bucket.label}
                            </text>
                        ) : null,
                    )}

                    <g clipPath={`url(#${id}-reveal)`}>
                        {previous && <path d={smoothPath(toPoints(previous))} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 5" />}
                        <path d={`${line}L${points.at(-1)?.left},${baseline}L${points[0]?.left},${baseline}Z`} fill={`url(#${id}-fill)`} />
                        <path d={line} fill="none" stroke="var(--color-ember)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        {points.length === 1 && <circle cx={points[0].left} cy={points[0].top} r="5" fill="var(--color-ember)" />}
                    </g>

                    {active && (
                        <g pointerEvents="none">
                            <line x1={activeLeft} x2={activeLeft} y1={PAD.top} y2={baseline} stroke="#fff" strokeOpacity="0.4" />
                            <circle cx={activeLeft} cy={topAt(active.revenue)} r="6" fill="var(--color-ember)" stroke="var(--color-night)" strokeWidth="3" />
                        </g>
                    )}
                </svg>
            )}
            {active && (
                <div
                    className="digits pointer-events-none absolute top-1 w-48 rounded-lg bg-white p-3 text-sm text-on-surface shadow-lg"
                    style={{ transform: `translateX(${activeLeft + 212 > width ? activeLeft - 204 : activeLeft + 12}px)` }}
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
