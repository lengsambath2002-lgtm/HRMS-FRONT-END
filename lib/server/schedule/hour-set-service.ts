import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { ApiError } from '../http';
import { id as companyId, organization } from '../core/current-company';
import { requireAnyPermission } from '../core/role-service';
import { hourSetJsonSql, type HourSetJson } from '../core/user-model';

/**
 * Port of HourSetService (work hours, table seting_hours; per company). The controller turned
 * IllegalArgumentException into a 400 and every other exception into a 500 "Fail to …: <message>", so the
 * service throws IllegalArgument for the 400s and ApiError/NotFound for the rest; see hourSetResult().
 */

/** Java IllegalArgumentException: the controller answers 400 with this message. */
export class IllegalArgument extends Error {}

/** Java NotFoundExceptionClass (inside the controller's try: becomes a 500 "Fail to …: msg"). */
class NotFoundClass extends Error {}

export type WorkType = 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE';

export interface HoursetRequestDto {
  startWorkTime?: unknown;
  endWorkTime?: unknown;
  workHourSetId?: unknown;
}

const isBlank = (v: unknown) => v == null || String(v).trim() === '';

/** @Valid @NotBlank on HoursetRequestDto: 400 with the annotation's message (before the service runs). */
export function validateDto(dto: HoursetRequestDto): string | null {
  if (isBlank(dto.startWorkTime))
    return 'StartWorkTime cannot be blank or null';
  if (isBlank(dto.endWorkTime)) return 'EndWorkTime cannot be blank or null';
  return null;
}

/** HH:mm, H:mm, HH:mm:ss, H:mm:ss → seconds since midnight. */
function parseTime(s: string): number {
  if (s == null || s.trim() === '')
    throw new IllegalArgument('Time string cannot be null or empty');
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59 || Number(m[3] ?? 0) > 59) {
    throw new IllegalArgument(
      'Invalid time format. Expected format: HH:mm (e.g., 09:00, 17:00)'
    );
  }
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
}

function validateTimeOrder(start: string, end: string) {
  const d = parseTime(end) - parseTime(start);
  if (d <= 0) {
    const next = d + 86400;
    if (Math.trunc(next / 3600) >= 24)
      throw new IllegalArgument('End time must be after start time.');
    if (Math.trunc(next / 3600) < 1)
      throw new IllegalArgument('End time must be after start time.');
  }
}

async function checkDuplicateWorkHours(
  orgId: string,
  start: string,
  end: string,
  excludeId: number | null,
  db: Db
) {
  const [dup] = await db`
    select 1 from seting_hours where org_id = ${orgId} and start_work_time = ${start} and end_work_time = ${end}
      and (${excludeId}::bigint is null or id <> ${excludeId}::bigint) limit 1`;
  if (dup) throw new IllegalArgument('This work hour already exists!');
}

function validateTimeDuration(
  start: string,
  end: string,
  workType: WorkType | null
) {
  if (workType == null) return;
  let d = parseTime(end) - parseTime(start);
  if (d <= 0) d += 86400;
  const hours = Math.trunc(d / 3600);
  const minutes = Math.trunc(d / 60) % 60;
  if ((workType === 'FULL_TIME' || workType === 'FLEXIBLE') && hours < 8) {
    throw new IllegalArgument(
      `FULL_TIME must be at least 8 hours. Current duration: ${hours}h ${minutes}m`
    );
  }
  if (workType === 'PART_TIME' && Math.trunc(d / 60) < 240) {
    throw new IllegalArgument(
      `PART_TIME must be at least 4 hours. Current duration: ${hours}h ${minutes}m`
    );
  }
}

/** Flexible schedules: a start window as long as the schedule. Other kinds: none. */
function flexWindow(
  start: string,
  end: string,
  workType: WorkType | null
): number | null {
  if (workType !== 'FLEXIBLE') return null;
  const mins = Math.trunc((parseTime(end) - parseTime(start)) / 60);
  return mins <= 0 ? mins + 24 * 60 : mins;
}

async function hourSetJson(id: number, db: Db): Promise<HourSetJson> {
  const [r] = await db`
    select ${hourSetJsonSql(
      db
    )} as j from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
    where h.id = ${id}`;
  return r.j as HourSetJson;
}

async function kindOf(
  orgId: string,
  raw: unknown,
  db: Db
): Promise<{ id: number; workType: WorkType } | null> {
  if (raw == null) return null;
  const id = Number(raw);
  const [w] = Number.isSafeInteger(id)
    ? await db`select id, work_type from work_hour_set where id = ${id} and org_id = ${orgId}`
    : [];
  if (!w)
    throw new NotFoundClass('WorkHourSet not found with id: ' + String(raw));
  return { id: w.id, workType: w.workType };
}

const text = (v: unknown) => String(v);

export async function createHourSet(
  p: Principal,
  dto: HoursetRequestDto
): Promise<HourSetJson> {
  await requireAnyPermission(p, 'attendance.policy', 'settings.manage');
  const orgId = companyId(p);
  const start = text(dto.startWorkTime),
    end = text(dto.endWorkTime);
  return sql.begin(async (tx) => {
    validateTimeOrder(start, end);
    await checkDuplicateWorkHours(orgId, start, end, null, tx);
    const kind = await kindOf(orgId, dto.workHourSetId, tx);
    if (kind) validateTimeDuration(start, end, kind.workType);
    const flex = flexWindow(start, end, kind?.workType ?? null);
    const [h] = await tx`
      insert into seting_hours (start_work_time, end_work_time, org_id, work_hour_set_id, flex_minutes)
      values (${start}, ${end}, ${orgId}, ${
        kind?.id ?? null
      }, ${flex}) returning id`;
    return hourSetJson(h.id, tx);
  });
}

export async function getAllHourset(p: Principal): Promise<HourSetJson[]> {
  const rows = await sql`
    select ${hourSetJsonSql(
      sql
    )} as j from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
    where h.org_id = ${companyId(p)} order by h.id asc`;
  return rows.map((r) => r.j as HourSetJson);
}

export async function updateHourSet(
  p: Principal,
  dto: HoursetRequestDto,
  id: number
): Promise<HourSetJson> {
  await requireAnyPermission(p, 'attendance.policy', 'settings.manage');
  const orgId = companyId(p);
  const start = text(dto.startWorkTime),
    end = text(dto.endWorkTime);
  return sql.begin(async (tx) => {
    const [h] = await tx`
      select h.id, h.work_hour_set_id, w.work_type from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
      where h.id = ${id} and h.org_id = ${orgId}`;
    if (!h) throw new NotFoundClass('Hour set id not found');
    validateTimeOrder(start, end);
    await checkDuplicateWorkHours(orgId, start, end, id, tx);
    let kind: { id: number; workType: WorkType } | null;
    if (dto.workHourSetId != null)
      kind = await kindOf(orgId, dto.workHourSetId, tx);
    else
      kind =
        h.workHourSetId == null
          ? null
          : { id: h.workHourSetId, workType: h.workType };
    if (kind) validateTimeDuration(start, end, kind.workType);
    const flex = flexWindow(start, end, kind?.workType ?? null);
    await tx`
      update seting_hours set start_work_time = ${start}, end_work_time = ${end}, org_id = ${orgId},
        work_hour_set_id = ${kind?.id ?? null}, flex_minutes = ${flex}
      where id = ${id}`;
    return hourSetJson(id, tx);
  });
}

export async function deleteHourSetById(
  p: Principal,
  id: number
): Promise<void> {
  try {
    await requireAnyPermission(p, 'attendance.policy', 'settings.manage');
  } catch (e) {
    // AuthException was rethrown by the controller as is
    throw Object.assign(e as Error, { rethrow: true });
  }
  const orgId = companyId(p);
  const [h] =
    await sql`select id from seting_hours where id = ${id} and org_id = ${orgId}`;
  if (!h) throw new NotFoundClass('HourSet Id not found');
  const org = await organization(p);
  if (org.defaultHourSetId === id) {
    throw new IllegalArgument(
      'This is the default schedule for new employees. Choose another default first.'
    );
  }
  const [c] = await sql`
    select count(*)::int as n from users where organization_id = ${orgId} and default_work_hour_set_id = ${id}`;
  const inUse = c.n as number;
  if (inUse > 0) {
    throw new IllegalArgument(
      `${inUse}${
        inUse === 1 ? ' person works' : ' people work'
      } this schedule. Move them to another schedule first.`
    );
  }
  await sql`delete from seting_hours where id = ${id}`;
}

/**
 * The controllers' catch blocks: IllegalArgumentException → 400 {status:false, statusCode:400, message};
 * anything else → 500 "<prefix><message>"; with `rethrowAuth`, permission errors (AuthException) pass
 * through unchanged (delete only).
 */
export function hourSetFailure(
  e: unknown,
  prefix: string,
  rethrowAuth = false
): { status: number; message: string } {
  if (e instanceof IllegalArgument) return { status: 400, message: e.message };
  if (
    rethrowAuth &&
    (e as { rethrow?: boolean })?.rethrow &&
    e instanceof ApiError
  )
    return { status: e.status, message: e.message };
  if (e instanceof ApiError || e instanceof NotFoundClass)
    return { status: 500, message: prefix + e.message };
  if ((e as { code?: string })?.code === '23503')
    return {
      status: 500,
      message: prefix + 'This schedule is still used by attendance records.'
    };
  console.error('[hourset] unexpected error', e);
  return { status: 500, message: prefix + 'Something went wrong.' };
}
