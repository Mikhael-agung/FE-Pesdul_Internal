import { useEffect, useRef, useState } from 'react';

/** Lebar elemen di layar, untuk grafik yang menyesuaikan isinya dengan tempat yang ada. */
export function useWidth<Box extends HTMLElement>() {
    const boxRef = useRef<Box>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(box);
        return () => observer.disconnect();
    }, []);
    return [boxRef, width] as const;
}
