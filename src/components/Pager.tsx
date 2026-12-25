import type { PageMeta } from '../lib/types';
import { buttonGhost } from './ui';

export function Pager({ meta, page, onChange }: { meta: PageMeta | undefined; page: number; onChange: (page: number) => void }) {
    if (!meta || meta.last_page <= 1) return null;
    return (
        <div className="flex items-center justify-between gap-2">
            <button onClick={() => onChange(page - 1)} disabled={page <= 1} className={buttonGhost}>
                Sebelumnya
            </button>
            <span className="text-center text-sm text-on-surface-variant">
                Halaman {meta.current_page} dari {meta.last_page}
            </span>
            <button onClick={() => onChange(page + 1)} disabled={page >= meta.last_page} className={buttonGhost}>
                Berikutnya
            </button>
        </div>
    );
}
