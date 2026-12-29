import 'server-only';
import { createHash } from 'crypto';

/** Port of auth/service/AuthText: blank checks, trimming, masking e-mails, hashing codes. */

export const USER_ID_PATTERN = /^[A-Za-z0-9._@-]{3,100}$/;
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const SPECIALS = '!@#$%^&*';

export function maskEmail(email: string | null | undefined): string | null {
  if (email == null || !email.includes('@')) return email ?? null;
  const at = email.indexOf('@');
  const local = email.substring(0, at);
  const keep = Math.min(2, local.length);
  return (
    local.substring(0, keep) +
    '*'.repeat(Math.max(local.length - keep, 3)) +
    email.substring(at)
  );
}

/** SHA-256 hex of the UTF-8 bytes (codes and proofs are stored this way, never in clear). */
export function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Java String.isBlank (whitespace only counts as blank). */
export function isBlank(s: unknown): s is null | undefined | '' {
  return s == null || String(s).trim() === '';
}

/** Trimmed value; null stays null. Non-strings are turned into text first (Map<String,String> bodies). */
export function trim(s: unknown): string | null {
  return s == null ? null : String(s).trim();
}

export function nvl<T extends string | null | undefined>(
  a: string | null | undefined,
  b: T
): string | T {
  return isBlank(a) ? b : (a as string);
}

/** Trimmed company ID, or null when none was given (there is no default company). */
export function org(orgId: unknown): string | null {
  return isBlank(orgId) ? null : String(orgId).trim();
}

/** A body value as Spring bound it into Map<String, String>: text, or null. */
export function str(
  body: Record<string, unknown> | null | undefined,
  key: string
): string | null {
  const v = body?.[key];
  if (v == null) return null;
  return typeof v === 'string'
    ? v
    : typeof v === 'object'
    ? JSON.stringify(v)
    : String(v);
}
