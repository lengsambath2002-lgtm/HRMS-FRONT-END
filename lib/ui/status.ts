/**
 * The one status → colour map of the app (docs/UI_REVIEW.md §3.5 Badge). Every status chip, step
 * bubble and day-result chip asks this function for its tone, so the same status has the same
 * colour in lists, dialogs and notifications.
 *
 * How to use:
 *   import { statusTone } from '@/lib/ui/status';
 *   <Badge tone={statusTone('request', r.status)}>{t(`list.status.${r.status}`)}</Badge>
 *
 * Labels are not here: they keep coming from the existing keys (list.status.*,
 * emp.loginStatus.*, plat.status.*). Colour is never the only signal: always show the label.
 */

export type Tone =
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'brand'
  | 'must';

export type StatusKind = 'request' | 'login' | 'company' | 'attendance';

const REQUEST: Record<string, Tone> = {
  // waiting for the first approver
  REQUEST: 'warning',
  WAITING: 'warning',
  // in approval (the lists call it PENDING)
  PENDING: 'info',
  IN_APPROVAL: 'info',
  ACCEPTED: 'success',
  APPROVED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  CANCELED: 'neutral'
};

const LOGIN: Record<string, Tone> = {
  ACTIVE: 'success',
  MUST_CHANGE_PASSWORD: 'warning',
  PENDING: 'info',
  LOCKED: 'danger'
};

const COMPANY: Record<string, Tone> = {
  ACTIVE: 'success',
  PENDING: 'warning',
  SUSPENDED: 'danger',
  REJECTED: 'neutral',
  CLOSED: 'neutral'
};

const ATTENDANCE: Record<string, Tone> = {
  ON_TIME: 'success',
  ONTIME: 'success',
  PRESENT: 'success',
  NORMAL: 'success',
  LATE: 'warning',
  EARLY: 'warning',
  EARLY_LEAVE: 'warning',
  LATE_EARLY: 'warning',
  ABSENT: 'danger',
  MISSED: 'danger',
  MISSING: 'danger',
  LEAVE: 'info',
  HOLIDAY: 'neutral',
  WEEKEND: 'neutral',
  DAY_OFF: 'neutral'
};

const MAPS: Record<StatusKind, Record<string, Tone>> = {
  request: REQUEST,
  login: LOGIN,
  company: COMPANY,
  attendance: ATTENDANCE
};

/** Normalise "on time" / "on-time" / "On_Time" to ON_TIME. */
function norm(status: string): string {
  return status
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

/** Tone for a status of the given kind; unknown statuses are `neutral`. */
export function statusTone(
  kind: StatusKind,
  status: string | null | undefined
): Tone {
  if (!status) return 'neutral';
  return MAPS[kind][norm(status)] ?? 'neutral';
}

/** True when the status is one this map knows (so a translated label exists for it). */
export function isKnownStatus(
  kind: StatusKind,
  status: string | null | undefined
): boolean {
  return !!status && norm(status) in MAPS[kind];
}

/** Background + text classes for a tone (the same pairs Badge uses). */
export const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-neutral-soft text-neutral-text',
  info: 'bg-info-soft text-info-text',
  success: 'bg-success-soft text-success-text',
  warning: 'bg-warning-soft text-warning-text',
  danger: 'bg-danger-soft text-danger-text',
  brand: 'bg-primary-soft text-primary-text',
  must: 'bg-must-soft text-must-text'
};

/** Solid dot colour per tone (status dots, step bubbles). */
export const TONE_DOT: Record<Tone, string> = {
  neutral: 'bg-gray-400',
  info: 'bg-sky-600',
  success: 'bg-emerald-600',
  warning: 'bg-amber-500',
  danger: 'bg-red-600',
  brand: 'bg-primary',
  must: 'bg-rose-600'
};
