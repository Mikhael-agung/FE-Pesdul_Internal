import { Icon, inputClass } from './ui';

export function MenuSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    return (
        <div className="relative w-full">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-on-surface-variant">
                <Icon name="search" />
            </span>
            <input type="search" value={value} onChange={(event) => onChange(event.target.value)} maxLength={120} placeholder="Cari menu" aria-label="Cari menu" className={`${inputClass} pl-11`} />
        </div>
    );
}
