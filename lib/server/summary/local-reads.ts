import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { notFound } from '../http';
import { todayLocal } from '../time';
import { loadCurrentUser } from '../core/user-service';
import { splitDomains } from '../account/local-auth-service';
import { meOf, stepIsMine, waitsForHr } from '../requests/queries';

/**
 * Small read-only ports of other modules' service methods that the merged reads (/v1/me/bootstrap,
 * /v1/me/badge-counts) need and that no other module exports yet:
 *   - CheckInService.myStatus (checkin module)       → checkinStatus
 *   - BrandingService.current (platform module)      → branding
 *   - FormRequestService.waitingForMe (requests)     → waitingForMe
 * Each only SELECTs; when the owning module ships the real function, switch the import in me-overview-service.ts.
 */

// ------------------------------------------------------------------ CheckInService.myStatus

export const CHECKIN_METHODS = ['MOBILE', 'QR', 'MACHINE'];
const DEFAULT_METHODS = 'MOBILE,QR';
const SCAN_STATUS = ['CHECK_IN', 'CHECK_OUT'];

/** {methods, locations, today, next, checkedOut}: what the signed-in person's check-in screen needs. */
export async function checkinStatus(p: Principal, db: Db = sql) {
  const me = await loadCurrentUser(p);
  const orgId = me.organizationId!;
  const [org] =
    await db`select check_in_methods from organization where id = ${orgId}`;
  const raw: string =
    org?.checkInMethods == null ? DEFAULT_METHODS : org.checkInMethods;
  const on = raw.split(',').map((s) => s.trim());
  const methods = CHECKIN_METHODS.filter((m) => on.includes(m));

  const locations = (
    await db`select id, name, lat, lng, radius_m, active from work_location where org_id = ${orgId} order by id asc`
  )
    .filter((l) => l.active !== false)
    .map((l) => ({
      id: l.id,
      name: l.name,
      lat: l.lat,
      lng: l.lng,
      radius: l.radiusM
    }));

  const [att] = await db`
    select id from attendances where user_id = ${
      me.id
    } and date = ${todayLocal()} order by id limit 1`;
  const scans = att
    ? await db`
        select scan_time, scan_status, source, source_ref from attendance_scans
        where attendance_id = ${att.id} order by scan_order asc nulls last`
    : [];
  const today = scans.map((s) => ({
    time: javaLocalTime(String(s.scanTime)),
    status: s.scanStatus == null ? null : SCAN_STATUS[s.scanStatus] ?? null,
    source: s.source,
    place: s.sourceRef
  }));
  const last = scans.length ? scans[scans.length - 1] : null;
  return {
    methods,
    locations,
    today,
    next: scans.length ? 'CHECK_OUT' : 'CHECK_IN',
    checkedOut: last != null && last.scanStatus === 1
  };
}

/** LocalTime.toString(): "09:30", "09:30:15", "09:30:15.120" (fraction in groups of 3 digits). */
export function javaLocalTime(t: string): string {
  const m = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?/.exec(t);
  if (!m) return t;
  const [, hh, mm, ss = '00', frac = ''] = m;
  const f = frac.replace(/0+$/, '');
  if (ss === '00' && f === '') return `${hh}:${mm}`;
  if (f === '') return `${hh}:${mm}:${ss}`;
  const digits = f.length <= 3 ? 3 : f.length <= 6 ? 6 : 9;
  return `${hh}:${mm}:${ss}.${f.padEnd(digits, '0')}`;
}

// ------------------------------------------------------------------ BrandingService.current

/** Name, code, logo, icon, colour and sign-in settings of the signed-in user's company. */
export async function branding(p: Principal, db: Db = sql) {
  const [o] = await db`
    select id, name, code, logo, icon, brand_color, default_hour_set_id, google_domains
    from organization where id = ${p.orgId}`;
  if (!o) throw notFound('Company not found.');
  return {
    id: o.id,
    name: o.name,
    code: o.code,
    logo: o.logo,
    icon: o.icon,
    brandColor: o.brandColor,
    defaultHourSetId: o.defaultHourSetId,
    googleDomains: splitDomains(o.googleDomains)
  };
}

// ------------------------------------------------------------------ FormRequestService.waitingForMe

/**
 * Open HR-form requests (every kind except LEAVE and OVERTIME, which have their own badges) whose current step
 * is mine or a delegator's; HR admins also count those only HR can move on. My own requests never count.
 */
export async function waitingForMe(
  p: Principal,
  db: Db = sql
): Promise<number> {
  const me = await meOf(p, db);
  const [r] = await db`
    select count(*)::int as n from form_request r
    where r.org_id = ${me.orgId} and r.status in ('PENDING', 'IN_APPROVAL')
      and r.form_kind not in ('LEAVE', 'OVERTIME') and r.user_id <> ${me.userId}
      and (
        exists (
          select 1 from form_request_step s
          where s.request_id = r.id and s.decision is null
            and s.level = (select min(s2.level) from form_request_step s2 where s2.request_id = r.id and s2.decision is null)
            and ${stepIsMine(me, db)})
        ${me.isHr ? db`or ${waitsForHr(db)}` : db``}
      )`;
  return r.n;
}
