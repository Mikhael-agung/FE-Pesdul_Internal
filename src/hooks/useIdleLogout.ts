import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { markIdleLogout, readLastActive, saveLastActive } from '../lib/session';

const LIMIT_MS = 30 * 60_000;
const WARNING_MS = 60_000;
const CHECK_MS = 1_000;
/** Gerakan mouse datang puluhan kali per detik, tidak perlu semuanya ditulis. */
const WRITE_EVERY_MS = 5_000;
const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * Keluar otomatis setelah 30 menit tanpa sentuhan. Waktunya dibagi semua tab, dan tetap dihitung saat laptop tidur
 * atau browser ditutup. Mengembalikan true di menit terakhir.
 */
export function useIdleLogout(logout: () => Promise<void>) {
    const [isEnding, setIsEnding] = useState(false);
    const hasExpired = useRef(false);

    const check = useEffectEvent(() => {
        const idle = Date.now() - readLastActive();
        if (idle < LIMIT_MS) return setIsEnding(idle >= LIMIT_MS - WARNING_MS);
        if (hasExpired.current) return;
        hasExpired.current = true;
        markIdleLogout();
        logout();
    });
    const touch = useEffectEvent(() => {
        const idle = Date.now() - readLastActive();
        // Sentuhan pertama setelah lewat batas tidak boleh menghidupkan lagi sesi yang seharusnya sudah berakhir.
        if (idle >= LIMIT_MS) return check();
        if (idle < WRITE_EVERY_MS) return;
        saveLastActive();
        setIsEnding(false);
    });

    useEffect(() => {
        const onActivity = () => touch();
        const onCheck = () => check();
        onCheck();
        const timer = setInterval(onCheck, CHECK_MS);
        document.addEventListener('visibilitychange', onCheck);
        for (const type of ACTIVITY) window.addEventListener(type, onActivity, { capture: true, passive: true });
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onCheck);
            for (const type of ACTIVITY) window.removeEventListener(type, onActivity, { capture: true });
        };
    }, []);

    return isEnding;
}
