/**
 * Demo data store. Each handler file owns one or more tables: `table('leaves', seedFn)` returns the
 * rows, seeded on first use and kept in localStorage, and `save('leaves')` stores changes.
 * "Reset demo data" (resetMockData) clears everything back to the seed.
 *
 * Everything here is invented: no real people, emails or phone numbers.
 */

const PREFIX = 'cohr-mock:v1:';
const cache = new Map<string, any>();
const seeds = new Map<string, () => any>();

const canStore = () => typeof window !== 'undefined' && !!window.localStorage;

export function table<T = any>(name: string, seed: () => T): T {
  seeds.set(name, seed);
  if (cache.has(name)) return cache.get(name);
  let value: any;
  if (canStore()) {
    try {
      const raw = localStorage.getItem(PREFIX + name);
      if (raw) value = JSON.parse(raw);
    } catch {}
  }
  if (value === undefined) {
    value = seed();
    cache.set(name, value);
    save(name);
  } else cache.set(name, value);
  return value;
}

export function save(name: string) {
  if (!canStore() || !cache.has(name)) return;
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(cache.get(name)));
  } catch {}
}

export function resetMockData() {
  cache.clear();
  if (!canStore()) return;
  Object.keys(localStorage)
    .filter((k) => k.startsWith(PREFIX))
    .forEach((k) => localStorage.removeItem(k));
}

/** Next id for a table of rows with numeric `id` (or another key). */
export function nextId(rows: any[], key = 'id'): number {
  return rows.reduce((m, r) => Math.max(m, Number(r?.[key]) || 0), 0) + 1;
}

// ---------- dates, relative to today so the demo always looks current ----------

const pad = (n: number) => String(n).padStart(2, '0');
/** YYYY-MM-DD in local time. */
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Today plus `n` days, as YYYY-MM-DD. */
export const dayOffset = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return ymd(d);
};
/** Local date-time string like the backend's (YYYY-MM-DDTHH:mm:ss). */
export const dateTime = (dayDelta = 0, hh = 9, mm = 0) =>
  `${dayOffset(dayDelta)}T${pad(hh)}:${pad(mm)}:00`;
export const nowIso = () => {
  const d = new Date();
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(
    d.getSeconds()
  )}`;
};
export const inRange = (
  day: string | undefined | null,
  start?: string,
  end?: string
) =>
  !!day &&
  (!start || day.slice(0, 10) >= start.slice(0, 10)) &&
  (!end || day.slice(0, 10) <= end.slice(0, 10));
/** Working days (Mon–Fri) between two dates, inclusive. */
export function workingDays(start: string, end: string): number {
  let n = 0;
  const d = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  while (d <= e) {
    const w = d.getDay();
    if (w !== 0 && w !== 6) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}
