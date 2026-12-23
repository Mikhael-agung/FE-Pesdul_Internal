import { friendlyError, parseError } from './api';

/** Pisahkan pesan BE: yang milik satu isian tampil di isiannya, sisanya jadi pesan umum. */
export function formErrors(error: unknown, fields: string[], messages?: Record<string, string>) {
  if (!error) return { of: () => undefined, general: '' };
  const errors = parseError(error).errors ?? {};
  const others = Object.entries(errors).filter(([key]) => !fields.includes(key)).flatMap(([, list]) => list);
  const hasFieldError = fields.some((key) => errors[key]);
  return {
    of: (field: string) => errors[field]?.[0],
    general: others.join(' ') || (hasFieldError ? '' : friendlyError(error, messages)),
  };
}
