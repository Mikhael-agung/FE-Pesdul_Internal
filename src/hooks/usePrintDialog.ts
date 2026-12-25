import { useEffect, useRef } from 'react';

/** Buka dialog cetak setelah lembarnya tergambar. `onDone` dipanggil saat dialognya ditutup. */
export function usePrintDialog(onDone: () => void) {
    const onDoneRef = useRef(onDone);
    useEffect(() => {
        onDoneRef.current = onDone;
    });
    useEffect(() => {
        const finish = () => onDoneRef.current();
        window.addEventListener('afterprint', finish);
        // Ditunda supaya lembarnya sudah tergambar, dan StrictMode tidak membuka dialog cetak dua kali.
        const timer = setTimeout(() => window.print());
        return () => {
            clearTimeout(timer);
            window.removeEventListener('afterprint', finish);
        };
    }, []);
}
