import { useId, type ReactNode } from 'react';
import { Alert, buttonGhost, buttonPrimary } from './ui';
import { text } from '../lib/language';

type FieldProps = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined };

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: (props: FieldProps) => ReactNode }) {
    const id = useId();
    const note = error ?? hint;
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-sm font-semibold">
                {label}
            </label>
            {children({ id, 'aria-invalid': !!error, 'aria-describedby': note ? `${id}-note` : undefined })}
            {note && (
                <p id={`${id}-note`} className={`text-sm wrap-anywhere ${error ? 'font-semibold text-error' : 'text-on-surface-variant'}`}>
                    {note}
                </p>
            )}
        </div>
    );
}

/** Pesan umum dan tombol di bawah form dialog. */
export function FormFooter({ error, isBusy, isDisabled, submitLabel = text.common.save, onCancel }: { error?: string; isBusy: boolean; isDisabled?: boolean; submitLabel?: string; onCancel: () => void }) {
    return (
        <>
            {error && <Alert>{error}</Alert>}
            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={onCancel} className={buttonGhost}>
                    {text.common.cancel}
                </button>
                <button type="submit" disabled={isBusy || isDisabled} className={buttonPrimary}>
                    {isBusy ? text.common.saving : submitLabel}
                </button>
            </div>
        </>
    );
}
