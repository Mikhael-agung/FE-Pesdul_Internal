import { useEffect, type ReactNode, useRef } from 'react';
import type { OrderStatus, OrderType } from '../lib/types';
import { STATUS_LABEL, typeLabel } from '../lib/format';
import { createPortal } from 'react-dom';

export const btnPrimary =
    'inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-headline text-sm font-bold text-on-primary shadow-sm transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';
export const btnGhost =
    'inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-surface-container-high px-4 text-sm font-semibold text-on-surface transition-all hover:bg-surface-container active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';
export const inputCls =
    'h-11 w-full rounded-xl bg-surface-container-low px-3 text-sm placeholder:text-outline focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary';

export function Icon({ name, size }: { name: string; size?: number }) {
    return (
        <span className="icon" style={size ? { fontSize: size } : undefined} aria-hidden>
            {name}
        </span>
    );
}

const STATUS_COLOR: Record<OrderStatus, string> = {
    pending_payment: 'bg-amber-100 text-amber-800',
    paid: 'bg-blue-100 text-blue-800',
    cooking: 'bg-orange-100 text-orange-800',
    done: 'bg-green-100 text-green-800',
    picked_up: 'bg-slate-200 text-slate-700',
    expired: 'bg-error-container text-on-error-container',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
    return (
        <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_COLOR[status]}`}>
            {STATUS_LABEL[status]}
        </span>
    );
}

export function TypeBadge({ type, large }: { type: OrderType; large?: boolean }) {
    const dine = type === 'dine_in';
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full font-bold ${large ? 'px-3 py-1.5 text-sm' : 'px-2.5 py-1 text-[11px]'
                } ${dine ? 'bg-primary text-on-primary' : 'bg-inverse-surface text-white'}`}
        >
            <Icon name={dine ? 'restaurant' : 'takeout_dining'} size={large ? 18 : 14} />
            {typeLabel(type)}
        </span>
    );
}

export function Loading({ text = 'Memuat...' }: { text?: string }) {
    return <p className="py-10 text-center text-sm text-on-surface-variant">{text}</p>;
}

export function ErrorBox({ text = 'Gagal memuat data.', onRetry }: { text?: string; onRetry?: () => void }) {
    return (
        <div className="py-10 text-center text-sm text-error">
            {text}
            {onRetry && (
                <div className="mt-3">
                    <button onClick={onRetry} className={btnGhost}>
                        Coba lagi
                    </button>
                </div>
            )}
        </div>
    );
}

export function Empty({ icon = 'inbox', text }: { icon?: string; text: string }) {
    return (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-on-surface-variant">
            <span className="icon text-outline" style={{ fontSize: 36 }}>
                {icon}
            </span>
            {text}
        </div>
    );
}

export function Alert({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
    return (
        <p
            role="alert"
            className={`rounded-lg p-3 text-xs ${tone === 'error' ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-on-surface'
                }`}
        >
            {children}
        </p>
    );
}

const FOCUSABLE_SELECTORS =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';



export function Modal({
    title,
    onClose,
    children,
    wide,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
    wide?: boolean;
}) {

    const dialogRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
    });

    // Buka: fokus masuk ke dialog dan konten belakang dibuat inert. Tutup: fokus kembali ke elemen semula.
    useEffect(() => {
        const previouslyFocusedElement = document.activeElement as HTMLElement | null;
        const appRoot = document.getElementById('root');
        const wasAlreadyInert = appRoot?.hasAttribute('inert') ?? false;
        appRoot?.setAttribute('inert', '');
        dialogRef.current?.focus();
        return () => {
            if (!wasAlreadyInert) appRoot?.removeAttribute('inert');
            previouslyFocusedElement?.focus();
        };
    }, []);

    // Escape menutup; Tab dan Shift+Tab berputar di dalam dialog.
    useEffect(() => {
        const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
            if (keyboardEvent.key === 'Escape') {
                onCloseRef.current();
                return;
            }
            if (keyboardEvent.key !== 'Tab') return;
            const dialog = dialogRef.current;
            if (!dialog) return;
            const focusableElements = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS));
            if (focusableElements.length === 0) {
                keyboardEvent.preventDefault();
                dialog.focus();
                return;
            }
            const firstElement = focusableElements[0];
            const lastElement = focusableElements[focusableElements.length - 1];
            const activeElement = document.activeElement;
            if (keyboardEvent.shiftKey && (activeElement === firstElement || activeElement === dialog)) {
                keyboardEvent.preventDefault();
                lastElement.focus();
            } else if (!keyboardEvent.shiftKey && activeElement === lastElement) {
                keyboardEvent.preventDefault();
                firstElement.focus();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);


    return createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                onClick={(clickEvent) => clickEvent.stopPropagation()}
                className={`max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-surface-container-lowest p-5 shadow-xl focus:outline-none sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
            >
                <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="font-headline text-lg font-extrabold">{title}</h2>
                    <button onClick={onClose} aria-label="Tutup" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-container-high">
                        <Icon name="close" />
                    </button>
                </div>
                {children}
            </div>
        </div>,
        document.body,
    );
}


export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-primary' : 'bg-outline-variant'}`}
        >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
    );
}
