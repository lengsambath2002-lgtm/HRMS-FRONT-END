/**
 * Demo handlers: the forms HR builds (/v1/request-forms) — leave, overtime and attendance correction built
 * in, plus HR's own (allowance, sport, trip) — and the store of HR-form requests. Requests are sent, listed
 * and decided through the one Request / Approve API (requests.ts), which uses the helpers exported here.
 * Rules as on the server: approvers are the line manager, then their manager; HR may decide any open request
 * but their own; an approved attendance correction fixes that day's punches.
 */
import { fail, ok, route } from '../core';
import { nextId, nowIso, save, table, ymd } from '../db';
import { notify } from '../notify';
import { me, people, Person, personById } from '../people';
import { scans } from '../attendance-data';
import { leaveTypes } from './leave';

type Field = {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  options?: any[];
  currency?: string;
  help?: string;
  fixed?: boolean;
  system?: boolean;
};
export type Form = {
  id: number;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  kind: 'CUSTOM' | 'ATTENDANCE_CORRECTION' | 'LEAVE' | 'OVERTIME';
  active: boolean;
  sortOrder: number;
  fields: Field[];
  updatedAt: string;
};
export type Step = {
  level: number;
  approverId: number;
  decision: 'APPROVED' | 'REJECTED' | null;
  comment: string | null;
  decidedAt: string | null;
};
export type Req = {
  id: number;
  formId: number | null;
  formName: string;
  formKind: Form['kind'];
  formColor: string | null;
  fields: Field[];
  values: Record<string, any>;
  userId: number;
  status: 'PENDING' | 'IN_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  submittedAt: string;
  decidedAt: string | null;
  decidedById: number | null;
  decisionNote: string | null;
  appliedNote: string | null;
  steps: Step[];
};

const F = (
  key: string,
  label: string,
  type: string,
  required = false,
  extra: Partial<Field> = {}
): Field => ({
  key,
  label,
  type,
  required,
  ...extra
});
const CORRECTION_FIELDS = [
  F('date', 'Day', 'DATE', true, { fixed: true }),
  F('checkIn', 'Check-in time', 'TIME', false, { fixed: true }),
  F('checkOut', 'Check-out time', 'TIME', false, { fixed: true })
];

const storedForms = () =>
  table<Form[]>('request_forms', () => {
    const at = nowIso();
    return [
      {
        id: 1,
        name: 'Attendance correction',
        description: 'Forgot to check in or out? Ask to correct that day.',
        icon: 'clock',
        color: '#0891B2',
        kind: 'ATTENDANCE_CORRECTION',
        active: true,
        sortOrder: 1,
        fields: [
          ...CORRECTION_FIELDS,
          F('reason', 'Reason', 'TEXTAREA', true),
          F('proof', 'Proof (optional)', 'FILE')
        ],
        updatedAt: at
      },
      {
        id: 2,
        name: 'Allowance',
        description: 'Transport, meals, phone and other allowances.',
        icon: 'money',
        color: '#059669',
        kind: 'CUSTOM',
        active: true,
        sortOrder: 2,
        fields: [
          F('type', 'Allowance type', 'SELECT', true, {
            options: ['Transport', 'Meal', 'Phone', 'Other']
          }),
          F('amount', 'Amount', 'AMOUNT', true, { currency: 'USD' }),
          F('date', 'Date', 'DATE', true),
          F('reason', 'Reason', 'TEXTAREA'),
          F('receipt', 'Receipt', 'FILE')
        ],
        updatedAt: at
      },
      {
        id: 3,
        name: 'Sport',
        description: 'Get your gym or sport fee paid back.',
        icon: 'sport',
        color: '#EA580C',
        kind: 'CUSTOM',
        active: true,
        sortOrder: 3,
        fields: [
          F('activity', 'Activity', 'SELECT', true, {
            options: ['Gym', 'Football', 'Swimming', 'Running', 'Other']
          }),
          F('period', 'Period', 'DATE_RANGE', true),
          F('amount', 'Amount', 'AMOUNT', true, { currency: 'USD' }),
          F('receipt', 'Receipt', 'FILE')
        ],
        updatedAt: at
      },
      {
        id: 4,
        name: 'Business trip',
        description: 'Travel for work: where, when and why.',
        icon: 'trip',
        color: '#2563EB',
        kind: 'CUSTOM',
        active: true,
        sortOrder: 4,
        fields: [
          F('destination', 'Destination', 'TEXT', true),
          F('dates', 'Dates', 'DATE_RANGE', true),
          F('purpose', 'Purpose', 'TEXTAREA', true),
          F('transport', 'Transport', 'SELECT', false, {
            options: ['Car', 'Bus', 'Plane', 'Other']
          }),
          F('advance', 'Cash advance', 'AMOUNT', false, { currency: 'USD' })
        ],
        updatedAt: at
      }
    ];
  });

/** The company's forms; leave and overtime are added once when missing (they are built in). */
export const forms = () => {
  const list = storedForms();
  let changed = false;
  (
    [
      [
        'LEAVE',
        'Leave',
        'Annual, sick, special and other leave.',
        'calendar',
        '#2563EB'
      ],
      [
        'OVERTIME',
        'Overtime',
        'Work after hours, on weekends or holidays.',
        'clock',
        '#7C3AED'
      ]
    ] as const
  ).forEach(([kind, name, description, icon, color]) => {
    if (list.some((f) => f.kind === kind)) return;
    list.forEach((f) => (f.sortOrder += 1));
    list.unshift({
      id: nextId(list),
      name,
      description,
      icon,
      color,
      kind,
      active: true,
      sortOrder: kind === 'LEAVE' ? 0 : 1,
      fields: [],
      updatedAt: nowIso()
    });
    changed = true;
  });
  if (changed) {
    list
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((f, i) => (f.sortOrder = i + 1));
    save('request_forms');
  }
  return list;
};

const SHIFT_OPTIONS = [
  { value: '0', label: 'Morning' },
  { value: '1', label: 'Afternoon' }
];
const OT_TYPES = [
  { value: 'WEEK_DAY', label: 'Weekday' },
  { value: 'WEEKEND', label: 'Weekend' },
  { value: 'HOLIDAY', label: 'Public holiday' }
];
const sys = (
  key: string,
  label: string,
  type: string,
  required: boolean,
  extra: Partial<Field> = {}
): Field => ({
  key,
  label,
  type,
  required,
  system: true,
  fixed: true,
  ...extra
});

/** A built-in form's own fields (as the server's kinds give them). */
export function systemFields(kind: Form['kind']): Field[] {
  if (kind === 'LEAVE')
    return [
      sys('leaveTypeId', 'Leave type', 'SELECT', true, {
        options: leaveTypes()
          .filter((t) => t.enabled)
          .map((t) => ({ value: t.id, label: t.name }))
      }),
      sys('startDate', 'Start date', 'DATE', true),
      sys('startShift', 'Start shift', 'SELECT', true, {
        options: SHIFT_OPTIONS
      }),
      sys('endDate', 'End date', 'DATE', true),
      sys('endShift', 'End shift', 'SELECT', true, { options: SHIFT_OPTIONS }),
      sys('reason', 'Reason', 'TEXTAREA', true),
      sys('file', 'Attachment', 'FILE', false)
    ];
  if (kind === 'OVERTIME')
    return [
      sys('overtimeDate', 'Overtime date', 'DATE', true),
      sys('startTime', 'Start time', 'TIME', true),
      sys('endTime', 'End time', 'TIME', true),
      sys('overTimeType', 'Overtime type', 'SELECT', false, {
        options: OT_TYPES
      }),
      sys('reason', 'Reason', 'TEXTAREA', true)
    ];
  if (kind === 'ATTENDANCE_CORRECTION')
    return CORRECTION_FIELDS.map((f) => ({ ...f, system: true }));
  return [];
}

/** Stored fields with a built-in form's own fields first (labels and hints HR gave them kept). */
export function fieldsOf(f: Pick<Form, 'kind' | 'fields'>): Field[] {
  const own = systemFields(f.kind);
  if (!own.length) return f.fields;
  const keys = new Set(own.map((x) => x.key));
  return [
    ...own.map((x) => {
      const given = f.fields.find((y) => y.key === x.key);
      return given
        ? { ...x, label: given.label || x.label, help: given.help ?? x.help }
        : x;
    }),
    ...f.fields.filter((y) => !keys.has(y.key))
  ];
}

export const isHr = (p?: Person) => p?.baseRole === 'HR_ADMIN';
export const hrs = () =>
  people().filter((p) => isHr(p) && p.activeStatus === 'Y');

/** Approvers: line manager, then their manager (as the company workflow would), never the person. */
export function approversOf(p: Person): Person[] {
  const out: Person[] = [];
  let m = personById(p.managerId);
  while (m && out.length < 2 && m.id !== p.id) {
    out.push(m);
    m = personById(m.managerId);
  }
  return out.length ? out : [];
}

export const requests = () =>
  table<Req[]>('form_requests', () => {
    // a few open requests from the team, so Approvals → Requests is not empty
    const staff = people()
      .filter((p) => p.baseRole === 'USER' && p.activeStatus === 'Y')
      .slice(0, 3);
    const day = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return ymd(d);
    };
    const f = storedForms().filter(
      (x) => x.kind === 'CUSTOM' || x.kind === 'ATTENDANCE_CORRECTION'
    );
    const mk = (
      id: number,
      p: Person,
      form: Form,
      values: Record<string, any>,
      ago: number
    ): Req => ({
      id,
      formId: form.id,
      formName: form.name,
      formKind: form.kind,
      formColor: form.color,
      fields: form.fields,
      values,
      userId: p.id,
      status: 'PENDING',
      submittedAt: `${day(ago)}T09:${10 + id}:00`,
      decidedAt: null,
      decidedById: null,
      decisionNote: null,
      appliedNote: null,
      steps: approversOf(p).map((a, i) => ({
        level: i + 1,
        approverId: a.id,
        decision: null,
        comment: null,
        decidedAt: null
      }))
    });
    const rows: Req[] = [];
    if (staff[0])
      rows.push(
        mk(
          1,
          staff[0],
          f[1],
          {
            type: 'Transport',
            amount: '35',
            date: day(2),
            reason: 'Taxi to the client meeting'
          },
          1
        )
      );
    if (staff[1])
      rows.push(
        mk(
          2,
          staff[1],
          f[0],
          { date: day(3), checkIn: '08:05', reason: 'Phone battery was empty' },
          2
        )
      );
    if (staff[2])
      rows.push(
        mk(
          3,
          staff[2],
          f[3],
          {
            destination: 'Siem Reap',
            dates: { from: day(-7), to: day(-5) },
            purpose: 'Install the system at the branch',
            transport: 'Bus',
            advance: '150'
          },
          0
        )
      );
    return rows;
  });

export const turn = (r: Req) =>
  r.steps.filter((s) => !s.decision).sort((a, b) => a.level - b.level)[0] ??
  null;
export const isOpen = (r: Req) =>
  r.status === 'PENDING' || r.status === 'IN_APPROVAL';

function tell(
  type: string,
  r: Req,
  senderId: number,
  to: Person[],
  title: string,
  content: string
) {
  to.forEach((p) =>
    notify({
      receiverId: p.id,
      senderId,
      title,
      content,
      type,
      status: type === 'FORM_REQUEST' ? 'REQUEST' : r.status,
      requestId: r.id,
      category: type === 'FORM_REQUEST' ? 'department' : 'my-request',
      startDate: null,
      endDate: null,
      duration: null
    })
  );
}

export function notifyTurn(r: Req) {
  const t = turn(r);
  const u = personById(r.userId);
  const to = t
    ? [personById(t.approverId)!].filter(Boolean)
    : hrs().filter((p) => p.id !== r.userId);
  tell(
    'FORM_REQUEST',
    r,
    r.userId,
    to,
    `${r.formName} from ${u?.fullName}`,
    `${u?.fullName} sent a ${r.formName} request for your approval.`
  );
}

/** Attendance correction: the corrected times become the day's first / last punch. */
function applyCorrection(r: Req): string {
  const { date, checkIn, checkOut } = r.values;
  const all = scans();
  const keep = all.filter((s) => s.userId === r.userId && s.date === date);
  const rest = all.filter((s) => !(s.userId === r.userId && s.date === date));
  const t = (x: string) => (x.length === 5 ? `${x}:00` : x);
  const day = keep
    .filter(
      (s) =>
        (!checkIn || s.time > t(checkIn)) && (!checkOut || s.time < t(checkOut))
    )
    .concat(
      checkIn
        ? [
            {
              userId: r.userId,
              date,
              time: t(checkIn),
              status: 'CHECK_IN' as const,
              source: 'CORRECTION',
              place: null
            }
          ]
        : [],
      checkOut
        ? [
            {
              userId: r.userId,
              date,
              time: t(checkOut),
              status: 'CHECK_OUT' as const,
              source: 'CORRECTION',
              place: null
            }
          ]
        : []
    )
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((s, i) => ({
      ...s,
      status: (i === 0 ? 'CHECK_IN' : 'CHECK_OUT') as 'CHECK_IN' | 'CHECK_OUT'
    }));
  all.splice(0, all.length, ...rest, ...day);
  save('att_scans');
  const span = day.length
    ? `in ${day[0].time.slice(0, 5)}, out ${day[day.length - 1].time.slice(
        0,
        5
      )}`
    : 'no punches';
  return `Attendance on ${date}: ${span}`;
}

export function decideOne(
  r: Req,
  viewer: Person,
  decision: string,
  comment?: string | null
): string | null {
  if (decision !== 'APPROVED' && decision !== 'REJECTED')
    return 'Decide APPROVED or REJECTED.';
  if (!isOpen(r)) return 'This request has already been decided.';
  if (r.userId === viewer.id) return 'You cannot decide on your own request.';
  const t = turn(r);
  const myTurn = !!t && t.approverId === viewer.id;
  if (!myTurn && !isHr(viewer))
    return 'It is not your turn to decide on this request.';
  const note = comment?.trim() || null;
  const now = nowIso();
  if (myTurn && t)
    Object.assign(t, { decision, comment: note, decidedAt: now });
  if (decision === 'REJECTED' || !myTurn || !turn(r)) {
    r.status = decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    r.decidedAt = now;
    r.decidedById = viewer.id;
    r.decisionNote = note;
    if (r.status === 'APPROVED' && r.formKind === 'ATTENDANCE_CORRECTION')
      r.appliedNote = applyCorrection(r);
    const word = r.status === 'APPROVED' ? 'approved' : 'rejected';
    const u = personById(r.userId);
    if (u)
      tell(
        'FORM_DECIDED',
        r,
        viewer.id,
        [u],
        `${r.formName} ${word}`,
        `${viewer.fullName} ${word} your request.${note ? ' ' + note : ''}`
      );
  } else {
    r.status = 'IN_APPROVAL';
    notifyTurn(r);
  }
  return null;
}

// ---------------------------------------------------------------- forms

const ALIAS: Partial<Record<Form['kind'], string>> = {
  LEAVE: 'leave',
  OVERTIME: 'overtime'
};
export const formView = (f: Form) => ({
  ...f,
  fields: fieldsOf(f),
  docId: ALIAS[f.kind] ?? `form:${f.id}`,
  isSystem: f.kind !== 'CUSTOM',
  workflowType:
    f.kind === 'LEAVE'
      ? 'LEAVE'
      : f.kind === 'OVERTIME'
      ? 'OVERTIME'
      : f.kind === 'ATTENDANCE_CORRECTION'
      ? 'ATTENDANCE'
      : 'HR_REQUEST'
});

route('GET', '/v1/request-forms', () =>
  forms()
    .filter((f) => f.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(formView)
);

route('GET', '/v1/request-forms/all', ({ userId }) =>
  isHr(me(userId))
    ? [...forms()].sort((a, b) => a.sortOrder - b.sortOrder).map(formView)
    : fail(403, 'You may not manage request forms.')
);

function saveForm(id: number | null, body: any, userId: string | null) {
  if (!isHr(me(userId))) return fail(403, 'You may not manage request forms.');
  const list = forms();
  let f = id ? list.find((x) => x.id === id) : undefined;
  if (id && !f) return fail(404, 'Form not found.');
  if (!f) {
    if (body.kind && body.kind !== 'CUSTOM')
      return fail(
        409,
        'Leave, overtime and attendance correction are built in: edit the existing form.'
      );
    const kind = 'CUSTOM' as const;
    f = {
      id: nextId(list),
      name: '',
      description: null,
      icon: null,
      color: null,
      kind,
      active: true,
      sortOrder: list.length + 1,
      fields: [],
      updatedAt: nowIso()
    };
    list.push(f);
  }
  if (body.name !== undefined) {
    if (!String(body.name).trim()) return fail(400, 'Give the form a name.');
    f.name = String(body.name).trim();
  }
  if (body.description !== undefined)
    f.description = String(body.description || '').trim() || null;
  if (body.icon !== undefined) f.icon = body.icon;
  if (body.color !== undefined) f.color = body.color;
  if (body.active !== undefined) f.active = body.active !== false;
  if (Array.isArray(body.fields)) {
    let n = 0;
    const fields: Field[] = body.fields
      .filter((x: Field) => !systemFields(f!.kind).some((c) => c.key === x.key))
      .map((x: Field) => ({
        ...x,
        key: x.key || `f${++n}`,
        label: String(x.label || '').trim()
      }));
    if (f.kind !== 'CUSTOM') {
      // a built-in field keeps its type and choices: only its label and hint are stored
      const own = systemFields(f.kind).map((c) => {
        const given = (body.fields as Field[]).find((x) => x.key === c.key);
        return {
          key: c.key,
          label: given?.label?.trim() || c.label,
          type: c.type,
          ...(given?.help ? { help: given.help } : {})
        } as Field;
      });
      f.fields = [...own, ...fields];
    } else f.fields = fields;
    if (!fieldsOf(f).length) return fail(400, 'Add at least one field.');
  }
  f.updatedAt = nowIso();
  save('request_forms');
  return formView(f);
}

route('POST', '/v1/request-forms', ({ body, userId }) =>
  saveForm(null, body, userId)
);
route('PUT', '/v1/request-forms/order', ({ body, userId }) => {
  if (!isHr(me(userId))) return fail(403, 'You may not manage request forms.');
  (body?.ids ?? []).forEach((id: number, i: number) => {
    const f = forms().find((x) => x.id === Number(id));
    if (f) f.sortOrder = i + 1;
  });
  save('request_forms');
  return [...forms()].sort((a, b) => a.sortOrder - b.sortOrder).map(formView);
});
route('PUT', '/v1/request-forms/:id', ({ params, body, userId }) =>
  saveForm(Number(params.id), body, userId)
);
route('DELETE', '/v1/request-forms/:id', ({ params, userId }) => {
  if (!isHr(me(userId))) return fail(403, 'You may not manage request forms.');
  const list = forms();
  const i = list.findIndex((x) => x.id === Number(params.id));
  if (i < 0) return fail(404, 'Form not found.');
  if (list[i].kind !== 'CUSTOM')
    return fail(400, 'A built-in form cannot be deleted. Turn it off instead.');
  list.splice(i, 1);
  requests().forEach(
    (r) => r.formId === Number(params.id) && (r.formId = null)
  );
  save('request_forms');
  save('form_requests');
  return ok(null);
});

// ---------------------------------------------------------------- requests

/** POST /v1/requests docId=form:<id> (HR forms and attendance correction). */
export function submitForm(u: Person, formId: number, given: any) {
  const body = { values: given };
  const f = forms().find((x) => x.id === formId);
  if (!f || !f.active) return fail(404, 'This form is no longer used.');
  const values: Record<string, any> = {};
  for (const fl of fieldsOf(f)) {
    const v = body?.values?.[fl.key];
    const empty =
      v === undefined ||
      v === null ||
      v === '' ||
      (typeof v === 'object' && !v.from && !v.to);
    if (empty) {
      if (fl.required) return fail(400, `${fl.label}: required.`);
      continue;
    }
    values[fl.key] = v;
  }
  if (f.kind === 'ATTENDANCE_CORRECTION') {
    if (!values.checkIn && !values.checkOut)
      return fail(400, 'Give the check-in time, the check-out time or both.');
    if (values.date > ymd(new Date()))
      return fail(400, 'The day cannot be in the future.');
    if (values.checkIn && values.checkOut && values.checkIn >= values.checkOut)
      return fail(400, 'The check-in time must be before the check-out time.');
  }
  const list = requests();
  const r: Req = {
    id: nextId(list),
    formId: f.id,
    formName: f.name,
    formKind: f.kind,
    formColor: f.color,
    fields: fieldsOf(f),
    values,
    userId: u.id,
    status: 'PENDING',
    submittedAt: nowIso(),
    decidedAt: null,
    decidedById: null,
    decisionNote: null,
    appliedNote: null,
    steps: approversOf(u).map((a, i) => ({
      level: i + 1,
      approverId: a.id,
      decision: null,
      comment: null,
      decidedAt: null
    }))
  };
  list.unshift(r);
  save('form_requests');
  notifyTurn(r);
  return r;
}
