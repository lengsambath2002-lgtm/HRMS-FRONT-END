import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import {
  id as companyId,
  organization,
  ownUser
} from '../core/current-company';
import { requirePermission } from '../core/role-service';

/**
 * Port of WorkScheduleService: who works which schedule (users.default_work_hour_set_id). Reading and
 * assigning need "attendance.policy" (or HR admin).
 */
export const PERM = 'attendance.policy';

/** GET /v1/schedules: schedules with how many active people work each, and the company default. */
export async function overview(p: Principal) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  const company = await organization(p);
  const [none] = await sql`
    select count(*)::int as n from users
    where organization_id = ${orgId} and coalesce(active_status, '') <> 'N' and default_work_hour_set_id is null`;
  const rows = await sql`
    select h.id, h.start_work_time, h.end_work_time, h.flex_minutes, w.work_type, w.id as work_hour_set_id, w.name as kind_name,
           (select count(*)::int from users u where u.organization_id = ${orgId} and coalesce(u.active_status, '') <> 'N'
              and u.default_work_hour_set_id = h.id) as people
    from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
    where h.org_id = ${orgId} order by h.id asc`;
  return {
    schedules: rows.map((h) => ({
      id: h.id,
      startWorkTime: h.startWorkTime,
      endWorkTime: h.endWorkTime,
      flexMinutes: h.flexMinutes == null ? 0 : h.flexMinutes,
      workType: h.workType ?? null,
      workHourSetId: h.workHourSetId ?? null,
      kindName: h.kindName ?? null,
      people: h.people,
      isDefault: company.defaultHourSetId === h.id
    })),
    withoutSchedule: none.n,
    defaultHourSetId: company.defaultHourSetId
  };
}

/** GET /v1/schedules/people: active people with their unit and schedule, by name. */
export async function people(p: Principal) {
  await requirePermission(p, PERM);
  const rows = await sql`
    select u.id, u.full_name, u.login_id, u.profile_photo, u.position, d.name as unit_name,
           d.department_code as unit_code, u.default_work_hour_set_id
    from users u left join department d on d.id = u.department_id
    where u.organization_id = ${companyId(
      p
    )} and coalesce(u.active_status, '') <> 'N'`;
  const key = (r: any) => (r.fullName ?? '') as string;
  return [...rows]
    .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
    .map((u) => ({
      id: u.id,
      name: u.fullName ?? u.loginId,
      loginId: u.loginId,
      photo: u.profilePhoto,
      position: u.position,
      unitName: u.unitName ?? null,
      unitCode: u.unitCode ?? null,
      scheduleId: u.defaultWorkHourSetId ?? null
    }));
}

/** PUT /v1/schedules/assign { scheduleId, userIds }. */
export async function assign(
  p: Principal,
  scheduleId: number | null,
  rawUserIds: unknown[] | null
) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  if (scheduleId == null) throw badRequest('Choose a schedule.');
  const [schedule] =
    await sql`select id from seting_hours where id = ${scheduleId} and org_id = ${orgId}`;
  if (!schedule) throw notFound('Schedule not found.');
  if (rawUserIds == null || rawUserIds.length === 0)
    throw badRequest('Choose at least one person.');
  if (rawUserIds.length > 5000) throw badRequest('Too many people at once.');
  const ids: number[] = [];
  for (const o of rawUserIds) {
    const s = String(o);
    if (!/^[+-]?\d+$/.test(s) || !Number.isSafeInteger(Number(s)))
      throw badRequest('Invalid person id: ' + s);
    ids.push(Number(s));
  }
  return sql.begin(async (tx) => {
    for (const id of ids) await ownUser(p, id, tx); // 404 for anyone outside the company
    await tx`update users set default_work_hour_set_id = ${
      schedule.id
    } where id in ${tx([...new Set(ids)])} and organization_id = ${orgId}`;
    return { updated: ids.length };
  });
}
