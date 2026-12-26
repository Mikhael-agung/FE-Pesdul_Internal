import { useEffect, useRef } from 'react';

/** Fokus pindah ke bagian yang baru muncul, supaya pembaca layar membacanya dan dialog bergulir ke sana. */
export function useFocusOnMount<Target extends HTMLElement>() {
    const ref = useRef<Target>(null);
    useEffect(() => ref.current?.focus(), []);
    return ref;
}
