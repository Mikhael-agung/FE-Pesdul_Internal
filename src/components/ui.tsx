import { useEffect, type ReactNode, useRef } from 'react';
import type { OrderStatus, OrderType } from '../lib/types';
import { statusLabels, typeLabel } from '../lib/format';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { EASE_OUT } from '../lib/motion';
import { text } from '../lib/language';

export const buttonPrimary =
    'inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary-container px-5 text-[15px] font-bold text-on-primary press hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50';
export const buttonGhost =
    'inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-surface-container-high px-4 text-[15px] font-semibold text-on-surface press hover:bg-outline-variant disabled:cursor-not-allowed disabled:opacity-50';
export const inputClass =
    'h-11 w-full rounded-lg border border-outline bg-surface-container-lowest px-3 text-base sm:text-[15px] placeholder:text-outline focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary';

/** Tombol tambah dan kurangi jumlah. */
export const stepButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40';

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
    cooking: 'bg-secondary-fixed text-primary',
    done: 'bg-ready-container text-ready',
    picked_up: 'bg-surface-container-high text-on-surface',
    refunded: 'bg-violet-100 text-violet-800',
    expired: 'bg-error-container text-on-error-container',
    cancelled: 'bg-error-container text-on-error-container',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
    return (
        <span className={`inline-block rounded px-2.5 py-1 text-xs font-bold ${STATUS_COLOR[status]}`}>
            {statusLabels()[status]}
        </span>
    );
}

export function TypeBadge({ type, large }: { type: OrderType; large?: boolean }) {
    const dine = type === 'dine_in';
    return (
        <span
            className={`inline-flex items-center gap-1 rounded font-bold ${large ? 'px-2.5 py-1.5 text-sm' : 'px-2 py-1 text-xs'
                } ${dine ? 'bg-surface-container-high text-on-surface' : 'bg-inverse-surface text-white'}`}
        >
            <Icon name={dine ? 'restaurant' : 'takeout_dining'} size={large ? 18 : 14} />
            {typeLabel(type)}
        </span>
    );
}

/** Meja, atau titik QR untuk takeaway. Kosong bila pesanan tidak datang dari scan QR. */
export function TableBadge({ number, type, large }: { number: string | null | undefined; type: OrderType; large?: boolean }) {
    if (!number) return null;
    return (
        <span className={`digits inline-flex items-center rounded border-2 border-on-surface font-extrabold text-on-surface ${large ? 'px-2 py-0.5 text-lg' : 'px-1.5 text-sm'}`}>
            {type === 'dine_in' ? text.common.table : text.common.point} {number}
        </span>
    );
}

export function Loading({ text: label = text.common.loading }: { text?: string }) {
    return <p className="py-10 text-center text-sm text-on-surface-variant">{label}</p>;
}

export function ErrorBox({ text: message = text.common.loadFailed, onRetry }: { text?: string; onRetry?: () => void }) {
    return (
        <div className="py-10 text-center text-sm text-error">
            {message}
            {onRetry && (
                <div className="mt-3">
                    <button onClick={onRetry} className={buttonGhost}>
                        {text.common.retry}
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
            className={`rounded-md p-3 text-sm ${tone === 'error' ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-on-surface'
                }`}
        >
            {children}
        </p>
    );
}

const FOCUSABLE_SELECTORS =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';


/** Daftar pilihan sedang terbuka: Escape atau klik di luar hanya menutup daftarnya, bukan dialognya. */
const isPickerOpen = () => CSS.supports('selector(select:open)') && document.querySelector('select:open') !== null;

export function Modal({
    title,
    onClose,
    children,
    wide,
    persistent,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
    wide?: boolean;
    /** Escape dan klik di luar tidak menutup, untuk isi yang tidak bisa dibuka lagi. */
    persistent?: boolean;
}) {

    const dialogRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    // Dicatat saat ditekan, karena daftarnya sudah tertutup waktu klik sampai.
    const hadPickerOpen = useRef(false);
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
            // Dialog di atas dialog, misalnya pengaturan printer: hanya yang paling atas yang menanggapi.
            if (Array.from(document.querySelectorAll('[role="dialog"]')).at(-1) !== dialogRef.current) return;
            if (keyboardEvent.key === 'Escape') {
                if (!persistent && !isPickerOpen()) onCloseRef.current();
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
    }, [persistent]);


    return createPortal(
        <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center bg-inverse-surface/60 p-0 sm:items-center sm:p-4"
            onPointerDownCapture={() => {
                hadPickerOpen.current = isPickerOpen();
            }}
            onClick={() => {
                if (!persistent && !hadPickerOpen.current) onClose();
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
        >
            <motion.div
                ref={dialogRef}
                initial={{ y: 28 }}
                animate={{ y: 0 }}
                exit={{ y: 16 }}
                transition={{ duration: 0.26, ease: EASE_OUT }}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                onClick={(clickEvent) => clickEvent.stopPropagation()}
                className={`max-h-[90dvh] w-full overflow-y-auto rounded-t-xl bg-surface-container-lowest p-5 shadow-xl focus:outline-none sm:rounded-lg ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
            >
                <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="font-headline text-lg font-extrabold">{title}</h2>
                    <button onClick={onClose} aria-label={text.common.close} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-container-high">
                        <Icon name="close" />
                    </button>
                </div>
                {children}
            </motion.div>
        </motion.div>,
        document.body,
    );
}


export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (isChecked: boolean) => void; label: string; disabled?: boolean }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-primary-container' : 'bg-outline-variant'}`}
        >
            <span className={`absolute top-0.5 h-6 w-6 left-0.5 rounded-full bg-white shadow transition-transform duration-150 ${checked ? 'translate-x-5' : ''}`} />
        </button>
    );
}
