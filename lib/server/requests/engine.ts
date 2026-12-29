import 'server-only';
import { sql, type Db } from '../db';
import { ApiError, badRequest, conflict, forbidden, notFound } from '../http';
import { nowLocal, todayLocal } from '../time';
import { permissionsOf, type Principal } from '../auth';
import { deny } from '../access-policy';
import { resolveApprovers, canActFor } from '../core/approvers';
import { has } from '../core/role-service';
import { mine as myReach, everyone, type Reach } from '../core/org-scope';
import { findUsersByLoginIds, loadCurrentUser } from '../core/user-service';
import type {
  FormKind,
  KindContext,
  RequestStatus,
  TypedValues,
  WorkflowType
} from './kinds';
import { isBuiltInKind, kindOf } from './registry';
import {
  RESERVED_KEYS,
  cleanValues,
  parseDate,
  parseFields,
  daysBetween,
  type Json,
  type StoredField
} from './fields';
import {
  formFields,
  parseDocFilter,
  resolveForm,
  type DocFilter
} from './forms';
import {
  OPEN,
  anyIds,
  currentStep,
  isOpen,
  itemView,
  loadRecord,
  loadSteps,
  meOf,
  needsHrFinal,
  pageOf,
  stepIsMine,
  toRow,
  typedOf,
  waitsForHr,
  type Frag,
  type ListParams,
  type Me,
  type ReqRecord,
  type StepRecord,
  REQ_COLS
} from './queries';
import {
  notifyCancelled,
  notifyDecided,
  notifyTurn,
  type Actor
} from './notify';
import { runSafely } from '../core/service-async';
import { deleteFile } from '../core/file-system-storage-service';

/**
 * The unified Request / Approve engine (docs/REQUESTS_DESIGN.md). Leave, overtime, attendance corrections
 * and HR forms are all form_request rows; each built-in kind validates its own values and applies its effect
 * (lib/server/requests/kinds/*). Ports FormRequestService (submit, mine, review, detail, cancel, decide,
 * decideMany, waitingForMe) and the leave/overtime rules that were about requests rather than kinds
 * (cancel, HR edit, HR verification of sick/special/maternity leave, the /team access rule for company lists).
 */

const MAX_BULK = 200;
const NOT_FOUND = 'Request not found.';

const isObj = (o: unknown): o is Json =>
  !!o && typeof o === 'object' && !Array.isArray(o);

/** The kind's permission for seeing every request of that kind in the company (scope=company). */
function managePermission(kind: FormKind): string {
  if (kind === 'LEAVE') return 'leave.manage';
  if (kind === 'OVERTIME') return 'overtime.manage';
  return 'requests.manage';
}
/** The /team path whose AdminAccessPolicy rule RequestHubController.mayOpen applied to leave/overtime lists. */
const TEAM_PATH: Partial<Record<FormKind, string>> = {
  LEAVE: '/api/team/leave-requests',
  OVERTIME: '/api/team/overtime-requests'
};

/** Kinds whose company-wide list this person may read (HR: all). */
async function companyKinds(p: Principal): Promise<FormKind[]> {
  if (p.roles.has('HR_ADMIN'))
    return ['LEAVE', 'OVERTIME', 'ATTENDANCE_CORRECTION', 'CUSTOM'];
  const out: FormKind[] = [];
  for (const k of [
    'LEAVE',
    'OVERTIME',
    'ATTENDANCE_CORRECTION',
    'CUSTOM'
  ] as FormKind[]) {
    if (!(await has(p, managePermission(k)))) continue;
    const team = TEAM_PATH[k];
    if (team && (await deny(team, p.roles, () => permissionsOf(p)))) continue;
    out.push(k);
  }
  return out;
}

function reachWhere(reach: Reach): Frag {
  return everyone(reach)
    ? sql``
    : sql`and r.user_id = ${anyIds(sql, reach.userIds!)}`;
}

function actorOf(u: {
  id: number;
  fullName: string | null;
  loginId: string;
  profilePhoto: string | null;
}): Actor {
  return {
    id: u.id,
    name: u.fullName && u.fullName.trim() ? u.fullName : u.loginId,
    profilePhoto: u.profilePhoto
  };
}

// ------------------------------------------------------------------ list parameters

const STATUS_WORDS: Record<string, RequestStatus[] | null> = {
  OPEN: OPEN,
  DONE: ['APPROVED', 'REJECTED'],
  ALL: null,
  PENDING: ['PENDING'],
  IN_APPROVAL: ['IN_APPROVAL'],
  APPROVED: ['APPROVED'],
  ACCEPTED: ['APPROVED'],
  REJECTED: ['REJECTED'],
  CANCELLED: ['CANCELLED']
};

export interface ListQuery {
  docId?: string | null;
  formId?: string | null;
  status?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  page?: string | null;
  size?: string | null;
  sortDirection?: string | null;
  dvsnCd?: string | null;
  scope?: string | null;
}

function listParams(q: ListQuery, defaultStatus: string): ListParams {
  const page = q.page == null || q.page === '' ? 0 : Number(q.page);
  const size = q.size == null || q.size === '' ? 20 : Number(q.size);
  if (!Number.isInteger(page) || page < 0)
    throw badRequest('The page is not valid.');
  if (!Number.isInteger(size) || size < 1 || size > 500)
    throw badRequest('The size is not valid.');
  const word = (q.status == null || q.status === '' ? defaultStatus : q.status)
    .trim()
    .toUpperCase();
  if (!(word in STATUS_WORDS))
    throw badRequest(
      'status must be OPEN, DONE, APPROVED, REJECTED, CANCELLED or ALL.'
    );
  const dir =
    (q.sortDirection ?? 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  return { page, size, sortDirection: dir, statuses: STATUS_WORDS[word] };
}

/** docId, dates and department filters shared by every list. */
function filters(q: ListQuery): { doc: DocFilter; where: Frag } {
  const doc = parseDocFilter(q.docId, q.formId);
  let w: Frag = sql``;
  if (doc?.kind) w = sql`${w} and r.form_kind = ${doc.kind}`;
  if (doc?.formsOnly)
    w = sql`${w} and r.form_kind not in ('LEAVE', 'OVERTIME')`;
  if (doc?.formId) w = sql`${w} and r.form_id = ${doc.formId}`;
  const from = q.startDate ? parseDate(q.startDate, 'startDate') : null;
  const to = q.endDate ? parseDate(q.endDate, 'endDate') : null;
  if (from && to && to < from)
    throw badRequest('The end date is before the start date.');
  // a request is in the period when its days overlap it (requests without dates: the day it was sent)
  if (to)
    w = sql`${w} and coalesce(r.start_date, r.submitted_at::date) <= ${to}`;
  if (from)
    w = sql`${w} and coalesce(r.end_date, r.start_date, r.submitted_at::date) >= ${from}`;
  const dv = (q.dvsnCd ?? '').trim();
  if (dv) w = sql`${w} and d.department_code ilike ${'%' + dv + '%'}`;
  return { doc, where: w };
}

// ------------------------------------------------------------------ Request (what I send)

/** POST /v1/requests {docId | formId, values}: validates with the form's kind, saves, tells the first approver. */
export async function submit(p: Principal, body: Json) {
  const meUser = await loadCurrentUser(p);
  const orgId = p.orgId;
  const values: Json = isObj(body.values) ? body.values : {};

  const id = await sql.begin(async (tx) => {
    const form = await resolveForm(orgId, body.docId, body.formId, tx);
    if (!form.active) throw badRequest('This form is no longer used.');
    const kind = kindOf(form.kind);
    const fields = await formFields(form);
    const systemKeys = new Set(
      isBuiltInKind(form.kind)
        ? (await kind.systemFields(orgId, tx)).map((f) => f.key)
        : []
    );
    const extras = fields.filter((f) => !systemKeys.has(f.key));
    const cleanExtras = cleanValues(extras, values);
    const ctx: KindContext = { user: p, employeeId: meUser.id, db: tx };
    const typed = await kind.validate(ctx, values);

    const steps = await approversFor(
      orgId,
      meUser.id,
      form.kind,
      form.workflowType,
      values,
      tx
    );
    const cc = await ccFor(
      orgId,
      meUser.id,
      form.kind,
      values,
      p.roles.has('HR_ADMIN'),
      tx
    );

    const stored: Json = {};
    for (const k of Object.keys(values)) {
      if (
        (systemKeys.has(k) || RESERVED_KEYS.has(k)) &&
        values[k] !== undefined
      )
        stored[k] = values[k];
    }
    Object.assign(stored, cleanExtras);
    showDerived(form.kind, stored, typed);

    const now = nowLocal();
    const [r] = await tx`
      insert into form_request (org_id, form_id, form_name, form_kind, form_color, fields_json, values_json, user_id, status,
        submitted_at, workflow_type, leave_type_id, start_date, end_date, start_shift, end_shift, days, start_time, end_time,
        minutes, overtime_type, file, cc_user_ids, updated_at)
      values (${orgId}, ${form.id}, ${form.name}, ${form.kind}, ${
        form.color
      }, ${JSON.stringify(fields)}, ${JSON.stringify(stored)},
        ${meUser.id}, 'PENDING', ${now}, ${form.workflowType}, ${
          typed.leaveTypeId ?? null
        }, ${typed.startDate ?? null},
        ${typed.endDate ?? null}, ${typed.startShift ?? null}, ${
          typed.endShift ?? null
        }, ${typed.days ?? null},
        ${typed.startTime ?? null}, ${typed.endTime ?? null}, ${
          typed.minutes ?? null
        }, ${typed.overtimeType ?? null},
        ${typed.file ?? null}, ${
          cc.length ? tx.array(cc.map(String)) : null
        }::bigint[], ${now})
      returning id`;
    const requestId = Number(r.id);
    await insertSteps(tx, requestId, steps, now);
    await event(
      tx,
      requestId,
      meUser.id,
      'SUBMITTED',
      null,
      'PENDING',
      null,
      typedOf(typed),
      null
    );
    return requestId;
  });

  await notifyTurn(orgId, id, actorOf(meUser), true);
  return detailFor(await meOf(p), id);
}

/**
 * The approvers of a new (or reopened) request: the org workflow / managers / HR fallback (core
 * resolveApprovers). For leave and overtime the old body's approverLoginId may pick some of them (in
 * hierarchy order), and having nobody is refused, as LeaveService / OverTimeRequestService did. HR forms
 * without approvers go to HR (FormRequestService).
 */
async function approversFor(
  orgId: string,
  employeeId: number,
  kind: FormKind,
  wf: WorkflowType,
  values: Json,
  db: Db
) {
  const resolved = await resolveApprovers(orgId, employeeId, wf, db);
  const leaveOrOt = kind === 'LEAVE' || kind === 'OVERTIME';
  if (!leaveOrOt) return resolved.map((a) => a.approverId);
  const picked = Array.isArray(values.approverLoginId)
    ? values.approverLoginId.map((x) => String(x).trim()).filter(Boolean)
    : typeof values.approverLoginId === 'string' &&
      values.approverLoginId.trim()
    ? values.approverLoginId
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    : [];
  if (picked.length === 0) {
    if (resolved.length === 0)
      throw badRequest('Approver is required, please contact your admin.');
    return resolved.map((a) => a.approverId);
  }
  if (resolved.length === 0) {
    throw badRequest(
      'You have no approver in the system. Please contact your admin to assign a manager.'
    );
  }
  const users = await findUsersByLoginIds(orgId, picked, db);
  if (users.length !== new Set(picked).size)
    throw notFound('Approver not found');
  const ids = await db`select id, login_id from users where id = ${anyIds(
    db,
    resolved.map((a) => a.approverId)
  )}`;
  const loginOf = new Map(ids.map((u) => [Number(u.id), String(u.loginId)]));
  const allowed = new Set(resolved.map((a) => loginOf.get(a.approverId)));
  const invalid = picked.filter((l) => !allowed.has(l));
  if (invalid.length)
    throw forbidden(
      `Approvers are not in your manager hierarchy: [${invalid.join(', ')}]`
    );
  const ordered = resolved
    .filter((a) => picked.includes(loginOf.get(a.approverId) ?? ''))
    .map((a) => a.approverId);
  if (ordered.length === 0) {
    throw forbidden(
      'None of the selected approvers match your manager hierarchy order. Please contact your admin.'
    );
  }
  return ordered;
}

/**
 * People in copy: referrerLoginIds (comma separated, or a list) of my company ("Referrers not found" otherwise).
 * Leave needs one ("Referrer can not be null or blank", LeaveService); overtime without one goes in copy to
 * the company's HR admin (OverTimeRequestService); HR forms need none.
 */
async function ccFor(
  orgId: string,
  me: number,
  kind: FormKind,
  values: Json,
  iAmHr: boolean,
  db: Db
): Promise<number[]> {
  const raw = values.referrerLoginIds;
  const logins = (
    Array.isArray(raw)
      ? raw.map(String)
      : typeof raw === 'string'
      ? raw.split(',')
      : []
  )
    .map((s) => s.trim())
    .filter(Boolean);
  if (logins.length) {
    const users = await findUsersByLoginIds(orgId, logins, db);
    if (users.length !== new Set(logins).size)
      throw notFound('Referrers not found');
    return [...new Set(users.map((u) => u.id))];
  }
  // LeaveService: a leave request always named a referrer
  if (kind === 'LEAVE') throw badRequest('Referrer can not be null or blank');
  if (kind === 'OVERTIME' && !iAmHr) {
    const [hr] = await db`
      select u.id from users u join user_roles ur on ur.user_id = u.id
      where u.organization_id = ${orgId} and ur.role = 'HR_ADMIN' and u.active_status is distinct from 'N'
      order by u.id limit 1`;
    if (!hr) throw notFound('Your company has no HR admin to send this to.');
    return [Number(hr.id)];
  }
  return [];
}

/** Values a kind derived (overtime: overTimeType from the date) go back into values_json, as the UI shows them. */
function showDerived(kind: FormKind, stored: Json, typed: TypedValues) {
  if (
    kind === 'OVERTIME' &&
    typed.overtimeType &&
    (stored.overTimeType == null || stored.overTimeType === '')
  ) {
    stored.overTimeType = typed.overtimeType;
  }
}

async function insertSteps(
  db: Db,
  requestId: number,
  approverIds: number[],
  now: string
) {
  for (let i = 0; i < approverIds.length; i++) {
    await db`
      insert into form_request_step (request_id, level, approver_id, created_at)
      values (${requestId}, ${i + 1}, ${approverIds[i]}, ${now})`;
  }
}

async function event(
  db: Db,
  requestId: number,
  actorId: number | null,
  action:
    | 'SUBMITTED'
    | 'APPROVED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'EDITED'
    | 'REOPENED',
  previousStatus: string | null,
  currentStatus: string | null,
  previousValues: unknown,
  currentValues: unknown,
  reason: string | null
) {
  await db`
    insert into form_request_event (request_id, at, actor_id, action, previous_status, current_status, previous_values,
                                    current_values, reason)
    values (${requestId}, ${nowLocal()}, ${actorId}, ${action}, ${previousStatus}, ${currentStatus},
            ${previousValues == null ? null : JSON.stringify(previousValues)},
            ${
              currentValues == null ? null : JSON.stringify(currentValues)
            }, ${reason})`;
}

/** GET /v1/requests/mine: my requests, paged, with counts per status. */
export async function mine(p: Principal, q: ListQuery) {
  const me = await meOf(p);
  const lp = listParams(q, 'ALL');
  const { where } = filters(q);
  return pageOf(
    me,
    sql`r.org_id = ${me.orgId} and r.user_id = ${me.userId} ${where}`,
    lp,
    false
  );
}

/** May `me` read this request? sender, an approver (or their delegate), a cc, HR, or company scope for its kind. */
async function maySee(
  me: Me,
  r: ReqRecord,
  steps: { approverId: number }[]
): Promise<boolean> {
  if (r.userId === me.userId || me.isHr) return true;
  if (
    steps.some((s) =>
      (me.acts.get(r.workflowType) ?? new Set([me.userId])).has(s.approverId)
    )
  )
    return true;
  if ((r.ccUserIds ?? []).map(Number).includes(me.userId)) return true;
  if (!(await companyKinds(me.p)).includes(r.formKind)) return false;
  const reach = await myReach(me.p);
  return everyone(reach) || reach.userIds!.has(r.userId);
}

/** The detail view (no permission check). */
async function detailFor(me: Me, id: number) {
  const r = await loadRecord(me.orgId, id);
  if (!r) throw notFound(NOT_FOUND);
  const steps = (await loadSteps([id])).get(id) ?? [];
  return detailView(me, r, steps);
}

async function detailView(me: Me, r: ReqRecord, steps: StepRecord[]) {
  const base = itemView(me, r, steps);
  const [events, cc] = await Promise.all([
    sql`
      select e.id, e.at, e.action, e.previous_status, e.current_status, e.previous_values, e.current_values, e.reason,
             e.actor_id, coalesce(nullif(a.full_name, ''), a.login_id) as actor_name
      from form_request_event e left join users a on a.id = e.actor_id
      where e.request_id = ${r.id} order by e.at, e.id`,
    r.ccUserIds?.length
      ? sql`
          select id, login_id, coalesce(nullif(full_name, ''), login_id) as full_name, position, profile_photo
          from users where id = ${anyIds(
            sql,
            r.ccUserIds.map(Number)
          )} and organization_id = ${me.orgId} order by id`
      : Promise.resolve([])
  ]);
  const parse = (s: unknown) => {
    if (s == null) return null;
    try {
      return JSON.parse(String(s));
    } catch {
      return null;
    }
  };
  return {
    ...base,
    cc: (
      cc as unknown as {
        id: number;
        loginId: string;
        fullName: string;
        position: string | null;
        profilePhoto: string | null;
      }[]
    ).map((u) => ({
      id: u.id,
      loginId: u.loginId,
      fullName: u.fullName,
      position: u.position,
      profilePhoto: u.profilePhoto
    })),
    events: events.map((e) => ({
      id: Number(e.id),
      at: e.at,
      action: e.action,
      actor:
        e.actorId == null
          ? null
          : { id: Number(e.actorId), fullName: e.actorName ?? null },
      previousStatus: e.previousStatus,
      currentStatus: e.currentStatus,
      previousValues: parse(e.previousValues),
      currentValues: parse(e.currentValues),
      reason: e.reason
    })),
    canEdit: me.isHr && r.status !== 'CANCELLED',
    canReopen: me.isHr && (r.status === 'APPROVED' || r.status === 'REJECTED'),
    legacySource: r.legacySource,
    legacyId: r.legacyId
  };
}

/** GET /v1/requests/{id} (and GET /v1/approvals/{id}): 404 "Request not found." for anyone else. */
export async function detail(p: Principal, id: number) {
  const me = await meOf(p);
  const r = await loadRecord(me.orgId, id);
  if (!r) throw notFound(NOT_FOUND);
  const steps = (await loadSteps([id])).get(id) ?? [];
  if (!(await maySee(me, r, steps))) throw notFound(NOT_FOUND);
  return detailView(me, r, steps);
}

/** POST /v1/requests/{id}/cancel: the sender withdraws it before the final approval. */
export async function cancel(p: Principal, id: number) {
  const me = await meOf(p);
  const meUser = await loadCurrentUser(p);
  await sql.begin(async (tx) => {
    const r = await loadRecord(me.orgId, id, tx, true);
    if (!r) throw notFound(NOT_FOUND);
    if (r.userId !== me.userId)
      throw forbidden('Only the person who sent it can cancel it.');
    if (r.status === 'CANCELLED')
      throw conflict('This request is already cancelled.');
    if (!isOpen(r.status))
      throw conflict('This request is already decided. Ask HR to change it.');
    const now = nowLocal();
    await tx`update form_request set status = 'CANCELLED', decided_at = ${now}, updated_at = ${now} where id = ${id}`;
    await event(
      tx,
      id,
      me.userId,
      'CANCELLED',
      r.status,
      'CANCELLED',
      null,
      null,
      'Cancelled by the employee'
    );
    const k = kindOf(r.formKind);
    if (k.onWithdrawn)
      await k.onWithdrawn(
        { user: p, employeeId: r.userId, db: tx },
        { ...toRow(r), status: 'CANCELLED', decidedAt: now }
      );
  });
  await notifyCancelled(me.orgId, id, actorOf(meUser));
  return detailFor(me, id);
}

/** GET /v1/requests/calendar ?from&to&scope=team|company&includePending: leave for calendars. */
export async function calendar(
  p: Principal,
  q: {
    from?: string | null;
    to?: string | null;
    scope?: string | null;
    includePending?: string | null;
  }
) {
  const me = await meOf(p);
  const meUser = await loadCurrentUser(p);
  const today = todayLocal();
  const from = q.from
    ? parseDate(q.from, 'from')
    : today.substring(0, 8) + '01';
  let to: string;
  if (q.to) to = parseDate(q.to, 'to');
  else {
    const d = new Date(from + 'T00:00:00Z');
    to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10);
  }
  if (to < from) throw badRequest('The end date is before the start date.');
  if (daysBetween(from, to) > 366)
    throw badRequest('The period may be at most one year.');
  const scope = (q.scope ?? 'team').toLowerCase();
  if (scope !== 'team' && scope !== 'company')
    throw badRequest('scope must be team or company.');
  const statuses: RequestStatus[] =
    q.includePending === 'false'
      ? ['APPROVED']
      : ['APPROVED', 'PENDING', 'IN_APPROVAL'];
  const reach = await myReach(p);
  let who: Frag;
  if (scope === 'company') {
    if (!me.isHr && !(await has(p, 'leave.manage')))
      throw forbidden('You do not have permission to do this.');
    who = reachWhere(reach);
  } else {
    const ids = new Set<number>([
      me.userId,
      ...(everyone(reach) ? [] : reach.userIds!)
    ]);
    who =
      meUser.departmentId != null
        ? sql`and (u.department_id = ${
            meUser.departmentId
          } or r.user_id = ${anyIds(sql, ids)})`
        : sql`and r.user_id = ${anyIds(sql, ids)}`;
  }
  const rows = await sql`
    select ${REQ_COLS(sql)},
           u.login_id as emp_login_id, coalesce(nullif(u.full_name, ''), u.login_id) as emp_full_name,
           u.position as emp_position, u.profile_photo as emp_photo, d.name as emp_department, lt.name as leave_type_name
    from form_request r
    join users u on u.id = r.user_id
    left join department d on d.id = u.department_id
    left join leave_type lt on lt.id = r.leave_type_id
    where r.org_id = ${
      me.orgId
    } and r.form_kind = 'LEAVE' and r.status = any(${sql.array(
      statuses
    )}::text[])
      and r.start_date <= ${to} and r.end_date >= ${from} and u.active_status is distinct from 'N' ${who}
    order by r.start_date, r.id`;
  return (rows as unknown as ReqRecord[]).map((r) => {
    let summary = r.formName;
    try {
      summary = kindOf(r.formKind).summary(toRow(r));
    } catch {
      /* keep the form name */
    }
    return {
      id: r.id,
      status: r.status,
      employee: {
        id: r.userId,
        loginId: r.empLoginId ?? null,
        fullName: r.empFullName ?? null,
        position: r.empPosition ?? null,
        department: r.empDepartment ?? null,
        profilePhoto: r.empPhoto ?? null
      },
      leaveTypeId: r.leaveTypeId ?? null,
      leaveTypeName: r.leaveTypeName ?? null,
      startDate: r.startDate ?? null,
      endDate: r.endDate ?? null,
      startShift: r.startShift ?? null,
      endShift: r.endShift ?? null,
      days: r.days ?? null,
      formColor: r.formColor,
      summary
    };
  });
}

// ------------------------------------------------------------------ Approve (what I decide)

/**
 * GET /v1/approvals. scope=mine (default): requests where I am an approver (or decide for one by delegation),
 * shown once it is my level's turn or later (LeaveRules.leaveVisibleToManager), plus for HR admins the open
 * requests only HR can move on. scope=company: every request of the company (HR), or of the kinds my role
 * manages (leave.manage / overtime.manage with the /team rule, requests.manage) within my part of the
 * organization. Own requests are left out of the company list.
 */
export async function approvals(p: Principal, q: ListQuery) {
  const me = await meOf(p);
  const lp = listParams(q, 'OPEN');
  const { doc, where } = filters(q);
  const scope = (q.scope ?? 'mine').toLowerCase();
  if (scope === 'company') {
    let w: Frag = sql`r.org_id = ${me.orgId} and r.user_id <> ${me.userId} ${where}`;
    if (!me.isHr) {
      const kinds = await companyKinds(p);
      if (kinds.length === 0 || (doc?.kind && !kinds.includes(doc.kind)))
        throw forbidden('You do not have permission to do this.');
      w = sql`${w} and r.form_kind = any(${sql.array(
        kinds
      )}::text[]) ${reachWhere(await myReach(p))}`;
    }
    return pageOf(me, w, lp, true);
  }
  if (scope !== 'mine') throw badRequest('scope must be mine or company.');
  const visible = sql`exists (
      select 1 from form_request_step s
      where s.request_id = r.id and ${stepIsMine(me)} and (
        r.status not in ('PENDING', 'IN_APPROVAL') or s.decision is not null
        or s.level <= coalesce((select min(s2.level) from form_request_step s2 where s2.request_id = r.id and s2.decision is null), s.level)))`;
  const w = me.isHr
    ? sql`r.org_id = ${me.orgId} and (${visible} or (r.user_id <> ${
        me.userId
      } and ${waitsForHr()})) ${where}`
    : sql`r.org_id = ${me.orgId} and ${visible} ${where}`;
  return pageOf(me, w, lp, true);
}

/** GET /v1/approvals/counts: open requests waiting for my decision (FormRequestService.waitingForMe), per kind. */
export async function counts(p: Principal) {
  const me = await meOf(p);
  const myTurn = sql`exists (
      select 1 from form_request_step s
      where s.request_id = r.id and s.decision is null and ${stepIsMine(me)}
        and s.level = (select min(s2.level) from form_request_step s2 where s2.request_id = r.id and s2.decision is null)
        and (r.user_id <> ${me.userId} or s.approver_id = ${me.userId}))`;
  const rows = await sql`
    select r.form_kind, count(*)::int as n from form_request r
    where r.org_id = ${me.orgId} and r.status in ('PENDING', 'IN_APPROVAL')
      and (${myTurn} ${
        me.isHr
          ? sql`or (r.user_id <> ${me.userId} and ${waitsForHr()})`
          : sql``
      })
    group by r.form_kind`;
  const byKind: Record<FormKind, number> = {
    LEAVE: 0,
    OVERTIME: 0,
    ATTENDANCE_CORRECTION: 0,
    CUSTOM: 0
  };
  let open = 0;
  for (const r of rows) {
    const k = r.formKind as FormKind;
    byKind[k] = (byKind[k] ?? 0) + Number(r.n);
    open += Number(r.n);
  }
  return { open, byKind };
}

function decisionOf(raw: unknown): 'APPROVED' | 'REJECTED' {
  const s = raw == null ? '' : String(raw).trim().toUpperCase();
  if (s === 'APPROVED' || s === 'ACCEPTED') return 'APPROVED';
  if (s === 'REJECTED') return 'REJECTED';
  throw badRequest('Decide APPROVED or REJECTED.');
}

function noteOf(comment: unknown): string | null {
  const s = comment == null ? '' : String(comment).trim();
  if (s.length > 1000)
    throw badRequest('The comment may be at most 1000 characters.');
  return s === '' ? null : s;
}

interface Decided {
  id: number;
  status: RequestStatus;
  final: boolean;
}

/** FormRequestService.decideOne, inside the caller's transaction. */
async function decideIn(
  tx: Db,
  me: Me,
  id: number,
  decision: 'APPROVED' | 'REJECTED',
  note: string | null
): Promise<Decided> {
  const r = await loadRecord(me.orgId, id, tx, true);
  if (!r) throw notFound(NOT_FOUND);
  if (r.status === 'CANCELLED')
    throw conflict('The employee cancelled this request.');
  if (!isOpen(r.status))
    throw conflict('This request has already been decided.');
  const steps = (await loadSteps([id], tx, true)).get(id) ?? [];
  const cur = currentStep(steps);
  const today = todayLocal();
  const myTurn =
    !!cur &&
    (await canActFor(
      me.orgId,
      me.userId,
      cur.approverId,
      r.workflowType,
      today,
      tx
    ));
  if (r.userId === me.userId && !(myTurn && cur!.approverId === me.userId)) {
    throw forbidden('You cannot decide on your own request.');
  }
  if (!myTurn && !me.isHr)
    throw forbidden('It is not your turn to decide on this request.');
  const now = nowLocal();
  if (myTurn) {
    await tx`
      update form_request_step set decision = ${decision}, comment = ${note}, decided_at = ${now},
        acted_by_id = ${me.userId !== cur!.approverId ? me.userId : null}
      where id = ${cur!.id}`;
  }
  const remaining = steps.filter(
    (s) => s.decision == null && (!myTurn || s.id !== cur!.id)
  );
  let status: RequestStatus;
  if (decision === 'REJECTED') status = 'REJECTED';
  else if (!myTurn)
    status = 'APPROVED'; // HR decides for everyone still to come
  else if (remaining.length > 0) status = 'IN_APPROVAL';
  else if (needsHrFinal(r) && !me.isHr)
    status = 'IN_APPROVAL'; // sick/special/maternity leave: HR verifies last
  else status = 'APPROVED';
  const final = status === 'APPROVED' || status === 'REJECTED';
  if (final) {
    await tx`
      update form_request set status = ${status}, decided_at = ${now}, decided_by_id = ${me.userId}, decision_note = ${note},
        updated_at = ${now}
      where id = ${id}`;
  } else {
    await tx`update form_request set status = ${status}, updated_at = ${now} where id = ${id}`;
  }
  await event(tx, id, me.userId, decision, r.status, status, null, null, note);
  const k = kindOf(r.formKind);
  const ctx: KindContext = { user: me.p, employeeId: r.userId, db: tx };
  const row = { ...toRow(r), status, decidedAt: final ? now : null };
  if (status === 'APPROVED' && k.onApproved) await k.onApproved(ctx, row);
  if (status === 'REJECTED' && k.onWithdrawn) await k.onWithdrawn(ctx, row);
  return { id, status, final };
}

async function afterDecisions(me: Me, done: Decided[]) {
  const actor = actorOf(await loadCurrentUser(me.p));
  await notifyDecided(
    me.orgId,
    done.filter((d) => d.final).map((d) => d.id),
    actor
  );
  for (const d of done.filter((x) => !x.final)) {
    const r = await loadRecord(me.orgId, d.id);
    if (r)
      await notifyTurn(me.orgId, d.id, {
        id: r.userId,
        name: r.empFullName ?? '',
        profilePhoto: r.empPhoto ?? null
      });
  }
}

/** POST /v1/approvals/{id}/decide {decision, comment}. */
export async function decide(p: Principal, id: number, body: Json) {
  const me = await meOf(p);
  const decision = decisionOf(body.decision);
  const note = noteOf(body.comment);
  const d = await sql.begin((tx) => decideIn(tx, me, id, decision, note));
  await afterDecisions(me, [d as Decided]);
  return detailFor(me, id);
}

/** POST /v1/approvals/decide {ids, decision, comment}: each request on its own; {ok: [ids], failed: [{id, message}]}. */
export async function decideMany(p: Principal, body: Json) {
  const me = await meOf(p);
  const decision = decisionOf(body.decision);
  const note = noteOf(body.comment);
  const ids = Array.isArray(body.ids)
    ? [
        ...new Set(
          body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        )
      ].slice(0, MAX_BULK)
    : [];
  if (ids.length === 0) throw badRequest('Choose at least one request.');
  const ok: number[] = [];
  const failed: { id: number; message: string; error: string }[] = [];
  const done: Decided[] = [];
  for (const id of ids) {
    try {
      done.push(
        (await sql.begin((tx) =>
          decideIn(tx, me, id, decision, note)
        )) as Decided
      );
      ok.push(id);
    } catch (e) {
      const message =
        e instanceof ApiError ? e.message : 'Something went wrong.';
      if (!(e instanceof ApiError))
        console.error('[requests] decide failed', id, e);
      failed.push({ id, message, error: message });
    }
  }
  await afterDecisions(me, done);
  return { ok, okCount: ok.length, failed };
}

/**
 * PUT /v1/approvals/{id} (HR admins) {values, reason}: changes a request (values merged over the old ones),
 * re-checked by its kind as if it were new (excluding itself); an approved one has its effect undone and
 * applied again. EDITED event with the typed values before and after.
 */
export async function hrEdit(p: Principal, id: number, body: Json) {
  const me = await meOf(p);
  if (!me.isHr) throw forbidden("You don't have permission.");
  const reason =
    body.reason == null ? null : String(body.reason).trim() || null;
  if (reason && reason.length > 500)
    throw badRequest('The reason may be at most 500 characters.');
  const changes: Json = isObj(body.values) ? body.values : {};
  await sql.begin(async (tx) => {
    const r = await loadRecord(me.orgId, id, tx, true);
    if (!r) throw notFound(NOT_FOUND);
    if (r.status === 'CANCELLED')
      throw conflict('The employee cancelled this request.');
    const before = toRow(r);
    const values: Json = { ...before.values, ...changes };
    const k = kindOf(r.formKind);
    const fields = parseFields(r.fieldsJson);
    const systemKeys = new Set(
      isBuiltInKind(r.formKind)
        ? (await k.systemFields(me.orgId, tx)).map((f) => f.key)
        : []
    );
    const extras: StoredField[] = fields.filter(
      (f) => !systemKeys.has(f.key) && !f.system && !f.fixed
    );
    const cleanExtras = cleanValues(extras, values);
    const ctx: KindContext = { user: p, employeeId: r.userId, db: tx };
    const typed = await k.validate(ctx, values, id);
    const stored: Json = {};
    for (const key of Object.keys(values))
      if (!extras.some((f) => f.key === key)) stored[key] = values[key];
    Object.assign(stored, cleanExtras);
    showDerived(r.formKind, stored, typed);
    if (r.status === 'APPROVED' && k.onWithdrawn)
      await k.onWithdrawn(ctx, before);
    const now = nowLocal();
    await updateTyped(tx, id, typed, JSON.stringify(stored), now);
    if (r.status === 'APPROVED' && k.onApproved) {
      await k.onApproved(ctx, { ...before, ...typedOf(typed), values: stored });
    }
    await event(
      tx,
      id,
      me.userId,
      'EDITED',
      r.status,
      r.status,
      typedOf(r),
      typedOf(typed),
      reason
    );
  });
  return detailFor(me, id);
}

async function updateTyped(
  tx: Db,
  id: number,
  t: TypedValues,
  valuesJson: string,
  now: string
) {
  await tx`
    update form_request set values_json = ${valuesJson}, leave_type_id = ${
      t.leaveTypeId ?? null
    },
      start_date = ${t.startDate ?? null}, end_date = ${
        t.endDate ?? null
      }, start_shift = ${t.startShift ?? null},
      end_shift = ${t.endShift ?? null}, days = ${
        t.days ?? null
      }, start_time = ${t.startTime ?? null},
      end_time = ${t.endTime ?? null}, minutes = ${
        t.minutes ?? null
      }, overtime_type = ${t.overtimeType ?? null},
      file = ${t.file ?? null}, updated_at = ${now}
    where id = ${id}`;
}

/**
 * POST /v1/approvals/{id}/reopen (HR admins) {reason?}: an approved or rejected request goes back to PENDING
 * with fresh approvers (re-checked by its kind; an approved one has its effect undone). REOPENED event.
 */
export async function reopen(p: Principal, id: number, body: Json) {
  const me = await meOf(p);
  if (!me.isHr) throw forbidden("You don't have permission.");
  const reason =
    body?.reason == null ? null : String(body.reason).trim() || null;
  if (reason && reason.length > 500)
    throw badRequest('The reason may be at most 500 characters.');
  await sql.begin(async (tx) => {
    const r = await loadRecord(me.orgId, id, tx, true);
    if (!r) throw notFound(NOT_FOUND);
    if (r.status === 'CANCELLED')
      throw conflict('The employee cancelled this request.');
    if (isOpen(r.status)) throw conflict('This request is still open.');
    const before = toRow(r);
    const k = kindOf(r.formKind);
    const ctx: KindContext = { user: p, employeeId: r.userId, db: tx };
    if (r.status === 'APPROVED' && k.onWithdrawn)
      await k.onWithdrawn(ctx, before);
    const typed = await k.validate(ctx, before.values, id);
    const now = nowLocal();
    await updateTyped(tx, id, typed, r.valuesJson, now);
    const approvers = await approversFor(
      me.orgId,
      r.userId,
      r.formKind,
      r.workflowType,
      before.values,
      tx
    );
    await tx`delete from form_request_step where request_id = ${id}`;
    await insertSteps(tx, id, approvers, now);
    await tx`
      update form_request set status = 'PENDING', decided_at = null, decided_by_id = null, decision_note = null,
        applied_note = null, updated_at = ${now}
      where id = ${id}`;
    await event(
      tx,
      id,
      me.userId,
      'REOPENED',
      r.status,
      'PENDING',
      typedOf(r),
      typedOf(typed),
      reason
    );
  });
  const r = await loadRecord(me.orgId, id);
  if (r)
    await notifyTurn(me.orgId, id, {
      id: r.userId,
      name: r.empFullName ?? '',
      profilePhoto: r.empPhoto ?? null
    });
  return detailFor(me, id);
}

/**
 * DELETE /v1/approvals/{id} (HR admins): LeaveService.deleteLeaveAsHr / OverTimeRequestService.deleteOvertimeAsHr
 * for every kind. The request goes with its steps and events (cascade); an approved one has its effect undone
 * first; a leave attachment is removed from storage after the commit. Returns the Java message to answer with.
 */
export async function hrDelete(p: Principal, id: number): Promise<string> {
  const me = await meOf(p);
  const r0 = await loadRecord(me.orgId, id);
  const kindWord =
    r0?.formKind === 'LEAVE'
      ? 'leave'
      : r0?.formKind === 'OVERTIME'
      ? 'overtime'
      : null;
  if (!me.isHr)
    throw forbidden(
      kindWord
        ? `Only HR admins can delete ${kindWord} requests.`
        : 'Only HR admins can delete requests.'
    );
  if (!r0) throw notFound(NOT_FOUND);
  let file: string | null = null;
  await sql.begin(async (tx) => {
    const r = await loadRecord(me.orgId, id, tx, true);
    if (!r) throw notFound(NOT_FOUND);
    const k = kindOf(r.formKind);
    if (r.status === 'APPROVED' && k.onWithdrawn) {
      await k.onWithdrawn({ user: p, employeeId: r.userId, db: tx }, toRow(r));
    }
    file = r.formKind === 'LEAVE' ? r.file ?? null : null;
    await tx`delete from form_request where id = ${id} and org_id = ${me.orgId}`;
  });
  const f = file as string | null;
  if (f && f.trim())
    await runSafely(`remove file of request ${id}`, () => deleteFile(f));
  return kindWord === 'leave'
    ? 'Leave request deleted.'
    : kindWord === 'overtime'
    ? 'Overtime request deleted.'
    : 'Request deleted.';
}
