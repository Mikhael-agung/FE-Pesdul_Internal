import { useEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { EASE_OUT } from '../lib/motion';

/** Angka bergerak dari nilai lama ke nilai baru, supaya terlihat naik atau turun saat rentang diganti. */
export function CountUp({ value, format }: { value: number; format: (amount: number) => string }) {
    const ref = useRef<HTMLSpanElement>(null);
    const shown = useRef(0);
    const reduce = useReducedMotion();

    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        if (reduce) {
            shown.current = value;
            node.textContent = format(value);
            return;
        }
        const controls = animate(shown.current, value, {
            duration: 0.6,
            ease: EASE_OUT,
            onUpdate: (latest) => {
                shown.current = latest;
                node.textContent = format(Math.round(latest));
            },
        });
        return () => controls.stop();
    }, [value, format, reduce]);

    return <span ref={ref}>{format(value)}</span>;
}
