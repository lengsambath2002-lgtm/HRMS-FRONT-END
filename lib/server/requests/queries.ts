import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { loadCurrentUser } from '../core/user-service';
import { delegatorsOf } from '../core/approvers';
import { todayLocal } from '../time';
import type {
  FormKind,
  RequestRow,
  RequestStatus,
  TypedValues,
  WorkflowType
} from './kinds';
import { kindOf } from './registry';
import { parseFields, parseValues } from './fields';
import {
  HR_VERIFIED_LEAVE_TYPES,
  isHrVerifiedLeaveType
} from '../leave/leave-rules';

/**
 * Reading form_request rows and turning them into the engine's JSON (docs/REQUESTS_DESIGN.md
 * "Engine response shapes"). Every query filters by org_id.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Frag = any;

export const OPEN: RequestStatus[] = ['PENDING', 'IN_APPROVAL'];
export const STATUSES: RequestStatus[] = [
  'PENDING',
  'IN_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED'
];
export const WORKFLOWS: WorkflowType[] = [
  'LEAVE',
  'OVERTIME',
  'ATTENDANCE',
  'HR_REQUEST'
];
export const isOpen = (s: string) => s === 'PENDING' || s === 'IN_APPROVAL';

/**
 * Leave types whose last manager approval still waits for HR (LeaveRules.HR_VERIFIED_LEAVE_TYPES): the
 * request stays IN_APPROVAL until an HR admin decides.
 */
export const needsHrFinal = (r: {
  formKind: string;
  leaveTypeId?: string | null;
}) => r.formKind === 'LEAVE' && isHrVerifiedLeaveType(r.leaveTypeId);

/** A form_request row (camelCase columns) with the joins the views need. */
export interface ReqRecord extends TypedValues {
  id: number;
  orgId: string;
  formId: number | null;
  formName: string;
  formKind: FormKind;
  formColor: string | null;
  fieldsJson: string;
  valuesJson: string;
  userId: number;
  status: RequestStatus;
  submittedAt: string;
  decidedAt: string | null;
  decidedById: number | null;
  decisionNote: string | null;
  appliedNote: string | null;
  workflowType: WorkflowType;
  ccUserIds: number[] | null;
  updatedAt: string | null;
  legacySource: string | null;
  legacyId: number | null;
  // joins
  empLoginId?: string;
  empFullName?: string | null;
  empPosition?: string | null;
  empPhoto?: string | null;
  empDepartment?: string | null;
  decidedByName?: string | null;
  leaveTypeName?: string | null;
}

export interface StepRecord {
  id: number;
  requestId: number;
  level: number;
  approverId: number;
  decision: 'APPROVED' | 'REJECTED' | null;
  comment: string | null;
  decidedAt: string | null;
  actedById: number | null;
  createdAt: string | null;
  approverName?: string | null;
  approverLoginId?: string | null;
  approverPhoto?: string | null;
  actedByName?: string | null;
}

export const REQ_COLS = (db: Db) => db`
  r.id, r.org_id, r.form_id, r.form_name, r.form_kind, r.form_color, r.fields_json, r.values_json, r.user_id, r.status,
  r.submitted_at, r.decided_at, r.decided_by_id, r.decision_note, r.applied_note, r.workflow_type, r.leave_type_id,
  r.start_date, r.end_date, r.start_shift, r.end_shift, r.days, r.start_time, r.end_time, r.minutes, r.overtime_type,
  r.file, r.cc_user_ids, r.updated_at, r.legacy_source, r.legacy_id`;

const VIEW_JOINS = (db: Db) => db`
  join users u on u.id = r.user_id
  left join department d on d.id = u.department_id
  left join users dbu on dbu.id = r.decided_by_id
  left join leave_type lt on lt.id = r.leave_type_id`;

const VIEW_COLS = (db: Db) => db`
  ${REQ_COLS(
    db
  )}, u.login_id as emp_login_id, coalesce(nullif(u.full_name, ''), u.login_id) as emp_full_name,
  u.position as emp_position, u.profile_photo as emp_photo, d.name as emp_department,
  coalesce(nullif(dbu.full_name, ''), dbu.login_id) as decided_by_name, lt.name as leave_type_name`;

/** `col = any(ids)` that also works with an empty list. */
export const anyIds = (db: Db, ids: Iterable<number>) =>
  db`any(${db.array([...ids])}::bigint[])`;

/** RequestRow (what a kind gets) from a record. */
export function toRow(r: ReqRecord): RequestRow {
  return {
    id: r.id,
    orgId: r.orgId,
    formId: r.formId,
    formKind: r.formKind,
    formName: r.formName,
    userId: r.userId,
    status: r.status,
    values: parseValues(r.valuesJson),
    submittedAt: r.submittedAt,
    decidedAt: r.decidedAt,
    ...typedOf(r)
  };
}

/** The typed columns of a record (for kinds and EDITED events). */
export function typedOf(r: TypedValues): TypedValues {
  return {
    leaveTypeId: r.leaveTypeId ?? null,
    startDate: r.startDate ?? null,
    endDate: r.endDate ?? null,
    startShift: r.startShift ?? null,
    endShift: r.endShift ?? null,
    days: r.days ?? null,
    startTime: r.startTime ?? null,
    endTime: r.endTime ?? null,
    minutes: r.minutes ?? null,
    overtimeType: (r.overtimeType ?? null) as TypedValues['overtimeType'],
    file: r.file ?? null
  };
}

/** One request (company-scoped), with the view joins; `lock` = select … for update of r. */
export async function loadRecord(
  orgId: string,
  id: number,
  db: Db = sql,
  lock = false
): Promise<ReqRecord | null> {
  const [r] = lock
    ? await db`select ${REQ_COLS(
        db
      )} from form_request r where r.id = ${id} and r.org_id = ${orgId} for update`
    : await db`select ${VIEW_COLS(db)} from form_request r ${VIEW_JOINS(
        db
      )} where r.id = ${id} and r.org_id = ${orgId}`;
  return (r as unknown as ReqRecord) ?? null;
}

export async function loadSteps(
  requestIds: number[],
  db: Db = sql,
  lock = false
): Promise<Map<number, StepRecord[]>> {
  const out = new Map<number, StepRecord[]>();
  if (requestIds.length === 0) return out;
  const rows = lock
    ? await db`select s.* from form_request_step s where s.request_id = ${anyIds(
        db,
        requestIds
      )} order by s.request_id, s.level, s.id for update`
    : await db`
        select s.*, coalesce(nullif(a.full_name, ''), a.login_id) as approver_name, a.login_id as approver_login_id,
               a.profile_photo as approver_photo, coalesce(nullif(b.full_name, ''), b.login_id) as acted_by_name
        from form_request_step s
        join users a on a.id = s.approver_id
        left join users b on b.id = s.acted_by_id
        where s.request_id = ${anyIds(db, requestIds)}
        order by s.request_id, s.level, s.id`;
  for (const s of rows as unknown as StepRecord[]) {
    const list = out.get(s.requestId) ?? [];
    list.push(s);
    out.set(s.requestId, list);
  }
  return out;
}

/** The step whose turn it is: the lowest level nobody decided yet. */
export const currentStep = (steps: StepRecord[]) =>
  steps
    .filter((s) => s.decision == null)
    .sort((a, b) => a.level - b.level || a.id - b.id)[0] ?? null;

// ------------------------------------------------------------------ who is looking

export interface Me {
  p: Principal;
  orgId: string;
  userId: number;
  isHr: boolean;
  /** per workflow type: me and the people I decide for (delegations in effect today) */
  acts: Map<WorkflowType, Set<number>>;
}

/** The signed-in employee with the delegations they act on today. */
export async function meOf(p: Principal, db: Db = sql): Promise<Me> {
  const u = await loadCurrentUser(p, db === sql ? {} : { db });
  const acts = new Map<WorkflowType, Set<number>>();
  const today = todayLocal();
  const [any] = await db`
    select 1 from org_approval_delegation
    where org_id = ${p.orgId} and delegate_id = ${u.id} and active = true and start_date <= ${today} and end_date >= ${today}
    limit 1`;
  for (const wf of WORKFLOWS) {
    const ids = any ? await delegatorsOf(p.orgId, u.id, wf, today, db) : [];
    acts.set(wf, new Set([u.id, ...ids]));
  }
  return {
    p,
    orgId: p.orgId,
    userId: u.id,
    isHr: p.roles.has('HR_ADMIN'),
    acts
  };
}

export const actsFor = (me: Me, wf: WorkflowType, approverId: number) =>
  (me.acts.get(wf) ?? new Set([me.userId])).has(approverId);

/** SQL: step `s` belongs to me or to someone I decide for (per the request's workflow type). */
export function stepIsMine(me: Me, db: Db = sql): Frag {
  let f: Frag = db`s.approver_id = ${me.userId}`;
  for (const wf of WORKFLOWS) {
    const others = [...(me.acts.get(wf) ?? [])].filter(
      (id) => id !== me.userId
    );
    if (others.length)
      f = db`${f} or (r.workflow_type = ${wf} and s.approver_id = ${anyIds(
        db,
        others
      )})`;
  }
  return db`(${f})`;
}

/** SQL: an open request only HR can move on (no approvers, or an HR-verified leave all managers approved). */
export const waitsForHr = (db: Db = sql): Frag => db`(
  r.status in ('PENDING', 'IN_APPROVAL') and (
    not exists (select 1 from form_request_step s0 where s0.request_id = r.id)
    or (r.form_kind = 'LEAVE' and r.leave_type_id = ${anyText(db, [
      ...HR_VERIFIED_LEAVE_TYPES
    ])}
        and not exists (select 1 from form_request_step s0 where s0.request_id = r.id and s0.decision is null))))`;

const anyText = (db: Db, v: string[]) => db`any(${db.array(v)}::text[])`;

// ------------------------------------------------------------------ permissions on one request

export interface Abilities {
  mine: boolean;
  myTurn: boolean;
  canDecide: boolean;
  canCancel: boolean;
  myLevel: number | null;
}

export function abilities(
  me: Me,
  r: ReqRecord,
  steps: StepRecord[]
): Abilities {
  const open = isOpen(r.status);
  const mine = r.userId === me.userId;
  const cur = currentStep(steps);
  const myTurn = open && !!cur && actsFor(me, r.workflowType, cur.approverId);
  const myStep =
    steps.find((s) => actsFor(me, r.workflowType, s.approverId)) ?? null;
  // own request: only when a step names me myself (a company's only HR admin, "self-top-admin")
  const ownOk = !mine || (myTurn && cur!.approverId === me.userId);
  const hrCan = me.isHr && !mine;
  const canDecide = open && ownOk && (myTurn || hrCan);
  return {
    mine,
    myTurn,
    canDecide,
    canCancel: open && mine,
    myLevel: myStep?.level ?? null
  };
}

// ------------------------------------------------------------------ JSON

const person = (
  id: number | null,
  name: string | null | undefined,
  loginId?: string | null
) =>
  id == null
    ? null
    : {
        id,
        fullName: name ?? null,
        ...(loginId !== undefined ? { loginId } : {})
      };

/** The list item (docs/REQUESTS_DESIGN.md "Engine response shapes"). */
export function itemView(me: Me, r: ReqRecord, steps: StepRecord[]) {
  const row = toRow(r);
  const ab = abilities(me, r, steps);
  const cur = isOpen(r.status) ? currentStep(steps) : null;
  let summary = r.formName;
  try {
    summary = kindOf(r.formKind).summary(row);
  } catch {
    /* a kind's summary never breaks a list */
  }
  const employee = {
    id: r.userId,
    loginId: r.empLoginId ?? null,
    fullName: r.empFullName ?? null,
    position: r.empPosition ?? null,
    department: r.empDepartment ?? null,
    profilePhoto: r.empPhoto ?? null
  };
  return {
    id: r.id,
    docId: r.formId != null ? `form:${r.formId}` : null,
    formId: r.formId,
    kind: r.formKind,
    formKind: r.formKind,
    formName: r.formName,
    formColor: r.formColor,
    workflowType: r.workflowType,
    status: r.status,
    submittedAt: r.submittedAt,
    decidedAt: r.decidedAt,
    decidedBy: r.decidedByName ?? null,
    decisionNote: r.decisionNote,
    appliedNote: r.appliedNote,
    employee,
    user: {
      id: employee.id,
      fullName: employee.fullName,
      loginId: employee.loginId,
      department: employee.department,
      position: employee.position
    },
    summary,
    leaveTypeId: r.leaveTypeId ?? null,
    leaveTypeName: r.leaveTypeName ?? null,
    startDate: r.startDate ?? null,
    endDate: r.endDate ?? null,
    startShift: r.startShift ?? null,
    endShift: r.endShift ?? null,
    days: r.days ?? null,
    startTime: r.startTime ?? null,
    endTime: r.endTime ?? null,
    minutes: r.minutes ?? null,
    overtimeType: r.overtimeType ?? null,
    file: r.file ?? null,
    values: row.values,
    fields: parseFields(r.fieldsJson),
    currentLevel: cur?.level ?? null,
    waitingForHr:
      isOpen(r.status) &&
      (steps.length === 0 || (cur == null && needsHrFinal(r))),
    steps: steps.map((s) => ({
      level: s.level,
      approver: {
        id: s.approverId,
        fullName: s.approverName ?? null,
        loginId: s.approverLoginId ?? null,
        profilePhoto: s.approverPhoto ?? null
      },
      name: s.approverName ?? null,
      loginId: s.approverLoginId ?? null,
      decision: s.decision,
      comment: s.comment,
      decidedAt: s.decidedAt,
      actedBy: person(s.actedById, s.actedByName)
    })),
    myStep:
      ab.myLevel != null
        ? { level: ab.myLevel, canDecide: ab.canDecide && ab.myTurn }
        : null,
    mine: ab.mine,
    canDecide: ab.canDecide,
    canCancel: ab.canCancel
  };
}
export type ItemView = ReturnType<typeof itemView>;

/** Items for these records, steps loaded in one query. */
export async function itemViews(me: Me, records: ReqRecord[], db: Db = sql) {
  const steps = await loadSteps(
    records.map((r) => r.id),
    db
  );
  return records.map((r) => itemView(me, r, steps.get(r.id) ?? []));
}

// ------------------------------------------------------------------ paged lists

export interface ListParams {
  page: number;
  size: number;
  sortDirection: 'ASC' | 'DESC';
  /** statuses to list; null = all */
  statuses: RequestStatus[] | null;
}

export type Counts = Record<RequestStatus | 'OPEN' | 'DONE' | 'ALL', number>;

/**
 * One page of requests matching `where` (alias r, u, d) plus the status counts of everything matching it
 * (any status). `priority`: open first, then rejected, approved, cancelled (the old team lists' order).
 */
export async function pageOf(
  me: Me,
  where: Frag,
  lp: ListParams,
  priority: boolean
) {
  const dir = lp.sortDirection === 'ASC' ? sql`asc` : sql`desc`;
  const statusWhere = lp.statuses
    ? sql`and r.status = ${anyText(sql, lp.statuses)}`
    : sql``;
  const order = priority
    ? sql`case r.status when 'PENDING' then 1 when 'IN_APPROVAL' then 2 when 'REJECTED' then 3 when 'APPROVED' then 4 else 5 end,
          r.submitted_at ${dir}, r.id ${dir}`
    : sql`r.submitted_at ${dir}, r.id ${dir}`;
  const [rows, countRows] = await Promise.all([
    sql`
      select ${VIEW_COLS(sql)} from form_request r ${VIEW_JOINS(sql)}
      where ${where} ${statusWhere}
      order by ${order}
      limit ${lp.size} offset ${lp.page * lp.size}`,
    sql`
      select r.status, count(*)::int as n from form_request r
      join users u on u.id = r.user_id left join department d on d.id = u.department_id
      where ${where} group by r.status`
  ]);
  const counts = countsOf(
    countRows as unknown as { status: RequestStatus; n: number }[]
  );
  const total = lp.statuses
    ? lp.statuses.reduce((a, s) => a + (counts[s] ?? 0), 0)
    : counts.ALL;
  const items = await itemViews(me, rows as unknown as ReqRecord[]);
  return {
    payload: { items, counts },
    pagination: {
      page: lp.page,
      size: lp.size,
      totalElements: total,
      totalPages: lp.size > 0 ? Math.ceil(total / lp.size) : 0
    }
  };
}

export function countsOf(rows: { status: RequestStatus; n: number }[]): Counts {
  const c = {
    PENDING: 0,
    IN_APPROVAL: 0,
    APPROVED: 0,
    REJECTED: 0,
    CANCELLED: 0,
    OPEN: 0,
    DONE: 0,
    ALL: 0
  } as Counts;
  for (const r of rows) {
    if (r.status in c) c[r.status] = Number(r.n);
    c.ALL += Number(r.n);
  }
  c.OPEN = c.PENDING + c.IN_APPROVAL;
  c.DONE = c.APPROVED + c.REJECTED;
  return c;
}
