export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** Tiket berpindah tempat: cepat, tanpa memantul. */
export const TICKET_MOVE = { type: 'spring', duration: 0.45, bounce: 0 } as const;

/** Tiket baru keluar dari balik rel. */
export const DROP_IN = { y: -56, opacity: 0 };

/** Tiket yang selesai diurus tersobek dari rel. */
export const TEAR_OFF = { zIndex: 1, y: 40, rotate: 3, opacity: 0, pointerEvents: 'none', transition: { duration: 0.24, ease: EASE_OUT } } as const;
