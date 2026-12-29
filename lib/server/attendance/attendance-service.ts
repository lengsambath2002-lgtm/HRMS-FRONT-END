import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import {
  ApiError,
  badRequest,
  forbidden,
  notFound,
  serverError
} from '../http';
import { todayLocal } from '../time';
import { id as companyId } from '../core/current-company';
import { loadCurrentUser } from '../core/user-service';
import {
  hasRole,
  loadAttExceptions,
  selectUsers,
  userEntityJson,
  type HourSetJson,
  type UserRow
} from '../core/user-model';
import { defaultHourSet, ownHourSet } from '../core/company-settings';
import { hourSetJsonSql } from '../core/user-model';

/**
 * Port of AttendanceService plus the Attendance entity (attendances + attendance_scans, an
 * @ElementCollection ordered by scan_order). Everything that writes punches (check-in, corrections,
 * machine imports) goes through loadDay / saveScans so the scan order stays consistent.
 */

export type ScanStatus = 'CHECK_IN' | 'CHECK_OUT';
export const SCAN_STATUSES: ScanStatus[] = ['CHECK_IN', 'CHECK_OUT'];

/** AttendanceScan (embeddable). scanTime "HH:mm:ss[.ffffff]" as Postgres stores it. */
export interface AttendanceScan {
  scanTime: string;
  scanStatus: ScanStatus | null;
  source: string | null;
  sourceRef: string | null;
}

/** One attendances row with its scans in scan_order. id null = not saved yet. */
export interface AttendanceDay {
  id: number | null;
  userId: number;
  date: string;
  setingHoursId: number | null;
  userManagerId: number | null;
  scans: AttendanceScan[];
}

const statusOf = (n: number | null): ScanStatus | null =>
  n == null ? null : SCAN_STATUSES[n] ?? null;
const ordinalOf = (s: ScanStatus | null) =>
  s == null ? null : SCAN_STATUSES.indexOf(s);

async function scansOf(
  attendanceIds: number[],
  db: Db
): Promise<Map<number, AttendanceScan[]>> {
  const out = new Map<number, AttendanceScan[]>();
  if (attendanceIds.length === 0) return out;
  const rows = await db`
    select attendance_id, scan_time, scan_status, source, source_ref
    from attendance_scans where attendance_id in ${db(
      attendanceIds
    )} order by attendance_id, scan_order`;
  for (const r of rows) {
    const list = out.get(r.attendanceId) ?? [];
    list.push({
      scanTime: r.scanTime,
      scanStatus: statusOf(r.scanStatus),
      source: r.source,
      sourceRef: r.sourceRef
    });
    out.set(r.attendanceId, list);
  }
  return out;
}

/**
 * findByUserAndDate. With `lock` (inside a transaction) the row is created when missing and locked, so two
 * punches of one person at the same moment cannot both decide they are the first of the day. A row created
 * here gets the person's work hours like the daily initialisation would have given it.
 */
export async function loadDay(
  userId: number,
  date: string,
  db: Db = sql,
  opts: {
    lock?: boolean;
    orgId?: string | null;
    defaultWorkHourSetId?: number | null;
  } = {}
): Promise<AttendanceDay> {
  if (opts.lock) {
    const [exists] =
      await db`select id from attendances where user_id = ${userId} and date = ${date}::date`;
    if (!exists) {
      const hours = opts.orgId
        ? await hourSetIdFor(opts.orgId, opts.defaultWorkHourSetId ?? null, db)
        : null;
      await db`
        insert into attendances (user_id, date, seting_hours_id) values (${userId}, ${date}::date, ${hours})
        on conflict (user_id, date) do nothing`;
    }
  }
  const [a] = opts.lock
    ? await db`select id, user_id, date, seting_hours_id, user_manager_id from attendances
               where user_id = ${userId} and date = ${date}::date for update`
    : await db`select id, user_id, date, seting_hours_id, user_manager_id from attendances
               where user_id = ${userId} and date = ${date}::date`;
  if (!a)
    return {
      id: null,
      userId,
      date,
      setingHoursId: null,
      userManagerId: null,
      scans: []
    };
  const scans = (await scansOf([a.id], db)).get(a.id) ?? [];
  return {
    id: a.id,
    userId: a.userId,
    date: a.date,
    setingHoursId: a.setingHoursId,
    userManagerId: a.userManagerId,
    scans
  };
}

/** findByUserAndDateBetween: the person's days in the range (with scans), by date. */
export async function loadDays(
  userId: number,
  from: string,
  to: string,
  db: Db = sql
): Promise<Map<string, AttendanceDay>> {
  const rows = await db`
    select id, user_id, date, seting_hours_id, user_manager_id from attendances
    where user_id = ${userId} and date between ${from}::date and ${to}::date order by id`;
  const scans = await scansOf(
    rows.map((r) => r.id as number),
    db
  );
  const out = new Map<string, AttendanceDay>();
  for (const a of rows) {
    if (out.has(a.date)) continue;
    out.set(a.date, {
      id: a.id,
      userId: a.userId,
      date: a.date,
      setingHoursId: a.setingHoursId,
      userManagerId: a.userManagerId,
      scans: scans.get(a.id) ?? []
    });
  }
  return out;
}

/**
 * attendanceRepository.save(att): creates the row when new and rewrites its scans in list order
 * (scan_order 0..n-1). Returns the attendance id.
 */
export async function saveDay(
  att: AttendanceDay,
  db: Db = sql
): Promise<number> {
  let id = att.id;
  if (id == null) {
    const [r] = await db`
      insert into attendances (user_id, date, seting_hours_id, user_manager_id)
      values (${att.userId}, ${att.date}::date, ${att.setingHoursId}, ${att.userManagerId})
      on conflict (user_id, date) do update set user_id = excluded.user_id
      returning id`;
    id = r.id as number;
    att.id = id;
  } else {
    await db`update attendances set seting_hours_id = ${att.setingHoursId}, user_manager_id = ${att.userManagerId}
             where id = ${id}`;
  }
  await db`delete from attendance_scans where attendance_id = ${id}`;
  if (att.scans.length) {
    const rows = att.scans.map((s, i) => ({
      attendanceId: id,
      scanTime: s.scanTime,
      scanStatus: ordinalOf(s.scanStatus),
      scanOrder: i,
      source: s.source,
      sourceRef: s.sourceRef
    }));
    await db`insert into attendance_scans ${db(
      rows,
      'attendanceId',
      'scanTime',
      'scanStatus',
      'scanOrder',
      'source',
      'sourceRef'
    )}`;
  }
  return id;
}

/** The person's hour set for a new day: their default (if of this company), else the company default. */
async function hourSetIdFor(
  orgId: string,
  defaultWorkHourSetId: number | null,
  db: Db
): Promise<number> {
  const own = await ownHourSet(orgId, defaultWorkHourSetId, db);
  if (own) return own.id;
  return (await defaultHourSet(orgId, db)).id;
}

// ------------------------------------------------------------------ entity JSON

/** ManageUser entity JSON (user_manager). */
async function manageUserJson(id: number | null, db: Db) {
  if (id == null) return null;
  const [m] =
    await db`select id, user_id, relationship_type, manager_level, manager_id, enabled from user_manager where id = ${id}`;
  if (!m) return null;
  const ids = [m.userId, m.managerId].filter((x): x is number => x != null);
  const users = ids.length
    ? await selectUsers(db`u.id in ${db(ids)}`, undefined, db)
    : [];
  const ex = await loadAttExceptions(ids, db);
  const json = (uid: number | null) => {
    const u = users.find((x) => x.id === uid);
    return u ? userEntityJson(u, ex.get(u.id) ?? []) : null;
  };
  return {
    id: m.id,
    user: json(m.userId),
    relationshipType: m.relationshipType,
    managerLevel: m.managerLevel ?? 1,
    manager: json(m.managerId),
    enabled: m.enabled
  };
}

/** The Attendance entity as Jackson wrote it: { id, user, date, scans, userManager, hourSet }. */
export async function attendanceEntityJson(att: AttendanceDay, db: Db = sql) {
  const [u] = await selectUsers(db`u.id = ${att.userId}`, undefined, db);
  const ex = await loadAttExceptions([att.userId], db);
  let hourSet: HourSetJson | null = null;
  if (att.setingHoursId != null) {
    const [h] = await db`
      select ${hourSetJsonSql(
        db
      )} as j from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
      where h.id = ${att.setingHoursId}`;
    hourSet = (h?.j as HourSetJson) ?? null;
  }
  return {
    id: att.id ?? 0,
    user: u ? userEntityJson(u, ex.get(u.id) ?? []) : null,
    date: att.date,
    scans: att.scans.map((s) => ({
      scanTime: s.scanTime,
      scanStatus: s.scanStatus,
      source: s.source,
      sourceRef: s.sourceRef
    })),
    userManager: await manageUserJson(att.userManagerId, db),
    hourSet
  };
}

// ------------------------------------------------------------------ HR edit

export interface AttendanceSettingHourDto {
  hourSetId?: number | null;
  scanTimeIn?: string | null;
  scanTimeOut?: string | null;
}

/** @JsonFormat(pattern = "HH:mm:ss") LocalTime; anything else is an unreadable body. */
function hhmmss(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(v)) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  return v;
}

const secs = (t: string) => {
  const [h, m, s] = t.split(':');
  return (
    Number(h) * 3600 +
    Number(m) * 60 +
    Number(String(s).slice(0, 2)) +
    (String(s).includes('.') ? Number('0.' + String(s).split('.')[1]) : 0)
  );
};

/** PUT /admin/attendances/{id}: HR sets the day's hour set and/or its check-in / check-out time. */
export async function updateAttendanceById(
  p: Principal,
  attendanceId: number,
  body: Record<string, unknown>
) {
  const user = await loadCurrentUser(p);
  if (!hasRole(user, 'HR_ADMIN'))
    throw forbidden('Only HR_ADMIN can update attendance');
  const orgId = companyId(p);
  const hourSetIdRaw = body.hourSetId;
  if (
    hourSetIdRaw != null &&
    (typeof hourSetIdRaw === 'boolean' ||
      !/^[+-]?\d+$/.test(String(hourSetIdRaw)))
  ) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  const scanIn = hhmmss(body.scanTimeIn);
  const scanOut = hhmmss(body.scanTimeOut);
  return sql.begin(async (tx) => {
    const [a] = await tx`
      select a.id, a.user_id, a.date from attendances a join users u on u.id = a.user_id
      where a.id = ${attendanceId} and u.organization_id = ${orgId} for update of a`;
    if (!a) throw notFound('Attendance not found');
    const att = await loadDay(a.userId, a.date, tx);
    if (hourSetIdRaw == null) throw serverError('hourSetId must not be null');
    const [h] = await tx`select id from seting_hours where id = ${Number(
      hourSetIdRaw
    )} and org_id = ${orgId}`;
    if (!h) throw notFound('HourSet not found');
    att.setingHoursId = h.id;
    if (scanIn != null) {
      const ins = att.scans.filter((s) => s.scanStatus === 'CHECK_IN');
      if (ins.length)
        ins.reduce((m, s) =>
          secs(s.scanTime) < secs(m.scanTime) ? s : m
        ).scanTime = scanIn;
      else
        att.scans.push({
          scanTime: scanIn,
          scanStatus: 'CHECK_IN',
          source: null,
          sourceRef: null
        });
    }
    if (scanOut != null) {
      const outs = att.scans.filter((s) => s.scanStatus === 'CHECK_OUT');
      if (outs.length)
        outs.reduce((m, s) =>
          secs(s.scanTime) > secs(m.scanTime) ? s : m
        ).scanTime = scanOut;
      else
        att.scans.push({
          scanTime: scanOut,
          scanStatus: 'CHECK_OUT',
          source: null,
          sourceRef: null
        });
    }
    await saveDay(att, tx);
    return attendanceEntityJson(att, tx);
  });
}

// ------------------------------------------------------------------ daily initialisation (cron)

/**
 * AttendanceScheduler → initializeAttendanceForToday: an (empty) attendance row for every active employee
 * of every company for today, with their work hours. Idempotent (ON CONFLICT DO NOTHING), so it can run
 * as often as wanted. Returns rows created per company.
 */
export async function initializeAttendanceForToday(
  today: string = todayLocal()
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const orgs = await sql`select id from organization order by id`;
  for (const o of orgs) {
    try {
      out[o.id] = await initializeAttendanceForOrganization(o.id, today);
    } catch (e) {
      if (!(e instanceof ApiError))
        console.error(
          '[cron] attendance-init failed for a company:',
          (e as Error)?.message
        );
      out[o.id] = -1;
    }
  }
  return out;
}

export async function initializeAttendanceForOrganization(
  orgId: string,
  date: string,
  db: Db = sql
): Promise<number> {
  const missing = await db`
    select u.id, u.default_work_hour_set_id, h.org_id as hour_org
    from users u left join seting_hours h on h.id = u.default_work_hour_set_id
    where u.organization_id = ${orgId}
      and coalesce(u.active_status, 'Y') <> 'N'
      and not exists (select 1 from attendances a where a.user_id = u.id and a.date = ${date}::date)`;
  if (missing.length === 0) return 0;
  // Work hours are per company: never attach another company's hour set.
  let fallback: number | null = null;
  const rows: { userId: number; date: string; setingHoursId: number }[] = [];
  for (const u of missing) {
    let hours: number | null = u.defaultWorkHourSetId;
    if (hours == null || (u.hourOrg != null && u.hourOrg !== orgId)) {
      fallback ??= (await defaultHourSet(orgId, db)).id;
      hours = fallback;
    }
    rows.push({ userId: u.id, date, setingHoursId: hours! });
  }
  const inserted = await db`
    insert into attendances ${db(rows, 'userId', 'date', 'setingHoursId')}
    on conflict (user_id, date) do nothing returning id`;
  return inserted.length;
}

// ------------------------------------------------------------------ leave / day-off helpers

/** True when the person has approved leave (form_request LEAVE) or an attendance exception covering the day. */
export async function isOff(
  userId: number,
  day: string,
  db: Db = sql
): Promise<boolean> {
  const [r] = await db`
    select (exists (select 1 from form_request l where l.user_id = ${userId} and l.form_kind = 'LEAVE'
                    and l.status = 'APPROVED' and ${day}::date between l.start_date and l.end_date)
         or exists (select 1 from att_except t where t.user_id = ${userId}
                    and ${day}::date between t.start_date and t.end_date)) as off`;
  return !!r?.off;
}

/** True when the day is one of the company's public holidays. */
export async function isHoliday(
  orgId: string,
  day: string,
  db: Db = sql
): Promise<boolean> {
  const [r] =
    await db`select exists (select 1 from public_holidays where date = ${day} and org_id = ${orgId}) as h`;
  return !!r?.h;
}

export type { UserRow };
