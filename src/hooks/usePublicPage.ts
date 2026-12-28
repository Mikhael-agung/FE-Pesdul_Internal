import { useEffect } from 'react';
import { useNavigationType } from 'react-router-dom';
import { LANDING_TEXT, type LandingText } from '../lib/landingText';
import { switchLanguage, useLanguage } from '../lib/language';

/** Bahasa, judul tab, dan posisi awal untuk halaman yang dibuka sebelum login (halaman depan dan simulasi). */
export function usePublicPage(titleOf: (text: LandingText) => string) {
    const language = useLanguage();
    const navigationType = useNavigationType();
    const text = LANDING_TEXT[language];
    const title = titleOf(text);

    useEffect(() => {
        const previous = document.title;
        document.title = title;
        return () => {
            document.title = previous;
        };
    }, [title]);

    // Tombol kembali di browser (POP) mengembalikan posisi gulirnya sendiri.
    useEffect(() => {
        if (navigationType !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
    }, [navigationType]);

    return { language, text, switchLanguage };
}
