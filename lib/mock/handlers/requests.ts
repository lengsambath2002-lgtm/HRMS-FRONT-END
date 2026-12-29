/**
 * Demo answers for the one Request / Approve API (docs/REQUESTS_DESIGN.md, "Engine response shapes"):
 * /v1/docs, /v1/requests/**, /v1/approvals/**. Leave and overtime requests live in their own demo tables
 * (balances read those) and HR-form requests in forms.ts; this file shows all of them as one list with one
 * id space (see requestIds.ts) and sends every action to the helper of the request's kind.
 */
import { fail, ok, route, Reply } from '../core';
import { nowIso, save, table } from '../db';
import { departmentById, me, Person, personById } from '../people';
import { LeaveRow } from '../leave-data';
import { Ot, overtimes } from '../overtime-data';
import { LEAVE_BASE, OT_BASE } from '../requestIds';
import {
  cancelLeave,
  canSee,
  decideLeave,
  deleteLeave,
  editLeave,
  isTop,
  leaves,
  reopenLeave,
  reviewable,
  submitLeave,
  typeName
} from './leave';
import {
  cancelOvertime,
  decideOvertime,
  deleteOvertime,
  editOvertime,
  reopenOvertime,
  reviewableOt,
  submitOvertime
} from './overtime';
import {
  decideOne,
  fieldsOf,
  Form,
  formView,
  forms,
  isHr,
  notifyTurn,
  Req,
  requests as formRequests,
  submitForm,
  turn
} from './forms';

type Status = 'PENDING' | 'IN_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
type Kind = Form['kind'];
type Ref =
  | { kind: 'LEAVE'; row: LeaveRow }
  | { kind: 'OVERTIME'; row: Ot }
  | { kind: 'FORM'; row: Req };

const OLD: Record<string, Status> = {
  REQUEST: 'PENDING',
  PENDING: 'IN_APPROVAL',
  ACCEPTED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED'
};
const OPEN = new Set<Status>(['PENDING', 'IN_APPROVAL']);

/** Extra history (edits, reopen, cancel) the demo tables do not keep themselves. */
type Ev = {
  at: string;
  action: 'CANCELLED' | 'EDITED' | 'REOPENED';
  actorId: number;
  previousStatus: Status | null;
  currentStatus: Status | null;
  previousValues: Record<string, any> | null;
  currentValues: Record<string, any> | null;
  reason: string | null;
};
const extraEvents = () =>
  table<Record<string, Ev[]>>('request_events', () => ({}));
function addEvent(id: number, e: Ev) {
  const all = extraEvents();
  (all[id] = all[id] ?? []).push(e);
  save('request_events');
}

// ---------------------------------------------------------------- finding a request

const builtIn = (kind: Kind) => forms().find((f) => f.kind === kind);

function find(id: number): Ref | null {
  if (id > OT_BASE) {
    const row = overtimes().find((o) => o.id === id - OT_BASE);
    return row ? { kind: 'OVERTIME', row } : null;
  }
  if (id > LEAVE_BASE) {
    const row = leaves().find((r) => r.id === id - LEAVE_BASE);
    return row ? { kind: 'LEAVE', row } : null;
  }
  const row = formRequests().find((r) => r.id === id);
  return row ? { kind: 'FORM', row } : null;
}

const allRefs = (): Ref[] => [
  ...leaves().map((row) => ({ kind: 'LEAVE' as const, row })),
  ...overtimes().map((row) => ({ kind: 'OVERTIME' as const, row })),
  ...formRequests().map((row) => ({ kind: 'FORM' as const, row }))
];

const idOf = (r: Ref) =>
  r.kind === 'LEAVE'
    ? LEAVE_BASE + r.row.id
    : r.kind === 'OVERTIME'
    ? OT_BASE + r.row.id
    : r.row.id;
const ownerOf = (r: Ref) => r.row.userId;
const statusOf = (r: Ref): Status =>
  r.kind === 'FORM' ? r.row.status : OLD[r.row.status] ?? 'PENDING';

// ---------------------------------------------------------------- the engine's shapes

const person = (p?: Person | null) =>
  p
    ? {
        id: p.id,
        loginId: p.loginId,
        fullName: p.fullName,
        position: p.position,
        department: departmentById(p.departmentId)?.name ?? null,
        profilePhoto: p.profilePhoto
      }
    : null;
const mini = (id?: number | null) => {
  const p = personById(id ?? -1);
  return p ? { id: p.id, fullName: p.fullName } : null;
};

type StepOut = {
  level: number;
  approver: {
    id: number;
    fullName: string | null;
    loginId: string | null;
    profilePhoto: string | null;
  };
  decision: 'APPROVED' | 'REJECTED' | null;
  comment: string | null;
  decidedAt: string | null;
  actedBy: { id: number; fullName: string | null } | null;
};
const stepOut = (
  level: number,
  approverId: number,
  decision: StepOut['decision'],
  decidedAt: string | null,
  comment: string | null = null
): StepOut => {
  const a = personById(approverId);
  return {
    level,
    approver: {
      id: approverId,
      fullName: a?.fullName ?? null,
      loginId: a?.loginId ?? null,
      profilePhoto: a?.profilePhoto ?? null
    },
    decision,
    comment,
    decidedAt,
    actedBy: decision ? mini(approverId) : null
  };
};

const at = (d: string | null | undefined) =>
  d ? (d.length <= 10 ? `${d}T10:00:00` : d) : null;
const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);
const minutes = (a: string, b: string) => {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return Math.max(0, m(b) - m(a));
};

function steps(r: Ref): StepOut[] {
  if (r.kind === 'LEAVE') {
    const row = r.row;
    return row.approverIds.map((a, i) => {
      const login = personById(a)?.loginId;
      const yes = row.managerApproved.find((m) => m.loginId === login);
      const no = row.managerRejected.find((m) => m.loginId === login);
      return stepOut(
        i + 1,
        a,
        yes ? 'APPROVED' : no ? 'REJECTED' : null,
        at(yes?.dateTime ?? no?.dateTime)
      );
    });
  }
  if (r.kind === 'OVERTIME') {
    const row = r.row;
    return row.approverIds.map((a, i) => {
      const yes = row.approved.find((x) => x.userId === a);
      const no = row.rejected.find((x) => x.userId === a);
      return stepOut(
        i + 1,
        a,
        yes ? 'APPROVED' : no ? 'REJECTED' : null,
        at(yes?.date ?? no?.date)
      );
    });
  }
  return r.row.steps.map((s) =>
    stepOut(s.level, s.approverId, s.decision, s.decidedAt, s.comment)
  );
}

/** Whether this person may decide now (their turn, or HR / the top of the company on another's request). */
function canDecide(r: Ref, viewer: Person, st: StepOut[]): boolean {
  if (!OPEN.has(statusOf(r)) || ownerOf(r) === viewer.id) return false;
  const next = st.find((s) => !s.decision);
  if (next && next.approver.id === viewer.id) return true;
  if (r.kind === 'FORM') return isHr(viewer);
  if (r.kind === 'LEAVE')
    return (
      isTop(viewer) ||
      (r.row.approverIds.includes(viewer.id) &&
        !st.some((s) => s.approver.id === viewer.id && s.decision))
    );
  return viewer.baseRole === 'HR_ADMIN' || viewer.baseRole === 'CEO';
}

function item(r: Ref, viewer: Person) {
  const owner = personById(ownerOf(r));
  const status = statusOf(r);
  const st = steps(r);
  const next = st.find((s) => !s.decision) ?? null;
  const mineStep = st.find((s) => s.approver.id === viewer.id);
  const decide = canDecide(r, viewer, st);
  const base = {
    id: idOf(r),
    status,
    employee: person(owner),
    steps: st,
    currentLevel: OPEN.has(status) ? next?.level ?? null : null,
    waitingForHr: OPEN.has(status) && !next,
    myStep: mineStep ? { level: mineStep.level, canDecide: decide } : null,
    mine: ownerOf(r) === viewer.id,
    canDecide: decide,
    canCancel: OPEN.has(status) && ownerOf(r) === viewer.id
  };
  const none = {
    leaveTypeId: null,
    leaveTypeName: null,
    startDate: null,
    endDate: null,
    startShift: null,
    endShift: null,
    days: null,
    startTime: null,
    endTime: null,
    minutes: null,
    overtimeType: null,
    file: null
  };
  if (r.kind === 'LEAVE') {
    const row = r.row;
    const f = builtIn('LEAVE');
    const startShift = row.startShift === 'EVENING' ? 1 : 0;
    const endShift = row.endShift === 'MORNING' ? 0 : 1;
    const decided = status === 'APPROVED' || status === 'REJECTED';
    return {
      ...none,
      ...base,
      docId: 'leave',
      formId: f?.id ?? null,
      kind: 'LEAVE' as Kind,
      formName: f?.name ?? 'Leave',
      formColor: f?.color ?? '#2563EB',
      workflowType: 'LEAVE',
      submittedAt: row.createdAt,
      decidedAt: decided ? row.updatedAt : null,
      decidedBy: decided
        ? [...st].reverse().find((s) => s.decision)?.approver.fullName ?? null
        : null,
      decisionNote: null,
      appliedNote: null,
      summary: `${typeName(row.leaveTypeId)} · ${row.startDate}${
        row.endDate !== row.startDate ? ` – ${row.endDate}` : ''
      } (${row.workDayFraction} day${row.workDayFraction === 1 ? '' : 's'})`,
      leaveTypeId: row.leaveTypeId,
      leaveTypeName: typeName(row.leaveTypeId),
      startDate: row.startDate,
      endDate: row.endDate,
      startShift,
      endShift,
      days: row.workDayFraction,
      file: row.file,
      values: {
        leaveTypeId: row.leaveTypeId,
        startDate: row.startDate,
        startShift: String(startShift),
        endDate: row.endDate,
        endShift: String(endShift),
        reason: row.reason,
        ...(row.file ? { file: row.file } : {})
      },
      fields: f ? fieldsOf(f) : []
    };
  }
  if (r.kind === 'OVERTIME') {
    const row = r.row;
    const f = builtIn('OVERTIME');
    const decided = status === 'APPROVED' || status === 'REJECTED';
    const from = hhmm(row.startTime)!;
    const to = hhmm(row.endTime)!;
    const mins = minutes(from, to);
    return {
      ...none,
      ...base,
      docId: 'overtime',
      formId: f?.id ?? null,
      kind: 'OVERTIME' as Kind,
      formName: f?.name ?? 'Overtime',
      formColor: f?.color ?? '#7C3AED',
      workflowType: 'OVERTIME',
      submittedAt: row.createdDate,
      decidedAt: decided ? row.lastUpdatedDate : null,
      decidedBy: decided
        ? [...st].reverse().find((s) => s.decision)?.approver.fullName ?? null
        : null,
      decisionNote: null,
      appliedNote: null,
      summary: `${row.overtimeDate} ${from}–${to} (${Math.floor(mins / 60)}h${
        mins % 60 ? ` ${mins % 60}m` : ''
      })`,
      startDate: row.overtimeDate,
      endDate: row.overtimeDate,
      startTime: from,
      endTime: to,
      minutes: mins,
      overtimeType: row.overTimeType,
      values: {
        overtimeDate: row.overtimeDate,
        startTime: from,
        endTime: to,
        overTimeType: row.overTimeType,
        reason: row.reason
      },
      fields: f ? fieldsOf(f) : []
    };
  }
  const row = r.row;
  const first = row.fields.find(
    (f) => row.values[f.key] != null && row.values[f.key] !== ''
  );
  const firstVal = first ? row.values[first.key] : null;
  return {
    ...none,
    ...base,
    docId: `form:${row.formId ?? 0}`,
    formId: row.formId,
    kind: row.formKind,
    formName: row.formName,
    formColor: row.formColor,
    workflowType:
      row.formKind === 'ATTENDANCE_CORRECTION' ? 'ATTENDANCE' : 'HR_REQUEST',
    submittedAt: row.submittedAt,
    decidedAt: row.decidedAt,
    decidedBy: personById(row.decidedById)?.fullName ?? null,
    decisionNote: row.decisionNote,
    appliedNote: row.appliedNote,
    summary:
      firstVal == null
        ? null
        : typeof firstVal === 'object'
        ? [firstVal.from, firstVal.to].filter(Boolean).join(' – ')
        : String(firstVal),
    startDate:
      row.formKind === 'ATTENDANCE_CORRECTION' ? row.values.date ?? null : null,
    endDate:
      row.formKind === 'ATTENDANCE_CORRECTION' ? row.values.date ?? null : null,
    values: row.values,
    fields: row.fields
  };
}

function detail(r: Ref, viewer: Person) {
  const it = item(r, viewer);
  const ownerId = ownerOf(r);
  const ccId = r.kind === 'FORM' ? null : r.row.referrerId;
  const events: any[] = [
    {
      at: it.submittedAt,
      action: 'SUBMITTED',
      actor: mini(ownerId),
      previousStatus: null,
      currentStatus: 'PENDING',
      previousValues: null,
      currentValues: it.values,
      reason: null
    },
    ...it.steps
      .filter((s) => s.decision)
      .map((s) => ({
        at: s.decidedAt ?? it.submittedAt,
        action: s.decision,
        actor: s.actedBy,
        previousStatus: null,
        currentStatus: null,
        previousValues: null,
        currentValues: null,
        reason: s.comment
      })),
    ...(extraEvents()[it.id] ?? []).map((e) => ({
      ...e,
      actor: mini(e.actorId)
    }))
  ]
    .sort((a, b) => String(a.at).localeCompare(String(b.at)))
    .map((e, i) => {
      const { actorId: _drop, ...rest } = e as any;
      void _drop;
      return { id: i + 1, ...rest };
    });
  return {
    ...it,
    cc: ccId && ccId !== ownerId ? [person(personById(ccId))] : [],
    events,
    canEdit: isHr(viewer) && it.status !== 'CANCELLED',
    canReopen:
      isHr(viewer) && (it.status === 'APPROVED' || it.status === 'REJECTED'),
    legacySource: null,
    legacyId: null
  };
}

// ---------------------------------------------------------------- who sees what

/** Requests this person may open: their own, ones they approve, their team's, and everything for HR. */
function visible(r: Ref, u: Person): boolean {
  if (ownerOf(r) === u.id || isHr(u)) return true;
  if (r.kind === 'LEAVE') return canSee(u, r.row);
  if (r.kind === 'OVERTIME')
    return reviewableOt(u).some((o) => o.id === r.row.id);
  return r.row.steps.some((s) => s.approverId === u.id);
}

/** Requests of others this person reviews. */
function reviewRefs(u: Person, scope: string): Ref[] {
  const leaveIds = new Set(reviewable(u).map((r) => r.id));
  const otIds = new Set(reviewableOt(u).map((o) => o.id));
  return allRefs().filter((r) => {
    if (ownerOf(r) === u.id) return false;
    if (scope === 'company') return isHr(u);
    const inSteps = steps(r).some((s) => s.approver.id === u.id);
    if (inSteps) return true;
    if (r.kind === 'LEAVE') return leaveIds.has(r.row.id) && !isHr(u);
    if (r.kind === 'OVERTIME')
      return otIds.has(r.row.id) && u.baseRole === 'MANAGER_ADMIN';
    // HR decides HR forms nobody else approves
    return isHr(u) && !r.row.steps.length;
  });
}

function docMatch(r: Ref, raw: any): boolean {
  const d = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!d) return true;
  if (d === 'leave') return r.kind === 'LEAVE';
  if (d === 'overtime') return r.kind === 'OVERTIME';
  if (d === 'forms') return r.kind === 'FORM';
  const m = /^form:(\d{1,18})$/.exec(d);
  if (!m) return false;
  const f = forms().find((x) => x.id === Number(m[1]));
  if (f?.kind === 'LEAVE') return r.kind === 'LEAVE';
  if (f?.kind === 'OVERTIME') return r.kind === 'OVERTIME';
  return r.kind === 'FORM' && r.row.formId === Number(m[1]);
}
const badDoc = () =>
  fail(400, 'docId must be leave, overtime, forms or form:<id>.');

function statusMatch(s: Status, want: string) {
  if (want === 'ALL') return true;
  if (want === 'OPEN') return OPEN.has(s);
  if (want === 'DONE') return s === 'APPROVED' || s === 'REJECTED';
  return s === want;
}

/** Paged list with the counts of every status (before the status filter), as the engine sends it. */
function page(
  refs: Ref[],
  u: Person,
  q: Record<string, string>,
  defaultStatus: string
): Reply {
  if (
    q.docId &&
    !/^(leave|overtime|forms|form:\d{1,18})$/i.test(q.docId.trim())
  )
    return badDoc();
  const want = String(q.status || defaultStatus).toUpperCase();
  const from = q.startDate?.slice(0, 10);
  const to = q.endDate?.slice(0, 10);
  const items = refs
    .filter((r) => docMatch(r, q.docId))
    .map((r) => item(r, u))
    .filter((it) => {
      // open approvals are shown whatever their dates
      if (want === 'OPEN' && q.scope !== undefined) return true;
      const s = (it.startDate ?? it.submittedAt).slice(0, 10);
      const e = (it.endDate ?? it.startDate ?? it.submittedAt).slice(0, 10);
      return (!to || s <= to) && (!from || e >= from);
    })
    .filter((it) => {
      if (!q.dvsn_CD) return true;
      const p = personById(it.employee?.id);
      const d = departmentById(p?.departmentId);
      return (
        !!d &&
        (d.departmentCode === q.dvsn_CD ||
          departmentById(d.parentId)?.departmentCode === q.dvsn_CD)
      );
    });
  const counts: Record<string, number> = {
    PENDING: 0,
    IN_APPROVAL: 0,
    APPROVED: 0,
    REJECTED: 0,
    CANCELLED: 0
  };
  items.forEach((it) => (counts[it.status] += 1));
  counts.OPEN = counts.PENDING + counts.IN_APPROVAL;
  counts.DONE = counts.APPROVED + counts.REJECTED;
  counts.ALL = items.length;
  const asc = String(q.sortDirection || 'DESC').toUpperCase() === 'ASC';
  const rows = items
    .filter((it) => statusMatch(it.status, want))
    .sort(
      (a, b) => (asc ? 1 : -1) * a.submittedAt.localeCompare(b.submittedAt)
    );
  const size = Math.min(500, Math.max(1, Number(q.size) || 20));
  const pg = Math.max(0, Number(q.page) || 0);
  const res = ok({ items: rows.slice(pg * size, pg * size + size), counts });
  res.data.pagination = {
    page: pg,
    size,
    totalElements: rows.length,
    totalPages: Math.ceil(rows.length / size)
  };
  return res;
}

// ---------------------------------------------------------------- Request

route('GET', '/v1/docs', () =>
  forms()
    .filter((f) => f.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((f) => {
      const form = formView(f);
      return {
        docId: form.docId,
        formId: f.id,
        kind: f.kind,
        name: f.name,
        alias:
          f.kind === 'LEAVE'
            ? 'leave'
            : f.kind === 'OVERTIME'
            ? 'overtime'
            : null,
        form
      };
    })
);

const SHIFT: Record<string, 'MORNING' | 'EVENING'> = {
  '0': 'MORNING',
  '1': 'EVENING',
  MORNING: 'MORNING',
  EVENING: 'EVENING',
  AFTERNOON: 'EVENING'
};
/** Leave values as the leave helpers read them (shifts 0 / 1 or names). */
const leaveBody = (v: any) => {
  const out = { ...v };
  if (v?.startShift != null)
    out.startShift = SHIFT[String(v.startShift).toUpperCase()] ?? 'MORNING';
  if (v?.endShift != null)
    out.endShift = SHIFT[String(v.endShift).toUpperCase()] ?? 'EVENING';
  return out;
};

const failed = (r: Reply) => r.status >= 400 || r.data?.status === false;

route('POST', '/v1/requests', ({ userId, body }) => {
  const u = me(userId);
  if (!u) return fail(401, 'Sign in first.');
  const raw = String(body?.docId ?? '')
    .trim()
    .toLowerCase();
  const values = body?.values ?? {};
  let kind: Kind | null = null;
  let formId: number | null = null;
  if (raw === 'leave' || raw === 'overtime')
    kind = raw === 'leave' ? 'LEAVE' : 'OVERTIME';
  else {
    const m = /^form:(\d{1,18})$/.exec(raw);
    if (!m) return fail(400, 'docId must be leave, overtime or form:<id>.');
    const f = forms().find((x) => x.id === Number(m[1]));
    if (!f || !f.active) return fail(404, 'This form is no longer used.');
    kind = f.kind;
    formId = f.id;
  }
  if (kind === 'LEAVE') {
    if (!String(values.referrerLoginIds ?? '').trim())
      return fail(
        400,
        'Choose at least one person to keep in copy (referrer).'
      );
    const res = submitLeave(u, leaveBody(values));
    if (failed(res)) return res;
    const ref = find(LEAVE_BASE + res.data.payload.id);
    return ok(ref ? detail(ref, u) : null, 'Request sent.');
  }
  if (kind === 'OVERTIME') {
    const res = submitOvertime(u, values);
    if (failed(res)) return res;
    const ref = find(OT_BASE + res.data.payload.id);
    return ok(ref ? detail(ref, u) : null, 'Request sent.');
  }
  const r = submitForm(u, formId!, values);
  if ('status' in r && 'data' in r) return r as Reply;
  return ok(detail({ kind: 'FORM', row: r as Req }, u), 'Request sent.');
});

route('GET', '/v1/requests/mine', ({ userId, query }) => {
  const u = me(userId);
  if (!u) return fail(401, 'Sign in first.');
  return page(
    allRefs().filter((r) => ownerOf(r) === u.id),
    u,
    query,
    'ALL'
  );
});

route('GET', '/v1/requests/calendar', ({ userId, query }) => {
  const u = me(userId);
  if (!u) return fail(401, 'Sign in first.');
  const { from, to } = query;
  if (!from || !to) return fail(400, 'from and to are required');
  const pending = query.includePending !== 'false';
  const company = query.scope === 'company';
  const myDept = departmentById(u.departmentId);
  const sameTeam = (p?: Person) => {
    if (!p) return false;
    const d = departmentById(p.departmentId);
    return (
      !!d &&
      !!myDept &&
      (d.id === myDept.id ||
        d.parentId === myDept.id ||
        d.id === myDept.parentId)
    );
  };
  return leaves()
    .filter((r) => {
      const s = OLD[r.status];
      if (!(s === 'APPROVED' || (pending && OPEN.has(s)))) return false;
      if (r.startDate > to || r.endDate < from) return false;
      return company ? true : sameTeam(personById(r.userId));
    })
    .map((r) => {
      const it = item({ kind: 'LEAVE', row: r }, u);
      return {
        id: it.id,
        status: it.status,
        employee: it.employee,
        leaveTypeId: it.leaveTypeId,
        leaveTypeName: it.leaveTypeName,
        startDate: r.startDate,
        endDate: r.endDate,
        startShift: it.startShift,
        endShift: it.endShift,
        days: it.days,
        formColor: it.formColor,
        summary: it.summary
      };
    });
});

route('GET', '/v1/requests/:id', ({ userId, params }) => {
  const u = me(userId);
  const r = find(Number(params.id));
  if (!u || !r || !visible(r, u)) return fail(404, 'Request not found.');
  return detail(r, u);
});

route('POST', '/v1/requests/:id/cancel', ({ userId, params }) => {
  const u = me(userId);
  const r = find(Number(params.id));
  if (!u || !r) return fail(404, 'Request not found.');
  if (ownerOf(r) !== u.id)
    return fail(403, 'Only the person who sent it can cancel it.');
  if (!OPEN.has(statusOf(r)))
    return fail(409, 'This request has already been decided.');
  const before = statusOf(r);
  if (r.kind === 'LEAVE') {
    const res = cancelLeave(u, r.row.id);
    if (failed(res)) return res;
  } else if (r.kind === 'OVERTIME') {
    const res = cancelOvertime(u, r.row.id);
    if (failed(res)) return res;
  } else {
    r.row.status = 'CANCELLED';
    r.row.decidedAt = nowIso();
    save('form_requests');
  }
  addEvent(idOf(r), {
    at: nowIso(),
    action: 'CANCELLED',
    actorId: u.id,
    previousStatus: before,
    currentStatus: 'CANCELLED',
    previousValues: null,
    currentValues: null,
    reason: null
  });
  return detail(r, u);
});

// ---------------------------------------------------------------- Approve

route('GET', '/v1/approvals', ({ userId, query }) => {
  const u = me(userId);
  if (!u) return fail(401, 'Sign in first.');
  const scope = query.scope === 'company' ? 'company' : 'mine';
  if (scope === 'company' && !isHr(u))
    return fail(403, 'Only HR can see every request of the company.');
  return page(reviewRefs(u, scope), u, { ...query, scope }, 'OPEN');
});

/** Open requests waiting for this person's decision, per kind (badges). */
export function openApprovalsByKind(u?: Person | null) {
  const byKind: Partial<Record<Kind, number>> = {};
  let open = 0;
  if (!u) return { open, byKind };
  reviewRefs(u, 'mine').forEach((r) => {
    if (!canDecide(r, u, steps(r))) return;
    const k: Kind = r.kind === 'FORM' ? r.row.formKind : r.kind;
    byKind[k] = (byKind[k] ?? 0) + 1;
    open += 1;
  });
  return { open, byKind };
}

route('GET', '/v1/approvals/counts', ({ userId }) =>
  openApprovalsByKind(me(userId))
);

/** Decide one request; null when done, else why not. */
function decideRef(
  r: Ref,
  u: Person,
  decision: string,
  comment?: string | null
): string | null {
  const d = String(decision ?? '').toUpperCase();
  if (d !== 'APPROVED' && d !== 'REJECTED')
    return 'Decide APPROVED or REJECTED.';
  if (ownerOf(r) === u.id) return 'You cannot decide on your own request.';
  if (!OPEN.has(statusOf(r))) return 'This request has already been decided.';
  if (!canDecide(r, u, steps(r)))
    return 'It is not your turn to decide on this request.';
  if (r.kind === 'FORM') {
    const err = decideOne(r.row, u, d, comment);
    if (!err) save('form_requests');
    return err;
  }
  const res =
    r.kind === 'LEAVE'
      ? decideLeave(u, [r.row.id], d)
      : decideOvertime(u, [r.row.id], d);
  return failed(res) ? res.data?.message || 'Failed.' : null;
}

route('POST', '/v1/approvals/decide', ({ userId, body }) => {
  const u = me(userId);
  if (!u) return fail(401, 'Sign in first.');
  const ids: number[] = ((body?.ids as any[]) ?? [])
    .map(Number)
    .filter(Number.isFinite);
  if (!ids.length) return fail(400, 'Choose at least one request.');
  if (ids.length > 500) return fail(400, 'At most 500 requests at a time.');
  const done: number[] = [];
  const bad: { id: number; message: string; error: string }[] = [];
  for (const id of ids) {
    const r = find(id);
    const err = r
      ? decideRef(r, u, body?.decision, body?.comment)
      : 'Request not found.';
    if (err)
      bad.push({
        id,
        message: err,
        error: err.includes('not found') ? 'NOT_FOUND' : 'CONFLICT'
      });
    else done.push(id);
  }
  return ok(
    { ok: done, okCount: done.length, failed: bad },
    `${done.length} of ${ids.length} decided.`
  );
});

route('POST', '/v1/approvals/:id/decide', ({ userId, params, body }) => {
  const u = me(userId);
  const r = find(Number(params.id));
  if (!u || !r || !visible(r, u)) return fail(404, 'Request not found.');
  const err = decideRef(r, u, body?.decision, body?.comment);
  if (err)
    return fail(
      err.includes('already') ? 409 : err.startsWith('Decide') ? 400 : 403,
      err
    );
  return detail(find(idOf(r))!, u);
});

route('GET', '/v1/approvals/:id', ({ userId, params }) => {
  const u = me(userId);
  const r = find(Number(params.id));
  if (!u || !r || !visible(r, u)) return fail(404, 'Request not found.');
  return detail(r, u);
});

route('PUT', '/v1/approvals/:id', ({ userId, params, body }) => {
  const u = me(userId);
  if (!u || !isHr(u)) return fail(403, 'Only HR can change a request.');
  const r = find(Number(params.id));
  if (!r) return fail(404, 'Request not found.');
  if (statusOf(r) === 'CANCELLED')
    return fail(409, 'A cancelled request cannot be changed.');
  const before = item(r, u).values;
  const values = body?.values ?? {};
  if (r.kind === 'LEAVE') {
    const res = editLeave(u, r.row.id, leaveBody(values));
    if (failed(res)) return res;
  } else if (r.kind === 'OVERTIME') {
    const res = editOvertime(r.row.id, values);
    if (failed(res)) return res;
  } else {
    const merged = { ...r.row.values, ...values };
    const missing = r.row.fields.find(
      (f) => f.required && (merged[f.key] == null || merged[f.key] === '')
    );
    if (missing) return fail(400, `${missing.label}: required.`);
    r.row.values = merged;
    save('form_requests');
  }
  const fresh = find(idOf(r))!;
  addEvent(idOf(r), {
    at: nowIso(),
    action: 'EDITED',
    actorId: u.id,
    previousStatus: statusOf(fresh),
    currentStatus: statusOf(fresh),
    previousValues: before,
    currentValues: item(fresh, u).values,
    reason: body?.reason ? String(body.reason) : null
  });
  return detail(fresh, u);
});

route('POST', '/v1/approvals/:id/reopen', ({ userId, params, body }) => {
  const u = me(userId);
  if (!u || !isHr(u)) return fail(403, 'Only HR can reopen a request.');
  const r = find(Number(params.id));
  if (!r) return fail(404, 'Request not found.');
  const before = statusOf(r);
  if (before !== 'APPROVED' && before !== 'REJECTED')
    return fail(409, 'Only an approved or rejected request can be reopened.');
  if (r.kind === 'LEAVE') reopenLeave(r.row.id);
  else if (r.kind === 'OVERTIME') reopenOvertime(r.row.id);
  else {
    r.row.status = 'PENDING';
    r.row.decidedAt = null;
    r.row.decidedById = null;
    r.row.decisionNote = null;
    r.row.steps.forEach((s) =>
      Object.assign(s, { decision: null, comment: null, decidedAt: null })
    );
    save('form_requests');
    if (turn(r.row) || !r.row.steps.length) notifyTurn(r.row);
  }
  addEvent(idOf(r), {
    at: nowIso(),
    action: 'REOPENED',
    actorId: u.id,
    previousStatus: before,
    currentStatus: 'PENDING',
    previousValues: null,
    currentValues: null,
    reason: body?.reason ? String(body.reason) : null
  });
  return detail(find(idOf(r))!, u);
});

route('DELETE', '/v1/approvals/:id', ({ userId, params }) => {
  const u = me(userId);
  if (!u || !isHr(u)) return fail(403, 'Only HR can delete a request.');
  const r = find(Number(params.id));
  if (!r) return fail(404, 'Request not found.');
  if (r.kind === 'LEAVE') return deleteLeave(r.row.id);
  if (r.kind === 'OVERTIME') return deleteOvertime(r.row.id);
  const list = formRequests();
  list.splice(list.indexOf(r.row), 1);
  save('form_requests');
  return ok(null, 'Request deleted.');
});
