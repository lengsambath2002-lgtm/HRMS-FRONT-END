/**
 * Demo organization structure on top of departments() and people(): job levels, career grades,
 * positions, assignment history, approval workflows, delegations and a change log.
 * Everything here is invented.
 */
import { dayOffset, nextId, nowIso, save, table } from './db';
import {
  COMPANY,
  Department,
  Person,
  departmentById,
  departments,
  people,
  personById
} from './people';

export const UNIT_TYPE_LABELS: Record<string, string> = {
  GROUP: 'Group',
  COMPANY: 'Company',
  SUBSIDIARY: 'Subsidiary',
  BRANCH: 'Branch',
  BUSINESS_UNIT: 'Business Unit',
  DIVISION: 'Division',
  DEPARTMENT: 'Department',
  SECTION: 'Section',
  TEAM: 'Team'
};
export const UNIT_TYPE_ORDER = Object.keys(UNIT_TYPE_LABELS);

/** Company settings changed in the demo (location, branding), kept across reloads and applied to COMPANY. */
export const companySettings = () =>
  table<Record<string, any>>('companySettings', () => ({}));
export const applyCompany = () => Object.assign(COMPANY, companySettings());
if (typeof window !== 'undefined') applyCompany();

// ------------------------------------------------------------------ tables

export type JobLevel = {
  id: number;
  code: string;
  name: string;
  rank: number;
  managerial: boolean;
  active: boolean;
};
export type CareerGrade = {
  id: number;
  code: string;
  name: string;
  track: 'MANAGEMENT' | 'INDIVIDUAL';
  rank: number;
  active: boolean;
};
export type Position = {
  id: number;
  code: string;
  title: string;
  unitId: number | null;
  jobLevelId: number | null;
  careerGradeId: number | null;
  reportsToPositionId: number | null;
  headcount: number;
  description: string | null;
  active: boolean;
};
export type Assignment = {
  id: number;
  userId: number;
  primary: boolean;
  changeType: string | null;
  startDate: string;
  endDate: string | null;
  unitId: number | null;
  positionId: number | null;
  positionTitle?: string | null;
  jobLevelId: number | null;
  careerGradeId: number | null;
  reportingManagerId: number | null;
  employmentType: string | null;
  reason: string | null;
  createdBy: string | null;
  createdAt: string;
};
export type WorkflowStep = {
  approverType: string;
  approverUserId?: number | null;
  unitType?: string | null;
};
export type Workflow = {
  id: number;
  name: string;
  requestType: string;
  unitId: number | null;
  active: boolean;
  steps: WorkflowStep[];
};
export type Delegation = {
  id: number;
  delegatorId: number;
  delegateId: number;
  startDate: string;
  endDate: string;
  requestType: string | null;
  reason: string | null;
  active: boolean;
};
export type ChangeLog = {
  id: number;
  entityType: string;
  entityId: number | null;
  action: string;
  detail: string | null;
  actorUserId: number | null;
  createdAt: string;
};

export const jobLevels = () =>
  table<JobLevel[]>('org.jobLevels', () =>
    [
      ['L1', 'Associate', false],
      ['L2', 'Staff', false],
      ['L3', 'Senior', false],
      ['L4', 'Lead', true],
      ['L5', 'Manager', true],
      ['L6', 'Executive', true]
    ].map(([code, name, managerial], i) => ({
      id: i + 1,
      code: code as string,
      name: name as string,
      rank: i + 1,
      managerial: managerial as boolean,
      active: true
    }))
  );

export const careerGrades = () =>
  table<CareerGrade[]>('org.careerGrades', () =>
    [
      ['IC1', 'Individual 1', 'INDIVIDUAL'],
      ['IC2', 'Individual 2', 'INDIVIDUAL'],
      ['IC3', 'Individual 3', 'INDIVIDUAL'],
      ['IC4', 'Individual 4', 'INDIVIDUAL'],
      ['M1', 'Management 1', 'MANAGEMENT'],
      ['M2', 'Management 2', 'MANAGEMENT'],
      ['M3', 'Management 3', 'MANAGEMENT']
    ].map(([code, name, track], i) => ({
      id: i + 1,
      code: code as string,
      name: name as string,
      track: track as CareerGrade['track'],
      rank: i + 1,
      active: true
    }))
  );

const LEVEL_OF = (title: string) =>
  /chief/i.test(title)
    ? 6
    : /manager/i.test(title)
    ? 5
    : /lead/i.test(title)
    ? 4
    : /senior/i.test(title)
    ? 3
    : 2;

/** One position per distinct title in each unit, seeded from the people's job titles. */
export const positions = () =>
  table<Position[]>('org.positions', () => {
    const rows: Position[] = [];
    people().forEach((p) => {
      const found = rows.find(
        (r) => r.title === p.position && r.unitId === p.departmentId
      );
      if (found) {
        found.headcount += 1;
        return;
      }
      const lvl = LEVEL_OF(p.position);
      rows.push({
        id: rows.length + 1,
        code: `POS-${String(rows.length + 1).padStart(3, '0')}`,
        title: p.position,
        unitId: p.departmentId,
        jobLevelId: lvl,
        careerGradeId: lvl >= 4 ? Math.min(7, lvl + 1) : lvl,
        reportsToPositionId: null,
        headcount: 1,
        description: null,
        active: true
      });
    });
    // reporting lines between positions follow the holders' managers
    rows.forEach((r) => {
      const holder = people().find(
        (p) => p.position === r.title && p.departmentId === r.unitId
      );
      const mgr = holder?.managerId ? personById(holder.managerId) : null;
      if (mgr)
        r.reportsToPositionId =
          rows.find(
            (x) => x.title === mgr.position && x.unitId === mgr.departmentId
          )?.id ?? null;
    });
    // two open roles so the vacancy numbers have something to show
    const dev = rows.find((r) => r.title === 'Backend Developer');
    if (dev) dev.headcount += 1;
    const ae = rows.find((r) => r.title === 'Account Executive');
    if (ae) ae.headcount += 1;
    return rows;
  });

export const assignments = () =>
  table<Assignment[]>('org.assignments', () => {
    const pos = positions();
    const rows: Assignment[] = people().map((p, i) => ({
      id: i + 1,
      userId: p.id,
      primary: true,
      changeType: 'HIRE',
      startDate: p.hiredDate,
      endDate: null,
      unitId: p.departmentId,
      positionId:
        pos.find((x) => x.title === p.position && x.unitId === p.departmentId)
          ?.id ?? null,
      jobLevelId: LEVEL_OF(p.position),
      careerGradeId: null,
      reportingManagerId: p.managerId,
      employmentType: 'FULL_TIME',
      reason: 'Starting record',
      createdBy: 'hr.admin',
      createdAt: `${p.hiredDate}T09:00:00`
    }));
    // one promotion in the history
    const lead = rows.find((a) => a.userId === 6);
    if (lead) {
      lead.endDate = dayOffset(-120);
      rows.push({
        ...lead,
        id: rows.length + 1,
        changeType: 'PROMOTION',
        startDate: dayOffset(-119),
        endDate: null,
        jobLevelId: 4,
        reason: 'Leads the new mobile team',
        createdAt: `${dayOffset(-119)}T10:00:00`
      });
    }
    return rows;
  });

export const workflows = () =>
  table<Workflow[]>('org.workflows', () => [
    {
      id: 1,
      name: 'Leave: manager then HR',
      requestType: 'LEAVE',
      unitId: null,
      active: true,
      steps: [
        { approverType: 'REPORTING_MANAGER' },
        { approverType: 'HR_ADMIN' }
      ]
    },
    {
      id: 2,
      name: 'Overtime: unit head',
      requestType: 'OVERTIME',
      unitId: null,
      active: true,
      steps: [{ approverType: 'UNIT_HEAD' }]
    },
    {
      id: 3,
      name: 'Engineering leave',
      requestType: 'LEAVE',
      unitId: 2,
      active: true,
      steps: [
        { approverType: 'REPORTING_MANAGER' },
        { approverType: 'UNIT_HEAD' },
        { approverType: 'HR_ADMIN' }
      ]
    }
  ]);

export const delegations = () =>
  table<Delegation[]>('org.delegations', () => [
    {
      id: 1,
      delegatorId: 2,
      delegateId: 6,
      startDate: dayOffset(-2),
      endDate: dayOffset(5),
      requestType: 'LEAVE',
      reason: 'Conference trip',
      active: true
    },
    {
      id: 2,
      delegatorId: 9,
      delegateId: 10,
      startDate: dayOffset(20),
      endDate: dayOffset(27),
      requestType: null,
      reason: 'Annual leave',
      active: true
    }
  ]);

export const changeLog = () =>
  table<ChangeLog[]>('org.changeLog', () => [
    {
      id: 1,
      entityType: 'UNIT',
      entityId: 5,
      action: 'CREATE',
      detail: 'Created Mobile Team under Engineering',
      actorUserId: 1,
      createdAt: `${dayOffset(-120)}T10:00:00`
    },
    {
      id: 2,
      entityType: 'ASSIGNMENT',
      entityId: 6,
      action: 'PROMOTION',
      detail: 'Sreyneang Ouk promoted to Mobile Lead',
      actorUserId: 1,
      createdAt: `${dayOffset(-119)}T10:00:00`
    }
  ]);

export function logChange(
  entityType: string,
  entityId: number | null,
  action: string,
  detail: string,
  actor?: Person
) {
  const rows = changeLog();
  rows.unshift({
    id: nextId(rows),
    entityType,
    entityId,
    action,
    detail,
    actorUserId: actor?.id ?? null,
    createdAt: nowIso()
  });
  rows.splice(50);
  save('org.changeLog');
}

// ------------------------------------------------------------------ views

const activePeople = () => people().filter((p) => p.activeStatus !== 'N');

export function unitPath(id: number | null | undefined): string | null {
  if (!id) return null;
  const names: string[] = [];
  let d = departmentById(id);
  const seen = new Set<number>();
  while (d && !seen.has(d.id)) {
    seen.add(d.id);
    names.unshift(d.name);
    d = d.parentId ? departmentById(d.parentId) : undefined;
  }
  return names.join(' / ') || null;
}

/** The unit and every unit below it. */
export function subtreeIds(id: number): number[] {
  const out = [id];
  for (let i = 0; i < out.length; i++)
    departments()
      .filter((d) => d.parentId === out[i])
      .forEach((d) => out.push(d.id));
  return out;
}

export const personRef = (p: Person | undefined | null) =>
  p
    ? {
        id: p.id,
        name: p.fullName,
        position: p.position,
        photo: p.profilePhoto
      }
    : null;

export function orgPerson(p: Person) {
  const d = departmentById(p.departmentId);
  return {
    id: p.id,
    loginId: p.loginId,
    name: p.fullName,
    position: p.position,
    email: p.email,
    photo: p.profilePhoto,
    unitId: d ? d.id : null,
    unitName: d?.name ?? null,
    unitPath: d ? unitPath(d.id) : null,
    isHead: !!d && d.headUserId === p.id
  };
}

export const holdersOf = (pos: Position) =>
  activePeople().filter(
    (p) =>
      p.position === pos.title &&
      (pos.unitId == null || p.departmentId === pos.unitId)
  );

export function positionView(pos: Position) {
  const holders = holdersOf(pos);
  const reportsTo = pos.reportsToPositionId
    ? positions().find((x) => x.id === pos.reportsToPositionId)
    : null;
  return {
    id: pos.id,
    code: pos.code,
    title: pos.title,
    unitId: pos.unitId,
    unitName: departmentById(pos.unitId)?.name ?? null,
    unitPath: unitPath(pos.unitId),
    jobLevelId: pos.jobLevelId,
    jobLevelName:
      jobLevels().find((l) => l.id === pos.jobLevelId)?.name ?? null,
    careerGradeId: pos.careerGradeId,
    careerGradeName:
      careerGrades().find((g) => g.id === pos.careerGradeId)?.name ?? null,
    reportsToPositionId: pos.reportsToPositionId,
    reportsToTitle: reportsTo?.title ?? null,
    headcount: pos.headcount,
    filled: holders.length,
    vacancies: Math.max(0, pos.headcount - holders.length),
    holderIds: holders.map((h) => h.id),
    description: pos.description,
    active: pos.active
  };
}

export function unitView(d: Department) {
  const all = activePeople();
  const tree = subtreeIds(d.id);
  const pos = positions()
    .filter((p) => p.unitId === d.id && p.active)
    .map(positionView);
  const type = (d.unitType as string) || 'DEPARTMENT';
  return {
    id: d.id,
    name: d.name,
    code: d.departmentCode,
    type,
    typeLabel: UNIT_TYPE_LABELS[type] || type,
    parentId: d.parentId,
    sortOrder: d.sortOrder,
    active: (d as any).active !== false,
    description: d.description,
    headUserId: d.headUserId,
    head: personRef(personById(d.headUserId ?? -1)),
    memberCount: all.filter((p) => p.departmentId === d.id).length,
    totalCount: all.filter((p) => tree.includes(p.departmentId)).length,
    childCount: departments().filter((x) => x.parentId === d.id).length,
    positionCount: pos.length,
    vacancyCount: pos.reduce((n, p) => n + p.vacancies, 0),
    path: unitPath(d.id) || d.name
  };
}

const sorted = (rows: Department[]) =>
  [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
export const orderedUnits = () => sorted(departments());

export function orgTreeView() {
  const units = orderedUnits().map(unitView);
  const all = activePeople();
  return {
    company: { id: COMPANY.id, name: COMPANY.name, code: COMPANY.code },
    units,
    unassignedCount: all.filter((p) => !departmentById(p.departmentId)).length,
    employeeCount: all.length
  };
}

export function assignmentView(a: Assignment) {
  const p = personById(a.userId);
  const pos = positions().find((x) => x.id === a.positionId);
  // branch / department / team names along the unit's path
  const chain: Department[] = [];
  let d = departmentById(a.unitId);
  while (d) {
    chain.unshift(d);
    d = d.parentId ? departmentById(d.parentId) : undefined;
  }
  const ofType = (t: string) =>
    chain.filter((u) => u.unitType === t).pop()?.name ?? null;
  return {
    id: a.id,
    userId: a.userId,
    userName: p?.fullName,
    primary: a.primary,
    changeType: a.changeType,
    startDate: a.startDate,
    endDate: a.endDate,
    unitId: a.unitId,
    unitName: departmentById(a.unitId)?.name ?? null,
    unitPath: unitPath(a.unitId),
    branchName: ofType('BRANCH'),
    departmentName: ofType('DEPARTMENT'),
    teamName: ofType('TEAM'),
    positionId: a.positionId,
    positionTitle: pos?.title ?? a.positionTitle ?? null,
    jobLevelId: a.jobLevelId,
    jobLevelName: jobLevels().find((l) => l.id === a.jobLevelId)?.name ?? null,
    careerGradeId: a.careerGradeId,
    careerGradeName:
      careerGrades().find((g) => g.id === a.careerGradeId)?.name ?? null,
    reportingManagerId: a.reportingManagerId,
    reportingManagerName:
      personById(a.reportingManagerId ?? -1)?.fullName ?? null,
    employmentType: a.employmentType,
    reason: a.reason,
    createdBy: a.createdBy,
    createdAt: a.createdAt
  };
}

/** Starting record for someone added to the company (new employee, approved sign-up). */
export function recordHire(p: Person, by?: string | null) {
  const rows = assignments();
  rows.push({
    id: nextId(rows),
    userId: p.id,
    primary: true,
    changeType: 'HIRE',
    startDate: p.hiredDate,
    endDate: null,
    unitId: p.departmentId || null,
    positionId:
      positions().find(
        (x) => x.title === p.position && x.unitId === p.departmentId
      )?.id ?? null,
    jobLevelId: null,
    careerGradeId: null,
    reportingManagerId: p.managerId,
    employmentType: 'FULL_TIME',
    reason: 'Starting record',
    createdBy: by ?? null,
    createdAt: nowIso()
  });
  save('org.assignments');
}

/** The nearest unit head above (or of) a person's unit, skipping the person themselves. */
export function unitHeadFor(
  p: Person,
  startUnitId?: number | null
): Person | undefined {
  let d = departmentById(startUnitId ?? p.departmentId);
  while (d) {
    if (d.headUserId && d.headUserId !== p.id) return personById(d.headUserId);
    d = d.parentId ? departmentById(d.parentId) : undefined;
  }
  return undefined;
}
