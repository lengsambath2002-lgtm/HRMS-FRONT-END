/**
 * What one attendance day "is", shared by My attendance, Team attendance and one person's page, so the
 * same day gets the same word, colour and icon everywhere (colours come from lib/ui/status).
 *
 * The backend's flags decide (they also know about half-day leave, flexible hours and the grace
 * minute): lateIn, missIn, earlyOut, missOut. Weekends and holidays count nothing.
 *
 * Times: the server works in the company's zone (Asia/Phnom_Penh, UTC+7). `appNow()` gives that wall
 * clock as a local Date, so "today", the live clock and "worked so far" are right even on a computer or
 * phone set to another zone.
 */
import { statusTone, type Tone } from '@/lib/ui/status';

export type AttDay = {
  id?: number | string;
  date: string;
  loginId?: string;
  fullName?: string;
  internalId?: string;
  departmentName?: string;
  startTime?: string | null;
  endTime?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  lateIn?: number;
  missIn?: number;
  earlyOut?: number;
  missOut?: number;
  lateTime?: string | null;
  earlyOutTime?: string | null;
  expDay?: string | null;
  reason?: string | null;
  dayName?: string | null;
  dayOfWeek?: string | null;
  holiday?: string | null;
  scanTimeIn?: string | null;
  scanTimeOut?: string | null;
};

/** The one word for a day (most important first when several flags are set). */
export type DayKind =
  | 'holiday'
  | 'weekend'
  | 'leave'
  | 'excused'
  | 'absent'
  | 'missIn'
  | 'missOut'
  | 'late'
  | 'early'
  | 'working'
  | 'notIn'
  | 'onTime';

export const APP_TIME_ZONE = 'Asia/Phnom_Penh';

/** The company's wall clock (UTC+7) as a local Date: use its getHours() / isoDay() as usual. */
export function appNow(): Date {
  const d = new Date();
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: APP_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
      })
        .formatToParts(d)
        .map((x) => [x.type, x.value])
    );
    return new Date(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour) % 24,
      Number(p.minute),
      Number(p.second)
    );
  } catch {
    return d;
  }
}

/** "08:05:00" → minutes after midnight (null when empty). */
export function minutesOf(t?: string | null): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** "00:12:30" (a duration) → whole minutes. */
export function durationMinutes(t?: string | null): number {
  const m = /^(\d+):(\d+)(?::(\d+))?/.exec(t || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

export const isOff = (d: AttDay) =>
  d.dayName === 'WEEKEND' || !!d.holiday || !!d.expDay;
export const punched = (d: AttDay) => !!d.checkIn || !!d.checkOut;
/** On leave that day (the backend writes "[Leave …] reason"). */
export const onLeave = (d: AttDay) => !!d.reason;
/** On leave the whole day, or the morning and not here yet. */
export const awayOnLeave = (d: AttDay) => onLeave(d) && !d.checkIn;

/**
 * The main word for a day. `today` (YYYY-MM-DD in the company's zone) keeps a day that is not over
 * from being called absent before the backend says so.
 */
export function dayKind(d: AttDay, today?: string): DayKind {
  if (d.holiday) return 'holiday';
  if (d.dayName === 'WEEKEND') return 'weekend';
  if (d.expDay) return 'excused';
  if (awayOnLeave(d) && !d.checkOut) return 'leave';
  const isToday = !!today && d.date === today;
  if (d.missIn === 1 && d.missOut === 1 && !punched(d)) return 'absent';
  if (d.missIn === 1) return 'missIn';
  if (isToday && !d.checkIn) return 'notIn';
  if (d.lateIn === 1) return 'late';
  if (d.missOut === 1) return 'missOut';
  if (d.earlyOut === 1) return 'early';
  if (isToday && d.checkIn && !d.checkOut) return 'working';
  return 'onTime';
}

/** Every flag of a day, for the list badges (a day can be late and have no check-out). */
export function dayTags(d: AttDay, today?: string): DayKind[] {
  const main = dayKind(d, today);
  if (['holiday', 'weekend', 'excused', 'leave', 'absent'].includes(main))
    return [main];
  const out: DayKind[] = [];
  if (d.missIn === 1) out.push('missIn');
  else if (today && d.date === today && !d.checkIn) out.push('notIn');
  if (d.lateIn === 1) out.push('late');
  if (d.missOut === 1) out.push('missOut');
  if (d.earlyOut === 1) out.push('early');
  if (onLeave(d)) out.push('leave');
  if (!out.length) out.push(main);
  return out;
}

/** A day someone may want corrected: a missing punch, late or left early. */
export const isProblem = (k: DayKind) =>
  k === 'absent' ||
  k === 'missIn' ||
  k === 'missOut' ||
  k === 'late' ||
  k === 'early';

export const KIND_TONE: Record<DayKind, Tone> = {
  holiday: statusTone('attendance', 'HOLIDAY'),
  weekend: statusTone('attendance', 'WEEKEND'),
  leave: statusTone('attendance', 'LEAVE'),
  excused: statusTone('attendance', 'LEAVE'),
  absent: statusTone('attendance', 'ABSENT'),
  missIn: statusTone('attendance', 'MISSED'),
  missOut: statusTone('attendance', 'MISSED'),
  late: statusTone('attendance', 'LATE'),
  early: statusTone('attendance', 'EARLY'),
  working: 'brand',
  notIn: 'neutral',
  onTime: statusTone('attendance', 'ON_TIME')
};

/** i18n key of the word for each kind (att.kind.*). */
export const kindKey = (k: DayKind) => `att.kind.${k}`;

/** Minutes worked: first check-in to last check-out, or to `now` while still checked in today. */
export function workedMinutes(
  d: Pick<AttDay, 'checkIn' | 'checkOut' | 'date'>,
  today?: string,
  now?: Date
): number | null {
  const a = minutesOf(d.checkIn);
  let b = minutesOf(d.checkOut);
  if (a !== null && b === null && today && d.date === today && now)
    b = now.getHours() * 60 + now.getMinutes();
  return a !== null && b !== null && b >= a ? b - a : null;
}

/** "7h 05m" / "45m" (numbers only, the same in both languages). */
export function fmtHours(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/** Days back an attendance correction may go (lib/server/requests/fields.ts CORRECTION_DAYS_BACK). */
export const CORRECTION_DAYS_BACK = 60;

/** True when an attendance correction may still be asked for this day (not future, ≤ 60 days back). */
export function canCorrect(date: string, today: string): boolean {
  if (date > today) return false;
  const [y, m, d] = date.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const back = Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86400000
  );
  return back <= CORRECTION_DAYS_BACK;
}
