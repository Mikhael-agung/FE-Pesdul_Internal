import { useSyncExternalStore } from 'react';
import { ENGLISH } from './textEnglish';
import { INDONESIAN, type Text } from './textIndonesian';

export type Language = 'id' | 'en';
const TEXTS: Record<Language, Text> = { id: INDONESIAN, en: ENGLISH };
const LANGUAGE_KEY = 'pesduls_language';

let language: Language = localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'id';
const listeners = new Set<() => void>();

/**
 * Teks dalam bahasa yang sedang dipakai. Isinya berganti saat bahasanya diganti, jadi baca di dalam fungsi atau komponen,
 * jangan disimpan di konstanta luar. App memakai useLanguage, sehingga semua halaman ikut digambar ulang.
 */
export let text: Text = TEXTS[language];
document.documentElement.lang = language;

export function switchLanguage() {
    language = language === 'id' ? 'en' : 'id';
    text = TEXTS[language];
    localStorage.setItem(LANGUAGE_KEY, language);
    document.documentElement.lang = language;
    for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};
const readLanguage = () => language;

export const useLanguage = () => useSyncExternalStore(subscribe, readLanguage);
export const isEnglish = () => language === 'en';
/** Untuk tanggal dan jam. Angka uang tetap ditulis cara Indonesia di kedua bahasa. */
export const dateLocale = () => (language === 'en' ? 'en-GB' : 'id-ID');
