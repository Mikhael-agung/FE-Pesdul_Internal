import { useId } from 'react';

export type Choice<Id extends string> = { id: Id; label: string };

/** Tidak ada yang terpilih dari awal: pilihan bawaan membuat kasir lupa menggantinya. */
export function ChoiceTiles<Id extends string>({ question, options, value, onChange }: { question: string; options: Choice<Id>[]; value: Id | null; onChange: (id: Id) => void }) {
    const questionId = useId();
    return (
        <div className="flex flex-col gap-2">
            <p id={questionId} className="font-bold">
                {question}
            </p>
            <div role="radiogroup" aria-labelledby={questionId} className="grid grid-cols-3 gap-2">
                {options.map(({ id, label }) => (
                    <label key={id} className={`flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-lg px-1 font-bold ${value === id ? 'bg-secondary-fixed ring-2 ring-primary' : 'bg-surface-container-low'}`}>
                        <input type="radio" name={questionId} checked={value === id} onChange={() => onChange(id)} className="h-5 w-5 shrink-0 accent-primary" />
                        {label}
                    </label>
                ))}
            </div>
        </div>
    );
}
