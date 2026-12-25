import { useSyncExternalStore } from 'react';

/** Berapa kali berturut-turut server tidak menjawab. Satu kegagalan bisa sekadar sinyal tersendat, jadi baru dianggap putus pada yang kedua. */
const DOWN_AFTER = 2;
/** Permintaan yang gagal hampir bersamaan, termasuk percobaan ulangnya, berasal dari satu gangguan. */
const SAME_FAILURE_MS = 1_500;

let failures = navigator.onLine ? 0 : DOWN_AFTER;
let hasAnswered = false;
let countedAt = -Infinity;
const listeners = new Set<() => void>();

function set(nextFailures: number, nextHasAnswered: boolean) {
    if (nextFailures === failures && nextHasAnswered === hasAnswered) return;
    failures = nextFailures;
    hasAnswered = nextHasAnswered;
    for (const listener of listeners) listener();
}

export const reportSuccess = () => {
    countedAt = -Infinity;
    set(0, true);
};
export const reportFailure = () => {
    if (performance.now() - countedAt < SAME_FAILURE_MS) return;
    countedAt = performance.now();
    set(Math.min(failures + 1, DOWN_AFTER), hasAnswered);
};
window.addEventListener('offline', reportFailure);

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};

export const useFailures = () => useSyncExternalStore(subscribe, () => failures);
export const useIsDown = () => useFailures() >= DOWN_AFTER;
/** Server terbukti menjawab. Beda dengan "belum gagal": app yang baru dibuka belum tahu apa-apa. */
export const useIsConnected = () => useSyncExternalStore(subscribe, () => hasAnswered && failures === 0);

/** Login butuh server, jadi kasir yang keluar sekarang terkunci di luar. */
export const LOCKED_OUT_TEXT = 'Server tidak bisa dihubungi. Kalau keluar sekarang, kamu baru bisa masuk lagi setelah server tersambung.';
