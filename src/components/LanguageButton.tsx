import { switchLanguage, text, useLanguage } from '../lib/language';
import { Icon } from './ui';

/** Menampilkan bahasa tujuan, bukan bahasa yang sedang dipakai. Warnanya mengikuti tempatnya. */
export function LanguageButton({ className }: { className: string }) {
    const language = useLanguage();
    return (
        <button type="button" onClick={switchLanguage} aria-label={text.common.switchLanguage} className={`press flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 px-2 text-sm font-bold ${className}`}>
            <span className="contents max-sm:hidden">
                <Icon name="language" />
            </span>
            {language === 'id' ? 'EN' : 'ID'}
        </button>
    );
}
