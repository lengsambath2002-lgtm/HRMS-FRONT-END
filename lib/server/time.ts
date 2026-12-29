import 'server-only';
import { env } from './env';

/**
 * Java's LocalDateTime.now() / LocalDate.now() used the server's zone. Vercel runs in UTC, so every
 * "now" and "today" goes through these helpers, in APP_TIME_ZONE (Asia/Phnom_Penh by default).
 */
function parts(d: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const p = Object.fromEntries(
    f.formatToParts(d).map((x) => [x.type, x.value])
  );
  return p as Record<
    'year' | 'month' | 'day' | 'hour' | 'minute' | 'second',
    string
  >;
}

/** "2026-12-28T09:30:15.123", the same format Jackson wrote for LocalDateTime. */
export function nowLocal(timeZone = env.timeZone): string {
  const d = new Date();
  const p = parts(d, timeZone);
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}.${ms}`;
}

/** "2026-12-28" in the app's zone. */
export function todayLocal(timeZone = env.timeZone): string {
  const p = parts(new Date(), timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}
