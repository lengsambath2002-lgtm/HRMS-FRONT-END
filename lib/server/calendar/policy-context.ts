import 'server-only';
import { randomBytes } from 'crypto';
import { sql } from '../db';
import type { Principal } from '../auth';
import { deny } from '../access-policy';
import { permissionsOf } from '../auth';
import { nowLocal, todayLocal } from '../time';
import { requirePermission } from '../core/role-service';
import { leaveSettings } from '../core/company-settings';
import { organization } from '../core/current-company';
import { javaLdt, part } from './util';

/**
 * Port of policy/service/PolicyContextService: the company settings the policies page quotes
 * (GET /v1/rules?include=context). Each lookup keeps the permission of its own endpoint; one the caller
 * may not read is null.
 *
 * The owning modules (leave-ops, overtime job types, schedules, check-in) are ported by other people in
 * parallel, so the read parts used here are re-implemented in this file with the same SQL and shapes:
 * LeaveOpsService.period, JobTypeService.list (incl. its seed-on-first-use), WorkScheduleService.overview,
 * CheckInService.overview (incl. migrateLegacyOffice).
 */
export async function context(p: Principal) {
  const [leaveTypes, leavePeriod, jobTypes, schedules, checkIn] =
    await Promise.all([
      // GET /admin/leave-types: the request filter's rule for that path (HR admins only) plus its leave.policy check
      part('leaveTypes', async () => {
        if (
          await deny('/api/admin/leave-types', p.roles, () => permissionsOf(p))
        )
          return null;
        const me = await requirePermission(p, 'leave.policy');
        return leaveSettings(me.organizationId!);
      }),
      part('leavePeriod', () =>
        leavePeriodOf(p, Number(todayLocal().substring(0, 4)))
      ),
      part('jobTypes', () => jobTypesList(p)),
      part('schedules', () => schedulesOverview(p)),
      part('checkIn', () => checkInOverview(p))
    ]);
  return { leaveTypes, leavePeriod, jobTypes, schedules, checkIn };
}

/** LeaveOpsService.period: {year, started, validFrom, validUntil} (leave.policy). */
async function leavePeriodOf(p: Principal, year: number) {
  await requirePermission(p, 'leave.policy');
  const rows = await sql`
    select b.valid_from, b.valid_until from leave_balance b join users u on u.id = b.user_id
    where b.year = ${year} and u.organization_id = ${p.orgId}
    order by b.id`;
  const period = rows.find((b) => b.validUntil != null);
  return {
    year,
    started: rows.length > 0,
    validFrom: period ? period.validFrom : `${year}-01-01`,
    validUntil: period ? period.validUntil : `${year}-12-31`
  };
}

// ------------------------------------------------------------------ JobTypeService.list (overtime.policy)

interface JobType {
  id: number | null;
  code: string;
  name: string;
  monthlyLimitHours: number;
  weekendMaxHours: number;
  isDefault: boolean;
}

async function jobTypes(orgId: string): Promise<JobType[]> {
  const load = () => sql`
    select id, code, name, monthly_limit_hours, weekend_max_hours, is_default from company_job_type
    where org_id = ${orgId} order by sort_order asc nulls last, id asc`;
  let list = await load();
  if (list.length === 0) {
    // the company's job types, creating the two standard ones the first time
    await sql`
      insert into company_job_type (org_id, code, name, monthly_limit_hours, weekend_max_hours, is_default, sort_order)
      values (${orgId}, 'SW', 'Software engineer', 40.0, 6, false, 1),
             (${orgId}, 'NON_SW', 'Non-software staff', 12.0, 5, true, 2)`;
    list = await load();
  }
  return list as unknown as JobType[];
}

function pick(list: JobType[], code: string | null): JobType {
  if (list.length === 0) {
    return {
      id: null,
      code: 'NON_SW',
      name: 'Staff',
      monthlyLimitHours: 12,
      weekendMaxHours: 5,
      isDefault: true
    };
  }
  if (code != null) for (const t of list) if (t.code === code) return t;
  return list.find((t) => t.isDefault) ?? list[0];
}

async function jobTypesList(p: Principal) {
  await requirePermission(p, 'overtime.policy');
  const list = await jobTypes(p.orgId);
  const def = pick(list, null).code;
  const people = new Map<string, number>();
  for (const u of await sql`select job_type from users where organization_id = ${p.orgId} and active_status is distinct from 'N'`) {
    const c = pick(list, u.jobType).code;
    people.set(c, (people.get(c) ?? 0) + 1);
  }
  return list.map((t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
    monthlyLimitHours: t.monthlyLimitHours,
    weekendMaxHours: t.weekendMaxHours,
    isDefault: t.code === def,
    people: people.get(t.code) ?? 0
  }));
}

// ------------------------------------------------------------------ WorkScheduleService.overview (attendance.policy)

async function schedulesOverview(p: Principal) {
  await requirePermission(p, 'attendance.policy');
  const orgId = p.orgId;
  const people = await sql`
    select default_work_hour_set_id from users where organization_id = ${orgId} and active_status is distinct from 'N'`;
  const counts = new Map<number, number>();
  let none = 0;
  for (const u of people) {
    if (u.defaultWorkHourSetId == null) none++;
    else
      counts.set(
        u.defaultWorkHourSetId,
        (counts.get(u.defaultWorkHourSetId) ?? 0) + 1
      );
  }
  const company = await organization(p);
  const sets = await sql`
    select h.id, h.start_work_time, h.end_work_time, h.flex_minutes, w.id as w_id, w.work_type, w.name as kind_name
    from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
    where h.org_id = ${orgId} order by h.id asc`;
  return {
    schedules: sets.map((h) => ({
      id: h.id,
      startWorkTime: h.startWorkTime,
      endWorkTime: h.endWorkTime,
      flexMinutes: h.flexMinutes ?? 0,
      workType: h.wId == null ? null : h.workType ?? null,
      workHourSetId: h.wId ?? null,
      kindName: h.wId == null ? null : h.kindName,
      people: counts.get(h.id) ?? 0,
      isDefault: company.defaultHourSetId === h.id
    })),
    withoutSchedule: none,
    defaultHourSetId: company.defaultHourSetId
  };
}

// ------------------------------------------------------------------ CheckInService.overview (attendance.policy)

const METHODS = ['MOBILE', 'QR', 'MACHINE'];
const DEFAULT_METHODS = 'MOBILE,QR';
const DEFAULT_MACHINE_PORT = 4370;

async function checkInOverview(p: Principal) {
  await requirePermission(p, 'attendance.policy');
  const org = await organization(p);
  // companies set up before locations existed keep their single office as the first location
  if (org.lat != null && org.lng != null) {
    const [any] =
      await sql`select 1 from work_location where org_id = ${org.id} limit 1`;
    if (!any) {
      const radius =
        org.range == null ? 100 : Math.max(20, Math.round(org.range));
      await sql`
        insert into work_location (org_id, name, lat, lng, radius_m, qr_secret, active, created_at)
        values (${org.id}, 'Main office', ${org.lat}, ${
          org.lng
        }, ${radius}, ${randomBytes(32).toString('hex')}, true, ${nowLocal()})`;
    }
  }
  const on = (org.checkInMethods == null ? DEFAULT_METHODS : org.checkInMethods)
    .split(',')
    .map((s) => s.trim());
  const locations = await sql`
    select id, name, address, lat, lng, radius_m, active from work_location where org_id = ${org.id} order by id asc`;
  const machines = await sql`
    select id, name, serial_no, location_id, address, port, key_prefix, active, last_seen_at, punch_count
    from attendance_machine where org_id = ${org.id} order by id asc`;
  return {
    methods: METHODS.filter((m) => on.includes(m)),
    locations: locations.map((l) => ({
      id: l.id,
      name: l.name,
      address: l.address,
      lat: l.lat,
      lng: l.lng,
      radius: l.radiusM,
      active: l.active
    })),
    machines: machines.map((m) => ({
      id: m.id,
      name: m.name,
      serialNo: m.serialNo,
      locationId: m.locationId,
      address: m.address,
      port: m.port ?? DEFAULT_MACHINE_PORT,
      keyPrefix: m.keyPrefix,
      active: m.active,
      lastSeenAt: javaLdt(m.lastSeenAt ?? null),
      punchCount: m.punchCount ?? 0
    })),
    machineSync: {
      mode: org.machineSyncMode == null ? 'AUTO' : org.machineSyncMode,
      times:
        org.machineSyncTimes == null ? [] : org.machineSyncTimes.split(','),
      days: org.machineSyncDays == null ? [] : org.machineSyncDays.split(',')
    }
  };
}
