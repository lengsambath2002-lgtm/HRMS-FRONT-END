import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, conflict, notFound } from '../http';
import { nowLocal, todayLocal } from '../time';
import {
  PERM_JOBS,
  requireOrgPermission,
  ownUnit,
  tree,
  log,
  text,
  longVal
} from '../core/org-support';
import { allCurrentAssignments, has, normalizeCode, parseBool } from './common';
import { ensureOrgSetup } from './org-bootstrap';

/** Port of org/service/JobCatalogService: job levels, career grades and job positions of a company. */

/** code, name, managerial */
const DEFAULT_LEVELS: [string, string, boolean][] = [
  ['BOARD', 'Board', true],
  ['EXECUTIVE', 'Executive', true],
  ['C_LEVEL', 'C-Level', true],
  ['DIRECTOR', 'Director', true],
  ['GENERAL_MANAGER', 'General Manager', true],
  ['DEPARTMENT_MANAGER', 'Department Manager', true],
  ['SUPERVISOR', 'Supervisor', true],
  ['SENIOR_PROFESSIONAL', 'Senior Professional', false],
  ['PROFESSIONAL', 'Professional', false],
  ['JUNIOR', 'Junior', false],
  ['INTERN', 'Intern', false]
];
const DEFAULT_GRADES = [
  'Entry',
  'Junior',
  'Intermediate',
  'Senior',
  'Lead',
  'Principal',
  'Expert'
];
const TRACKS = ['MANAGEMENT', 'INDIVIDUAL'] as const;

export interface JobLevel {
  id: number;
  orgId: string;
  code: string;
  name: string;
  rank: number;
  managerial: boolean;
  active: boolean;
}

export interface CareerGrade {
  id: number;
  orgId: string;
  code: string;
  name: string;
  track: 'MANAGEMENT' | 'INDIVIDUAL';
  rank: number;
  active: boolean;
}

const levelJson = (r: any): JobLevel => ({
  id: r.id,
  orgId: r.orgId,
  code: r.code,
  name: r.name,
  rank: r.sortRank,
  managerial: r.managerial,
  active: r.active
});
const gradeJson = (r: any): CareerGrade => ({
  id: r.id,
  orgId: r.orgId,
  code: r.code,
  name: r.name,
  track: r.track,
  rank: r.sortRank,
  active: r.active
});

export async function levelsOf(
  orgId: string,
  db: Db = sql
): Promise<JobLevel[]> {
  return (
    await db`select * from org_job_level where org_id = ${orgId} order by sort_rank asc`
  ).map(levelJson);
}

/** findByOrgIdOrderByTrackAscRankAsc */
export async function gradesOf(
  orgId: string,
  db: Db = sql
): Promise<CareerGrade[]> {
  return (
    await db`select * from org_career_grade where org_id = ${orgId} order by track asc, sort_rank asc`
  ).map(gradeJson);
}

async function levelOf(
  orgId: string,
  id: number,
  db: Db
): Promise<JobLevel | null> {
  const [r] =
    await db`select * from org_job_level where id = ${id} and org_id = ${orgId}`;
  return r ? levelJson(r) : null;
}

async function gradeOf(
  orgId: string,
  id: number,
  db: Db
): Promise<CareerGrade | null> {
  const [r] =
    await db`select * from org_career_grade where id = ${id} and org_id = ${orgId}`;
  return r ? gradeJson(r) : null;
}

export async function requireLevel(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<JobLevel> {
  const l = await levelOf(orgId, id, db);
  if (!l) throw notFound('Job level not found.');
  return l;
}

export async function requireGrade(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<CareerGrade> {
  const g = await gradeOf(orgId, id, db);
  if (!g) throw notFound('Career grade not found.');
  return g;
}

// ------------------------------------------------------------------ defaults

/** Default job levels and career grades (both tracks) for a company that has none. */
export async function ensureDefaults(
  orgId: string,
  db: Db = sql
): Promise<void> {
  const [l] =
    await db`select exists(select 1 from org_job_level where org_id = ${orgId}) as e`;
  if (!l.e) {
    for (let i = 0; i < DEFAULT_LEVELS.length; i++) {
      const [code, name, managerial] = DEFAULT_LEVELS[i];
      await db`
        insert into org_job_level (org_id, code, name, managerial, sort_rank, active)
        values (${orgId}, ${code}, ${name}, ${managerial}, ${i + 1}, true)`;
    }
  }
  const [g] =
    await db`select exists(select 1 from org_career_grade where org_id = ${orgId}) as e`;
  if (!g.e) {
    for (const track of TRACKS) {
      for (let i = 0; i < DEFAULT_GRADES.length; i++) {
        await db`
          insert into org_career_grade (org_id, track, name, code, sort_rank, active)
          values (${orgId}, ${track}, ${DEFAULT_GRADES[i]}, ${
            (track === 'MANAGEMENT' ? 'M' : 'IC') + (i + 1)
          }, ${i + 1}, true)`;
      }
    }
  }
}

// ------------------------------------------------------------------ job levels

export async function levels(p: Principal): Promise<JobLevel[]> {
  await ensureOrgSetup(p.orgId);
  await sql.begin((tx) => ensureDefaults(p.orgId, tx));
  return levelsOf(p.orgId);
}

export async function saveLevel(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
): Promise<JobLevel> {
  await requireOrgPermission(p, PERM_JOBS);
  const orgId = p.orgId;
  body = body ?? {};
  return sql.begin(async (tx) => {
    let l: Partial<JobLevel> & { active: boolean; managerial: boolean };
    if (id == null) {
      const n = (await levelsOf(orgId, tx)).length;
      l = {
        orgId,
        rank: n + 1,
        active: true,
        managerial: false,
        code: undefined,
        name: undefined
      };
    } else {
      l = await requireLevel(orgId, id, tx);
    }
    const name = text(body, 'name');
    if (name != null) l.name = name;
    if (l.name == null) throw badRequest('Name is required.');
    let code: string | null =
      text(body, 'code') == null ? null : normalizeCode(text(body, 'code')!);
    if (code == null && l.code == null) code = normalizeCode(l.name);
    if (code != null && code !== l.code) {
      const [x] =
        await tx`select 1 from org_job_level where org_id = ${orgId} and lower(code) = lower(${code}) limit 1`;
      if (x) throw conflict('Code ' + code + ' is already used.');
      l.code = code;
    }
    if (has(body, 'rank')) l.rank = Math.max(1, longVal(body, 'rank') ?? 1);
    if (has(body, 'managerial')) l.managerial = parseBool(body.managerial);
    if (has(body, 'active')) l.active = parseBool(body.active);
    let saved;
    if (id == null) {
      [saved] = await tx`
        insert into org_job_level (org_id, code, name, managerial, sort_rank, active)
        values (${orgId}, ${l.code!}, ${l.name}, ${l.managerial}, ${l.rank!}, ${
          l.active
        }) returning *`;
    } else {
      [saved] = await tx`
        update org_job_level set code = ${l.code!}, name = ${
          l.name
        }, managerial = ${l.managerial},
          sort_rank = ${l.rank!}, active = ${l.active}
        where id = ${id} and org_id = ${orgId} returning *`;
    }
    const out = levelJson(saved);
    await log(
      p,
      orgId,
      'JOB_LEVEL',
      out.id,
      id == null ? 'CREATE' : 'UPDATE',
      body,
      tx
    );
    return out;
  });
}

export async function deleteLevel(p: Principal, id: number): Promise<void> {
  await requireOrgPermission(p, PERM_JOBS);
  const orgId = p.orgId;
  await sql.begin(async (tx) => {
    const l = await requireLevel(orgId, id, tx);
    const [c] =
      await tx`select count(*)::int as n from org_job_position where org_id = ${orgId} and job_level_id = ${id}`;
    if (c.n > 0) throw conflict('Job positions still use this level.');
    if (
      (await allCurrentAssignments(orgId, todayLocal(), tx)).some(
        (a) => a.jobLevelId === id
      )
    ) {
      throw conflict('Employees still have this level. Deactivate it instead.');
    }
    await tx`delete from org_job_level where id = ${id} and org_id = ${orgId}`;
    await log(p, orgId, 'JOB_LEVEL', id, 'DELETE', { name: l.name }, tx);
  });
}

/** Sets the seniority order of all levels: ids from most to least senior. */
export async function reorderLevels(
  p: Principal,
  ids: unknown
): Promise<JobLevel[]> {
  await requireOrgPermission(p, PERM_JOBS);
  const orgId = p.orgId;
  if (!Array.isArray(ids))
    throw badRequest('The request could not be read. Check the data you sent.');
  return sql.begin(async (tx) => {
    const all = await levelsOf(orgId, tx);
    const byId = new Map(all.map((l) => [l.id, l]));
    let rank = 1;
    for (const raw of ids) {
      const l = byId.get(Number(raw));
      if (!l) throw notFound('Job level not found.');
      byId.delete(l.id);
      l.rank = rank++;
    }
    for (const l of all) if (byId.has(l.id)) l.rank = rank++;
    for (const l of all)
      await tx`update org_job_level set sort_rank = ${l.rank} where id = ${l.id}`;
    return levelsOf(orgId, tx);
  });
}

// ------------------------------------------------------------------ career grades

export async function grades(p: Principal): Promise<CareerGrade[]> {
  await ensureOrgSetup(p.orgId);
  await sql.begin((tx) => ensureDefaults(p.orgId, tx));
  return gradesOf(p.orgId);
}

export async function saveGrade(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
): Promise<CareerGrade> {
  await requireOrgPermission(p, PERM_JOBS);
  const orgId = p.orgId;
  body = body ?? {};
  return sql.begin(async (tx) => {
    const g: Partial<CareerGrade> & { active: boolean } =
      id == null ? { orgId, active: true } : await requireGrade(orgId, id, tx);
    const name = text(body, 'name');
    if (name != null) g.name = name;
    if (g.name == null) throw badRequest('Name is required.');
    const track = text(body, 'track');
    if (track != null) {
      const t = track.toUpperCase();
      if (t !== 'MANAGEMENT' && t !== 'INDIVIDUAL')
        throw badRequest('Track must be MANAGEMENT or INDIVIDUAL.');
      g.track = t;
    }
    if (g.track == null) g.track = 'INDIVIDUAL';
    if (has(body, 'rank')) g.rank = Math.max(1, longVal(body, 'rank') ?? 1);
    if (g.rank == null) {
      g.rank =
        (await gradesOf(orgId, tx)).filter((x) => x.track === g.track).length +
        1;
    }
    const codeExists = async (c: string) =>
      (
        await tx`select 1 from org_career_grade where org_id = ${orgId} and lower(code) = lower(${c}) limit 1`
      ).length > 0;
    let code: string | null =
      text(body, 'code') == null ? null : normalizeCode(text(body, 'code')!);
    if (code == null && g.code == null) {
      code = (g.track === 'MANAGEMENT' ? 'M' : 'IC') + g.rank;
      const base = code;
      let i = 2;
      while (await codeExists(code)) code = base + '_' + i++;
    }
    if (code != null && code !== g.code) {
      if (await codeExists(code))
        throw conflict('Code ' + code + ' is already used.');
      g.code = code;
    }
    if (has(body, 'active')) g.active = parseBool(body.active);
    let saved;
    if (id == null) {
      [saved] = await tx`
        insert into org_career_grade (org_id, track, name, code, sort_rank, active)
        values (${orgId}, ${g.track}, ${g.name}, ${g.code!}, ${g.rank}, ${
          g.active
        }) returning *`;
    } else {
      [saved] = await tx`
        update org_career_grade set track = ${g.track}, name = ${
          g.name
        }, code = ${g.code!},
          sort_rank = ${g.rank}, active = ${g.active}
        where id = ${id} and org_id = ${orgId} returning *`;
    }
    const out = gradeJson(saved);
    await log(
      p,
      orgId,
      'CAREER_GRADE',
      out.id,
      id == null ? 'CREATE' : 'UPDATE',
      body,
      tx
    );
    return out;
  });
}

export async function deleteGrade(p: Principal, id: number): Promise<void> {
  await requireOrgPermission(p, PERM_JOBS);
  const orgId = p.orgId;
  await sql.begin(async (tx) => {
    const g = await requireGrade(orgId, id, tx);
    const [c] =
      await tx`select count(*)::int as n from org_job_position where org_id = ${orgId} and career_grade_id = ${id}`;
    if (c.n > 0) throw conflict('Job positions still use this grade.');
    if (
      (await allCurrentAssignments(orgId, todayLocal(), tx)).some(
        (a) => a.careerGradeId === id
      )
    ) {
      throw conflict('Employees still have this grade. Deactivate it instead.');
    }
    await tx`delete from org_career_grade where id = ${id} and org_id = ${orgId}`;
    await log(p, orgId, 'CAREER_GRADE', id, 'DELETE', { name: g.name }, tx);
  });
}

// ------------------------------------------------------------------ positions

export interface PositionRow {
  id: number;
  orgId: string;
  code: string;
  title: string;
  unitId: number | null;
  jobLevelId: number | null;
  careerGradeId: number | null;
  reportsToPositionId: number | null;
  headcount: number;
  description: string | null;
  active: boolean;
}

/** findByOrgIdOrderByTitleAsc */
export async function positionsOf(
  orgId: string,
  db: Db = sql
): Promise<PositionRow[]> {
  return (await db`select * from org_job_position where org_id = ${orgId} order by title asc`) as unknown as PositionRow[];
}

export async function positionOf(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<PositionRow | null> {
  const [r] =
    await db`select * from org_job_position where id = ${id} and org_id = ${orgId}`;
  return (r as unknown as PositionRow) ?? null;
}

/** Positions with unit, level, grade, holders and vacancies. Optional filter by unit. */
export async function positions(
  p: Principal,
  unitId: number | null,
  db: Db = sql
): Promise<Record<string, unknown>[]> {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const t = await tree(orgId, db);
  const levelNames = new Map(
    (await levelsOf(orgId, db)).map((l) => [l.id, l.name])
  );
  const gradeNames = new Map(
    (await gradesOf(orgId, db)).map((g) => [g.id, g.name])
  );
  const holders = new Map<number, number[]>();
  for (const a of await allCurrentAssignments(orgId, todayLocal(), db)) {
    if (a.positionId != null) {
      if (!holders.has(a.positionId)) holders.set(a.positionId, []);
      holders.get(a.positionId)!.push(a.userId);
    }
  }
  const all = await positionsOf(orgId, db);
  const titles = new Map(all.map((x) => [x.id, x.title]));
  const out: Record<string, unknown>[] = [];
  for (const x of all) {
    if (unitId != null && unitId !== x.unitId) continue;
    const h = holders.get(x.id) ?? [];
    out.push({
      id: x.id,
      code: x.code,
      title: x.title,
      unitId: x.unitId,
      unitName:
        x.unitId == null || !t.byId.has(x.unitId)
          ? null
          : t.byId.get(x.unitId)!.name,
      unitPath: t.path(x.unitId),
      jobLevelId: x.jobLevelId,
      jobLevelName:
        x.jobLevelId == null ? null : levelNames.get(x.jobLevelId) ?? null,
      careerGradeId: x.careerGradeId,
      careerGradeName:
        x.careerGradeId == null
          ? null
          : gradeNames.get(x.careerGradeId) ?? null,
      reportsToPositionId: x.reportsToPositionId,
      reportsToTitle:
        x.reportsToPositionId == null
          ? null
          : titles.get(x.reportsToPositionId) ?? null,
      headcount: x.headcount,
      filled: h.length,
      vacancies: Math.max(0, x.headcount - h.length),
      holderIds: h,
      description: x.description,
      active: x.active
    });
  }
  return out;
}

export async function savePosition(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
) {
  await requireOrgPermission(p, PERM_JOBS);
  const orgId = p.orgId;
  body = body ?? {};
  return sql.begin(async (tx) => {
    let x: Partial<PositionRow> & { headcount: number; active: boolean };
    if (id == null) {
      x = { orgId, headcount: 1, active: true };
    } else {
      const found = await positionOf(orgId, id, tx);
      if (!found) throw notFound('Job position not found.');
      x = found;
    }
    const title = text(body, 'title');
    if (title != null) x.title = title;
    if (x.title == null) throw badRequest('Title is required.');
    if (has(body, 'unitId')) {
      const u = longVal(body, 'unitId');
      if (u != null) await ownUnit(orgId, u, tx);
      x.unitId = u;
    }
    if (has(body, 'jobLevelId')) {
      const l = longVal(body, 'jobLevelId');
      if (l != null) await requireLevel(orgId, l, tx);
      x.jobLevelId = l;
    }
    if (has(body, 'careerGradeId')) {
      const g = longVal(body, 'careerGradeId');
      if (g != null) await requireGrade(orgId, g, tx);
      x.careerGradeId = g;
    }
    if (has(body, 'reportsToPositionId')) {
      const r = longVal(body, 'reportsToPositionId');
      if (r != null) {
        if (r === x.id) throw badRequest('A position cannot report to itself.');
        if (!(await positionOf(orgId, r, tx)))
          throw notFound('Reports-to position not found.');
        // no loops in the reporting line
        let cur: number | null = r;
        const seen = new Set<number>();
        while (cur != null && !seen.has(cur)) {
          seen.add(cur);
          if (cur === x.id)
            throw badRequest(
              'That would make the reporting line go in a circle.'
            );
          const [row]: any[] =
            await tx`select reports_to_position_id from org_job_position where id = ${cur}`;
          cur = row?.reportsToPositionId ?? null;
        }
      }
      x.reportsToPositionId = r;
    }
    if (has(body, 'headcount')) {
      const h = longVal(body, 'headcount');
      if (h == null || h < 0 || h > 10000)
        throw badRequest('Headcount must be between 0 and 10000.');
      x.headcount = h;
    }
    if (has(body, 'description')) x.description = text(body, 'description');
    if (has(body, 'active')) x.active = parseBool(body.active);
    const codeExists = async (c: string) =>
      (
        await tx`select 1 from org_job_position where org_id = ${orgId} and lower(code) = lower(${c}) limit 1`
      ).length > 0;
    let code: string | null =
      text(body, 'code') == null ? null : normalizeCode(text(body, 'code')!);
    if (code == null && x.code == null) {
      const base = normalizeCode(x.title);
      code = base === '' ? 'POS' : base;
      let i = 2;
      while (await codeExists(code)) code = base + '-' + i++;
    }
    if (code != null && code !== x.code) {
      if (await codeExists(code))
        throw conflict('Code ' + code + ' is already used.');
      x.code = code;
    }
    const now = nowLocal();
    let pid: number;
    if (id == null) {
      const [r] = await tx`
        insert into org_job_position (org_id, code, title, unit_id, job_level_id, career_grade_id,
          reports_to_position_id, headcount, description, active, created_at, updated_at)
        values (${orgId}, ${x.code!}, ${x.title}, ${x.unitId ?? null}, ${
          x.jobLevelId ?? null
        }, ${x.careerGradeId ?? null},
          ${x.reportsToPositionId ?? null}, ${x.headcount}, ${
            x.description ?? null
          }, ${x.active}, ${now}, ${now})
        returning id`;
      pid = r.id;
    } else {
      await tx`
        update org_job_position set code = ${x.code!}, title = ${
          x.title
        }, unit_id = ${x.unitId ?? null},
          job_level_id = ${x.jobLevelId ?? null}, career_grade_id = ${
            x.careerGradeId ?? null
          },
          reports_to_position_id = ${
            x.reportsToPositionId ?? null
          }, headcount = ${x.headcount},
          description = ${x.description ?? null}, active = ${
            x.active
          }, updated_at = ${now}
        where id = ${id} and org_id = ${orgId}`;
      pid = id;
    }
    await log(
      p,
      orgId,
      'POSITION',
      pid,
      id == null ? 'CREATE' : 'UPDATE',
      body,
      tx
    );
    const view = (await positions(p, null, tx)).find((m) => m.id === pid);
    if (!view) throw notFound('Job position not found.');
    return view;
  });
}

export async function deletePosition(p: Principal, id: number): Promise<void> {
  await requireOrgPermission(p, PERM_JOBS);
  const orgId = p.orgId;
  await sql.begin(async (tx) => {
    const x = await positionOf(orgId, id, tx);
    if (!x) throw notFound('Job position not found.');
    const today = todayLocal();
    const [h] = await tx`
      select count(*)::int as n from org_employee_assignment
      where org_id = ${orgId} and position_id = ${id} and start_date <= ${today} and (end_date is null or end_date >= ${today})`;
    if (h.n > 0)
      throw conflict('Employees hold this position. Move them first.');
    const [r] =
      await tx`select count(*)::int as n from org_job_position where org_id = ${orgId} and reports_to_position_id = ${id}`;
    if (r.n > 0) throw conflict('Other positions report to this one.');
    await tx`delete from org_job_position where id = ${id} and org_id = ${orgId}`;
    await log(p, orgId, 'POSITION', id, 'DELETE', { title: x.title }, tx);
  });
}
