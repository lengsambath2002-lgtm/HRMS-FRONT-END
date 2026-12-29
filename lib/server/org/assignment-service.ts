import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { nowLocal, todayLocal } from '../time';
import {
  PERM_EMPLOYEES,
  requireOrgPermission,
  ownUser,
  ownUnit,
  tree,
  log,
  text,
  longVal,
  type OrgTree
} from '../core/org-support';
import {
  allCurrentAssignments,
  companyPeople,
  has,
  nameOf,
  normalizeCode,
  parseDay,
  plusDays,
  type AssignmentRow
} from './common';
import {
  gradesOf,
  levelsOf,
  positionOf,
  positionsOf,
  requireGrade,
  requireLevel
} from './job-catalog-service';

/**
 * Port of org/service/AssignmentService: where each employee works, and the history of transfers,
 * promotions and demotions. The current primary assignment is copied onto the user (department,
 * position text), and its reporting manager becomes the employee's level-1 approver (user_manager).
 */

const EMPLOYMENT_TYPES = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'INTERN',
  'TEMPORARY'
];
const CHANGE_TYPES = [
  'HIRE',
  'TRANSFER',
  'PROMOTION',
  'DEMOTION',
  'REASSIGNMENT',
  'ADDITIONAL',
  'UPDATE',
  'END'
];

const isCurrentOn = (a: AssignmentRow, day: string) =>
  a.startDate <= day && (a.endDate == null || a.endDate >= day);

async function byUser(
  orgId: string,
  userId: number,
  db: Db
): Promise<AssignmentRow[]> {
  return (await db`
    select * from org_employee_assignment where org_id = ${orgId} and user_id = ${userId}
    order by start_date desc, id desc`) as unknown as AssignmentRow[];
}

// ------------------------------------------------------------------ read

/** Fills in names for assignment rows (AssignmentService.Names). */
async function namesFor(orgId: string, db: Db) {
  const t: OrgTree = await tree(orgId, db);
  const positions = new Map(
    (await positionsOf(orgId, db)).map((x) => [x.id, x.title])
  );
  const levels = new Map(
    (await levelsOf(orgId, db)).map((l) => [l.id, l.name])
  );
  const grades = new Map(
    (await gradesOf(orgId, db)).map((g) => [
      g.id,
      g.name + (g.track === 'MANAGEMENT' ? ' (Mgmt)' : '')
    ])
  );
  const people = new Map(
    (await companyPeople(orgId, db)).map((u) => [u.id, nameOf(u)])
  );
  const get = <V>(m: Map<number, V>, k: number | null) =>
    k == null ? null : m.get(k) ?? null;
  return (a: AssignmentRow): Record<string, unknown> => {
    const branch = t.nearestOfType(a.unitId, 'BRANCH');
    const dept = t.nearestOfType(a.unitId, 'DEPARTMENT');
    const team = t.nearestOfType(a.unitId, 'TEAM');
    return {
      id: a.id,
      userId: a.userId,
      userName: get(people, a.userId),
      primary: a.isPrimary,
      changeType: a.changeType,
      startDate: a.startDate,
      endDate: a.endDate,
      unitId: a.unitId,
      unitName:
        a.unitId == null || !t.byId.has(a.unitId)
          ? null
          : t.byId.get(a.unitId)!.name,
      unitPath: t.path(a.unitId),
      branchName: branch?.name ?? null,
      departmentName: dept?.name ?? null,
      teamName: team?.name ?? null,
      positionId: a.positionId,
      positionTitle: get(positions, a.positionId),
      jobLevelId: a.jobLevelId,
      jobLevelName: get(levels, a.jobLevelId),
      careerGradeId: a.careerGradeId,
      careerGradeName: get(grades, a.careerGradeId),
      reportingManagerId: a.reportingManagerId,
      reportingManagerName: get(people, a.reportingManagerId),
      employmentType: a.employmentType,
      reason: a.reason,
      createdBy: get(people, a.createdBy),
      createdAt: a.createdAt
    };
  };
}

/** An employee's assignments, newest first, with names filled in. */
export async function history(p: Principal, userId: number, db: Db = sql) {
  const orgId = p.orgId;
  const user = await ownUser(p, userId, db);
  const view = await namesFor(orgId, db);
  const rows = await byUser(orgId, userId, db);
  const today = todayLocal();
  return {
    user: {
      id: user.id,
      name: user.fullName ?? user.loginId,
      loginId: user.loginId
    },
    current: rows.filter((a) => isCurrentOn(a, today)).map(view),
    history: rows.map(view)
  };
}

/** The latest assignment changes in the company (for the dashboard). */
export async function recent(p: Principal, limit: number) {
  const orgId = p.orgId;
  const view = await namesFor(orgId, sql);
  const n = Math.max(1, Math.min(limit, 100));
  const rows = (await sql`
    select * from org_employee_assignment where org_id = ${orgId}
    order by created_at desc, id desc limit ${n}`) as unknown as AssignmentRow[];
  return rows.map(view);
}

// ------------------------------------------------------------------ change

/**
 * Changes an employee's primary assignment from effectiveDate (default today), or adds an extra
 * assignment when primary is false. Fields not given are kept from the current assignment.
 */
export type AssignmentHistory = Awaited<ReturnType<typeof history>>;

export async function change(
  p: Principal,
  userId: number,
  body: Record<string, unknown>,
  db?: Db
): Promise<AssignmentHistory> {
  if (!db) return sql.begin((tx) => change(p, userId, body, tx));
  const me = await requireOrgPermission(p, PERM_EMPLOYEES);
  const orgId = p.orgId;
  body = body ?? {};
  await ownUser(p, userId, db);
  const today = todayLocal();
  const day = parseDay(body.effectiveDate, today);
  const primary =
    String(has(body, 'primary') ? body.primary : 'true').toLowerCase() !==
    'false';

  const base = await currentPrimary(orgId, userId, day, db);
  const next: Omit<AssignmentRow, 'id' | 'createdAt'> = {
    orgId,
    userId,
    isPrimary: primary,
    startDate: day,
    endDate: null,
    reason: text(body, 'reason'),
    createdBy: me.id,
    unitId: null,
    positionId: null,
    jobLevelId: null,
    careerGradeId: null,
    reportingManagerId: null,
    employmentType: null,
    changeType: null
  };
  if (primary && base) {
    next.unitId = base.unitId;
    next.positionId = base.positionId;
    next.jobLevelId = base.jobLevelId;
    next.careerGradeId = base.careerGradeId;
    next.reportingManagerId = base.reportingManagerId;
    next.employmentType = base.employmentType;
  }
  if (has(body, 'unitId'))
    next.unitId = await checkUnit(orgId, longVal(body, 'unitId'), db);
  if (has(body, 'positionId')) {
    const pid = longVal(body, 'positionId');
    const pos = pid == null ? null : await positionOf(orgId, pid, db);
    if (pid != null && !pos) throw notFound('Job position not found.');
    next.positionId = pid;
    if (pos) {
      if (!has(body, 'unitId') && pos.unitId != null) next.unitId = pos.unitId;
      if (!has(body, 'jobLevelId') && pos.jobLevelId != null)
        next.jobLevelId = pos.jobLevelId;
      if (!has(body, 'careerGradeId') && pos.careerGradeId != null)
        next.careerGradeId = pos.careerGradeId;
    }
  }
  if (has(body, 'jobLevelId')) {
    const id = longVal(body, 'jobLevelId');
    if (id != null) await requireLevel(orgId, id, db);
    next.jobLevelId = id;
  }
  if (has(body, 'careerGradeId')) {
    const id = longVal(body, 'careerGradeId');
    if (id != null) await requireGrade(orgId, id, db);
    next.careerGradeId = id;
  }
  if (has(body, 'employmentType')) {
    const t = text(body, 'employmentType');
    if (t != null && !EMPLOYMENT_TYPES.includes(t.toUpperCase()))
      throw badRequest('Unknown employment type: ' + t);
    next.employmentType = t == null ? null : t.toUpperCase();
  }
  const managerGiven =
    has(body, 'reportingManagerId') &&
    longVal(body, 'reportingManagerId') != null;
  if (managerGiven) {
    const mid = longVal(body, 'reportingManagerId')!;
    if (mid === userId)
      throw badRequest('An employee cannot report to themselves.');
    await ownUser(p, mid, db);
    next.reportingManagerId = mid;
  } else if (primary && (base == null || base.unitId !== next.unitId)) {
    // New unit: report to its head (always replaces the previous approver).
    next.reportingManagerId = (await tree(orgId, db)).nearestHead(
      next.unitId,
      userId
    );
  }
  const ct = text(body, 'changeType');
  if (ct != null) {
    if (!CHANGE_TYPES.includes(ct.toUpperCase()))
      throw badRequest('Unknown change type: ' + ct);
    next.changeType = ct.toUpperCase();
  } else {
    next.changeType = !primary
      ? 'ADDITIONAL'
      : await inferChange(orgId, base, next, db);
  }
  if (next.unitId == null && primary) throw badRequest('Choose a unit.');

  if (primary) await closeOpenPrimary(orgId, userId, day, db);
  const [saved] = (await db`
    insert into org_employee_assignment (org_id, user_id, unit_id, position_id, job_level_id, career_grade_id,
      reporting_manager_id, employment_type, start_date, end_date, is_primary, change_type, reason, created_by, created_at)
    values (${orgId}, ${userId}, ${next.unitId}, ${next.positionId}, ${
      next.jobLevelId
    }, ${next.careerGradeId},
      ${next.reportingManagerId}, ${
        next.employmentType
      }, ${day}, ${null}, ${primary}, ${next.changeType}, ${next.reason},
      ${next.createdBy}, ${nowLocal()})
    returning *`) as unknown as AssignmentRow[];
  if (primary && day <= today) await apply(userId, saved, db);
  await log(
    p,
    orgId,
    'ASSIGNMENT',
    saved.id,
    next.changeType!,
    {
      userId,
      unitId: String(next.unitId),
      positionId: String(next.positionId),
      effectiveDate: day
    },
    db
  );
  return history(p, userId, db);
}

/** Ends an extra (non-primary) assignment, or a primary one with no successor (e.g. leaving). */
export async function end(
  p: Principal,
  assignmentId: number,
  endDate: unknown
) {
  await requireOrgPermission(p, PERM_EMPLOYEES);
  const orgId = p.orgId;
  return sql.begin(async (tx) => {
    const [a] = (await tx`
      select * from org_employee_assignment where id = ${assignmentId} and org_id = ${orgId}`) as unknown as AssignmentRow[];
    if (!a) throw notFound('Assignment not found.');
    const day = parseDay(endDate, todayLocal());
    if (day < a.startDate)
      throw badRequest('The end date is before the start date.');
    await tx`update org_employee_assignment set end_date = ${day} where id = ${a.id}`;
    await log(
      p,
      orgId,
      'ASSIGNMENT',
      a.id,
      'END',
      { userId: a.userId, endDate: day },
      tx
    );
    return history(p, a.userId, tx);
  });
}

/** Used by drag-and-drop: moves the employee into the unit, keeping everything else. */
export async function transfer(
  p: Principal,
  userId: number,
  unitId: number,
  effectiveDate: string | null,
  reason: string | null,
  db: Db
) {
  const body: Record<string, unknown> = { unitId, changeType: 'TRANSFER' };
  if (effectiveDate != null) body.effectiveDate = effectiveDate;
  if (reason != null) body.reason = reason;
  // A position belongs to a unit: a person leaving the unit leaves the position too.
  const cur = await currentPrimary(p.orgId, userId, todayLocal(), db);
  if (cur && cur.positionId != null) {
    const [pos] =
      await db`select unit_id from org_job_position where id = ${cur.positionId}`;
    if (pos && pos.unitId != null && pos.unitId !== unitId)
      body.positionId = null;
  }
  await change(p, userId, body, db);
}

/**
 * After a unit got a new head or moved: everyone in these units gets the new nearest head as
 * reporting manager (their level-1 approver is replaced).
 */
export async function resyncReportingManagers(
  orgId: string,
  unitIds: Iterable<number>,
  db: Db
): Promise<void> {
  const t = await tree(orgId, db);
  const units = new Set(unitIds);
  const today = todayLocal();
  for (const u of await companyPeople(orgId, db)) {
    if (u.departmentId == null || !units.has(u.departmentId)) continue;
    const head = t.nearestHead(u.departmentId, u.id);
    const cur = await currentPrimary(orgId, u.id, today, db);
    if (cur && cur.reportingManagerId !== head) {
      await db`update org_employee_assignment set reporting_manager_id = ${head} where id = ${cur.id}`;
    }
    await setLevelOneManager(u.id, head, db);
  }
}

/**
 * Starts primary assignments that became effective today (future-dated changes). Spring ran it at
 * 00:05 server time over every company; here per company, from the cron route.
 */
export async function applyDueAssignments(): Promise<{
  companies: number;
  applied: number;
}> {
  const today = todayLocal();
  const orgs = await sql`
    select distinct org_id from org_employee_assignment where is_primary = true and start_date = ${today}`;
  let applied = 0;
  for (const o of orgs) {
    try {
      applied += await sql.begin(async (tx) => {
        const due = (await tx`
          select * from org_employee_assignment
          where org_id = ${o.orgId} and is_primary = true and start_date = ${today}`) as unknown as AssignmentRow[];
        let n = 0;
        for (const a of due) {
          const [u] =
            await tx`select id from users where id = ${a.userId} and organization_id = ${o.orgId}`;
          if (u) {
            await apply(a.userId, a, tx);
            n++;
          }
        }
        return n;
      });
    } catch (e) {
      console.error(
        `[cron] apply-assignments failed for company ${o.orgId}:`,
        (e as Error)?.message
      );
    }
  }
  if (applied > 0)
    console.info(`Applied ${applied} assignment(s) starting ${today}`);
  return { companies: orgs.length, applied };
}

/** Gives every employee without an assignment a starting one from their current department. */
export async function backfill(orgId: string, db: Db): Promise<number> {
  const rows = await db`
    select u.id, u.department_id, u.position, u.hired_date, u.active_status
    from users u
    where u.organization_id = ${orgId}
      and not exists (select 1 from org_employee_assignment a where a.org_id = ${orgId} and a.user_id = u.id)
    order by u.id desc`;
  for (const u of rows) await startRow(orgId, u as any, db);
  return rows.length;
}

/** Starting (HIRE) assignment for an employee who has none. True when one was added. */
export async function start(
  orgId: string,
  userId: number,
  db: Db = sql
): Promise<boolean> {
  const [u] = await db`
    select u.id, u.department_id, u.position, u.hired_date, u.active_status
    from users u where u.id = ${userId} and u.organization_id = ${orgId}`;
  if (!u) return false;
  const [e] =
    await db`select 1 from org_employee_assignment where org_id = ${orgId} and user_id = ${userId} limit 1`;
  if (e) return false;
  await startRow(orgId, u as any, db);
  return true;
}

async function startRow(
  orgId: string,
  u: {
    id: number;
    departmentId: number | null;
    position: string | null;
    hiredDate: string | null;
    activeStatus: string | null;
  },
  db: Db
) {
  const today = todayLocal();
  const startDate = u.hiredDate ?? today;
  const positionId = await positionFor(orgId, u.departmentId, u.position, db);
  const endDate =
    u.activeStatus === 'N' ? (startDate > today ? startDate : today) : null;
  await db`
    insert into org_employee_assignment (org_id, user_id, unit_id, position_id, employment_type, start_date, end_date,
      is_primary, change_type, reason, reporting_manager_id, created_at)
    values (${orgId}, ${u.id}, ${
      u.departmentId
    }, ${positionId}, 'FULL_TIME', ${startDate}, ${endDate},
      true, 'HIRE', 'Starting record', ${await levelOneManager(
        u.id,
        db
      )}, ${nowLocal()})`;
}

// ------------------------------------------------------------------ helpers

async function apply(userId: number, a: AssignmentRow, db: Db) {
  if (a.unitId != null) {
    const [d] = await db`select id from department where id = ${a.unitId}`;
    if (d)
      await db`update users set department_id = ${d.id} where id = ${userId}`;
  }
  if (a.positionId != null) {
    const [pos] =
      await db`select title from org_job_position where id = ${a.positionId}`;
    if (pos)
      await db`update users set position = ${pos.title} where id = ${userId}`;
  } else if (a.jobLevelId != null) {
    const [l] =
      await db`select name from org_job_level where id = ${a.jobLevelId}`;
    if (l)
      await db`update users set position = ${l.name} where id = ${userId} and (position is null or btrim(position) = '')`;
  }
  if (a.reportingManagerId != null)
    await setLevelOneManager(userId, a.reportingManagerId, db);
}

/** Replaces the employee's level-1 approver (other levels stay). Null leaves it as it is. */
export async function setLevelOneManager(
  userId: number,
  managerId: number | null,
  db: Db
): Promise<void> {
  if (managerId == null || managerId === userId) return;
  await db`delete from user_manager where user_id = ${userId} and coalesce(manager_level, 1) = 1`;
  await db`delete from user_manager where user_id = ${userId} and manager_id = ${managerId}`;
  await db`
    insert into user_manager (user_id, manager_id, manager_level, enabled, relationship_type)
    values (${userId}, ${managerId}, 1, true, 'REPORTING_MANAGER')`;
}

async function levelOneManager(userId: number, db: Db): Promise<number | null> {
  const [r] = await db`
    select manager_id from user_manager where user_id = ${userId} and coalesce(manager_level, 1) = 1
      and enabled = true order by id limit 1`;
  return r?.managerId ?? null;
}

/** Finds or creates the job position for a free-text position in a unit (used for old data). */
async function positionFor(
  orgId: string,
  unitId: number | null,
  title: string | null,
  db: Db
): Promise<number | null> {
  if (title == null || title.trim() === '') return null;
  const t = title.trim();
  const today = todayLocal();
  for (const pos of await positionsOf(orgId, db)) {
    if (pos.title.toLowerCase() === t.toLowerCase() && pos.unitId === unitId) {
      const [h] = await db`
        select count(*)::int as n from org_employee_assignment
        where org_id = ${orgId} and position_id = ${pos.id} and start_date <= ${today} and (end_date is null or end_date >= ${today})`;
      if (h.n >= pos.headcount) {
        await db`update org_job_position set headcount = ${
          h.n + 1
        }, updated_at = ${nowLocal()} where id = ${pos.id}`;
      }
      return pos.id;
    }
  }
  const code = normalizeCode(t);
  let c = code === '' ? 'POS' : code;
  let i = 2;
  while (
    (
      await db`select 1 from org_job_position where org_id = ${orgId} and lower(code) = lower(${c}) limit 1`
    ).length > 0
  ) {
    c = code + '-' + i++;
  }
  const now = nowLocal();
  const [r] = await db`
    insert into org_job_position (org_id, code, title, unit_id, headcount, active, created_at, updated_at)
    values (${orgId}, ${c}, ${t}, ${unitId}, 1, true, ${now}, ${now}) returning id`;
  return r.id;
}

async function currentPrimary(
  orgId: string,
  userId: number,
  day: string,
  db: Db
): Promise<AssignmentRow | null> {
  const [cur] = await db`
    select * from org_employee_assignment
    where org_id = ${orgId} and user_id = ${userId} and start_date <= ${day} and (end_date is null or end_date >= ${day})
      and is_primary = true
    order by id desc limit 1`;
  if (cur) return cur as unknown as AssignmentRow;
  return (await byUser(orgId, userId, db)).find((a) => a.isPrimary) ?? null;
}

/** Ends the open primary row the day before `day`; rows starting on/after it are replaced. */
async function closeOpenPrimary(
  orgId: string,
  userId: number,
  day: string,
  db: Db
) {
  const open = (await db`
    select id, start_date from org_employee_assignment
    where org_id = ${orgId} and user_id = ${userId} and is_primary = true and (end_date is null or end_date >= ${day})`) as any[];
  for (const a of open) {
    if (!(a.startDate < day))
      await db`delete from org_employee_assignment where id = ${a.id}`;
    else
      await db`update org_employee_assignment set end_date = ${plusDays(
        day,
        -1
      )} where id = ${a.id}`;
  }
}

async function inferChange(
  orgId: string,
  before: AssignmentRow | null,
  after: Pick<
    AssignmentRow,
    'jobLevelId' | 'careerGradeId' | 'unitId' | 'positionId'
  >,
  db: Db
): Promise<string> {
  if (before == null) return 'HIRE';
  const rank = async (
    table: 'org_job_level' | 'org_career_grade',
    id: number | null
  ): Promise<number | null> => {
    if (id == null) return null;
    const [r] = await db`select sort_rank from ${db(
      table
    )} where id = ${id} and org_id = ${orgId}`;
    return r?.sortRank ?? null;
  };
  const r0 = await rank('org_job_level', before.jobLevelId);
  const r1 = await rank('org_job_level', after.jobLevelId);
  if (r0 != null && r1 != null && r0 !== r1)
    return r1 < r0 ? 'PROMOTION' : 'DEMOTION';
  const g0 = await rank('org_career_grade', before.careerGradeId);
  const g1 = await rank('org_career_grade', after.careerGradeId);
  if (g0 != null && g1 != null && g0 !== g1)
    return g1 > g0 ? 'PROMOTION' : 'DEMOTION';
  if (before.unitId !== after.unitId) return 'TRANSFER';
  if (before.positionId !== after.positionId) return 'REASSIGNMENT';
  return 'UPDATE';
}

async function checkUnit(
  orgId: string,
  unitId: number | null,
  db: Db
): Promise<number | null> {
  if (unitId == null) return null;
  const d = await ownUnit(orgId, unitId, db);
  if (!d.activeUnit) throw badRequest('This unit is not active.');
  return unitId;
}

export { allCurrentAssignments };
