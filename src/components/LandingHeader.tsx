import { Link } from 'react-router-dom';
import type { LandingText } from '../lib/landingText';
import type { Language } from '../lib/language';
import { loginPath } from '../lib/session';
import { BrandMark } from './BrandMark';
import { Icon } from './ui';

const PRODUCT = { name: 'Pesduls', logo_url: null };

export function LandingHeader({ text, language, onSwitchLanguage, isDark = false }: { text: LandingText; language: Language; onSwitchLanguage: () => void; isDark?: boolean }) {
    return (
        <header className="flex items-center gap-2">
            <Link to="/" aria-label={text.homeLink} className="mr-auto flex h-11 items-center gap-2.5 rounded-lg text-lg font-bold">
                <BrandMark company={PRODUCT} size={36} />
                {PRODUCT.name}
            </Link>
            <button type="button" onClick={onSwitchLanguage} aria-label={text.switchLanguage} className={`press flex h-11 items-center gap-1.5 rounded-lg px-3 text-[15px] font-semibold ${isDark ? 'hover:bg-inverse-surface' : 'hover:bg-surface-container-high'}`}>
                <Icon name="language" />
                {language === 'id' ? 'EN' : 'ID'}
            </button>
            <Link to={loginPath()} className={`press flex h-11 items-center rounded-lg px-4 text-[15px] font-semibold ${isDark ? 'bg-inverse-surface hover:bg-on-surface-variant' : 'bg-surface-container-high hover:bg-outline-variant'}`}>{text.signIn}</Link>
        </header>
    );
}
