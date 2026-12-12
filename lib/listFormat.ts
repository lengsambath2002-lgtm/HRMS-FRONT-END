/** Date and time formatting for the list pages, in the chosen language. */
import type { Lang } from '@/lib/i18n/messages';
import { formatDate } from '@/lib/i18n/tableKm';

// Khmer goes through formatDate: Chrome and Android WebView have no Khmer date data and would
// show US English ("Sat, Dec 12, 2026") for toLocaleDateString('km-KH').

/** "2026-12-11" → a Date at local midnight (no time-zone shift). */
export function parseDay(iso?: string | null): Date | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('T')[0].split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}

/** 11 Dec 2026 (EN) / Khmer equivalent. */
export function fmtDay(
  iso: string | null | undefined,
  lang: Lang | string,
  withYear = true
) {
  const d = parseDay(iso);
  if (!d) return '—';
  return formatDate(d, lang, {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {})
  });
}

/** Weekday name, short. */
export function fmtWeekday(
  iso: string | null | undefined,
  lang: Lang | string
) {
  const d = parseDay(iso);
  return d ? formatDate(d, lang, { weekday: 'short' }) : '';
}

/** "11 – 14 Dec 2026", or one day when start = end. */
export function fmtRange(
  start: string | null | undefined,
  end: string | null | undefined,
  lang: Lang | string
) {
  if (!start) return '—';
  if (!end || end === start) return fmtDay(start, lang);
  const a = parseDay(start),
    b = parseDay(end);
  if (a && b && a.getFullYear() === b.getFullYear())
    return `${fmtDay(start, lang, false)} – ${fmtDay(end, lang)}`;
  return `${fmtDay(start, lang)} – ${fmtDay(end, lang)}`;
}

/** "08:05:00" → "08:05"; empty → "—". */
export function fmtTime(t?: string | null) {
  if (!t) return '—';
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : t;
}

/** Month label, e.g. "December 2026". */
export function fmtMonth(year: number, month0: number, lang: Lang | string) {
  return formatDate(new Date(year, month0, 1), lang, {
    month: 'long',
    year: 'numeric'
  });
}

/** yyyy-mm-dd of a local date. */
export function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}
