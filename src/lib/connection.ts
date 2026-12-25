import { useSyncExternalStore } from 'react';

/** Berapa kali berturut-turut server tidak menjawab. Satu kegagalan bisa sekadar sinyal tersendat, jadi baru dianggap putus pada yang kedua. */
export const DOWN_AFTER = 2;

let failures = navigator.onLine ? 0 : DOWN_AFTER;
const listeners = new Set<() => void>();

function set(next: number) {
    if (next === failures) return;
    failures = next;
    for (const listener of listeners) listener();
}

export const reportSuccess = () => set(0);
export const reportFailure = () => set(Math.min(failures + 1, DOWN_AFTER));
window.addEventListener('offline', () => set(DOWN_AFTER));

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};

export const useFailures = () => useSyncExternalStore(subscribe, () => failures);
