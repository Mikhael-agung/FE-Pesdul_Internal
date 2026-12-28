import { useEffect, useState } from 'react';
import { useNavigationType } from 'react-router-dom';
import { LANDING_TEXT, readLanguage, saveLanguage, type LandingText } from '../lib/landingText';

/** Bahasa, judul tab, dan posisi awal untuk halaman yang dibuka sebelum login (halaman depan dan simulasi). */
export function usePublicPage(titleOf: (text: LandingText) => string) {
    const [language, setLanguage] = useState(readLanguage);
    const navigationType = useNavigationType();
    const text = LANDING_TEXT[language];
    const title = titleOf(text);

    const switchLanguage = () => {
        const next = language === 'id' ? 'en' : 'id';
        saveLanguage(next);
        setLanguage(next);
    };

    useEffect(() => {
        const page = document.documentElement;
        const previous = { title: document.title, language: page.lang };
        document.title = title;
        page.lang = language;
        return () => {
            document.title = previous.title;
            page.lang = previous.language;
        };
    }, [language, title]);

    // Tombol kembali di browser (POP) mengembalikan posisi gulirnya sendiri.
    useEffect(() => {
        if (navigationType !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
    }, [navigationType]);

    return { language, text, switchLanguage };
}
