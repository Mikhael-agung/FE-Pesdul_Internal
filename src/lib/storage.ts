/** Data di localStorage yang dipantau React, termasuk kalau diubah tab lain. */
const listeners = new Set<() => void>();
const parsed = new Map<string, { raw: string | null; value: unknown }>();

/** Nilainya harus sama selama isinya sama, syarat useSyncExternalStore. */
export function read<Value>(key: string, fallback: Value): Value {
    const raw = localStorage.getItem(key);
    const hit = parsed.get(key);
    if (hit && hit.raw === raw) return hit.value as Value;
    let value = fallback;
    try {
        if (raw) value = JSON.parse(raw) as Value;
    } catch {
        /* rusak: anggap kosong */
    }
    parsed.set(key, { raw, value });
    return value;
}

export function notify() {
    for (const listener of listeners) listener();
}

export function write(key: string, value: unknown) {
    localStorage.setItem(key, JSON.stringify(value));
    notify();
}

export function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}
