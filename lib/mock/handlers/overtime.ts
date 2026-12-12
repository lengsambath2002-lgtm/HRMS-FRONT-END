/** Demo handlers: overtime requests, approvals, monthly balances and job types. */
import { fail, ok, route } from '../core';
import { nowIso, save, ymd } from '../db';
import { notify } from '../notify';
import {
  Person,
  departmentById,
  me,
  people,
  personById,
  personByLogin,
  reportsOf
} from '../people';
import { rule, scheduleOf, toSec, today } from '../attendance-data';
import {
  Balance,
  Ot,
  OtStatus,
  OtType,
  approversFor,
  balanceDto,
  balances,
  durationText,
  jobTypeCodeOf,
  jobTypeOf,
  jobTypeOverrides,
  jobTypes,
  otDto,
  otList,
  overtimes,
  saveBalances,
  saveOvertimes
} from '../overtime-data';

const inDates = (o: Ot, q: Record<string, string>) =>
  (!q.startDate || o.overtimeDate >= q.startDate.slice(0, 10)) &&
  (!q.endDate || o.overtimeDate <= q.endDate.slice(0, 10));
const sortRows = (rows: Ot[], dir?: string) => {
  const asc = String(dir || 'DESC').toUpperCase() === 'ASC';
  return rows.sort((a, b) => {
    const c = a.overtimeDate.localeCompare(b.overtimeDate) || a.id - b.id;
    return asc ? c : -c;
  });
};
const isHr = (p: Person) => p.baseRole === 'HR_ADMIN';
const isApproverRole = (p: Person) => p.baseRole !== 'USER';

/** Requests the signed-in person may review. */
function reviewable(p: Person): Ot[] {
  if (p.baseRole === 'HR_ADMIN' || p.baseRole === 'CEO')
    return overtimes().slice();
  if (p.baseRole !== 'MANAGER_ADMIN') return [];
  const team = new Set(reportsOf(p).map((x) => x.id));
  return overtimes().filter(
    (o) => team.has(o.userId) || o.approverIds.includes(p.id)
  );
}
const inDept = (o: Ot, code?: string) => {
  if (!code) return true;
  const d = departmentById(personById(o.userId)?.departmentId);
  if (!d) return false;
  if (d.departmentCode === code) return true;
  const parent = departmentById(d.parentId);
  return parent?.departmentCode === code;
};

const timeOf = (t: any): string | null => {
  if (!t) return null;
  if (typeof t === 'string') return t.length === 5 ? t + ':00' : t.slice(0, 8);
  const h = Number(t.hour),
    m = Number(t.minute);
  if (!isFinite(h) || !isFinite(m)) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
};

const base = (o: Ot) => ({
  type: o.overTimeType,
  requestId: o.id,
  startDate: o.overtimeDate,
  endDate: o.overtimeDate,
  duration: durationText(o.startTime, o.endTime)
});

// ---------------------------------------------------------------- employee

route('GET', '/overtime/overtime_types', () =>
  ok(['WEEK_DAY', 'WEEKEND', 'HOLIDAY'], 'Get listOvertimeTypes successfully')
);

route('GET', '/overtime/my_overtime_request', ({ userId, query }) => {
  const p = me(userId);
  const rows = sortRows(
    overtimes().filter((o) => o.userId === p.id && inDates(o, query)),
    query.sortDirection
  );
  return otList(
    rows,
    Number(query.page),
    Number(query.size) || 20,
    'Get Request OverTime by user login successfully'
  );
});

route(
  'GET',
  '/overtime/get/all/overtime/user_login/:year',
  ({ userId, params }) => {
    const p = me(userId);
    return ok(
      sortRows(
        overtimes().filter(
          (o) => o.userId === p.id && o.overtimeDate.startsWith(params.year)
        )
      ).map(otDto),
      'Get Overtime by Year successfully'
    );
  }
);

route('GET', '/overtime/overtime_request_id/:id', ({ userId, params }) => {
  const p = me(userId);
  const o = overtimes().find((x) => x.id === Number(params.id));
  if (!o) return fail(404, 'Overtime request not found');
  if (o.userId !== p.id && !reviewable(p).includes(o))
    return fail(403, 'You cannot see this request.');
  return ok(otDto(o), 'Get OverTime  by user login successfully');
});

route('POST', '/overtime/request', ({ userId, body }) => {
  const p = me(userId);
  const b = body || {};
  const type = (b.overTimeType || 'WEEK_DAY') as OtType;
  const date = String(b.overtimeDate || '').slice(0, 10);
  const start = timeOf(b.start_time ?? b.startTime);
  const end = timeOf(b.end_time ?? b.endTime);
  if (!date) return fail(400, 'Overtime date is required.');
  if (!start || !end || end === '00:00:00')
    return fail(400, 'Start and end time are required.');
  if (toSec(start) >= toSec(end))
    return fail(500, 'Start time must be before end time.');
  const workEnd = toSec(scheduleOf(p).endWorkTime);
  if (type === 'WEEK_DAY' && toSec(start) < workEnd)
    return fail(500, 'Start time must be after end work time.');
  const mins = (toSec(end) - toSec(start)) / 60;
  const minH = rule('overtime', 'minHours');
  if (mins < minH * 60)
    return fail(
      400,
      `Overtime must be at least ${minH} hour${minH === 1 ? '' : 's'}.`
    );
  if (type === 'WEEK_DAY') {
    const maxH = rule('overtime', 'weekdayExceptionalMaxHours');
    if (mins > maxH * 60)
      return fail(400, `Weekday overtime can be at most ${maxH} hours.`);
  } else {
    const maxH = Math.min(jobTypeOf(p).weekendMaxHours, 8);
    if (mins > maxH * 60)
      return fail(
        400,
        `Weekend and holiday overtime can be at most ${maxH} hours.`
      );
  }
  if (
    overtimes().some(
      (o) =>
        o.userId === p.id &&
        o.overtimeDate === date &&
        !['REJECTED', 'CANCELLED'].includes(o.status) &&
        toSec(o.startTime) < toSec(end) &&
        toSec(start) < toSec(o.endTime)
    )
  )
    return fail(409, 'You already have an overtime request at this time.');
  let approverIds = approversFor(p);
  if (Array.isArray(b.approverLoginId) && b.approverLoginId.length) {
    const picked = b.approverLoginId
      .map((l: string) => personByLogin(l)?.id)
      .filter(Boolean) as number[];
    if (picked.length) approverIds = picked;
  }
  if (!approverIds.length)
    return fail(400, 'Approver is required, please contact your admin.');
  const rows = overtimes();
  const o: Ot = {
    id: rows.reduce((m, r) => Math.max(m, r.id), 0) + 1,
    userId: p.id,
    requestDate: String(b.requestDate || today()).slice(0, 10),
    overtimeDate: date,
    startTime: start,
    endTime: end,
    overTimeType: type,
    reason: String(b.reason || ''),
    status: 'REQUEST',
    approverIds,
    referrerId: personByLogin(b.referrerLoginIds)?.id ?? 1,
    approved: [],
    rejected: [],
    createdDate: nowIso(),
    lastUpdatedDate: nowIso()
  };
  rows.push(o);
  saveOvertimes();
  notify({
    ...base(o),
    receiverId: approverIds[0],
    senderId: p.id,
    title: 'New overtime request',
    content: `${p.fullName} requested overtime on ${date} (${durationText(
      start,
      end
    )}).`,
    status: 'REQUEST',
    category: 'department'
  });
  return ok(otDto(o), 'Request OverTime  by user login successfully');
});

route('POST', '/overtime/:id/cancel', ({ userId, params }) => {
  const p = me(userId);
  const o = overtimes().find((x) => x.id === Number(params.id));
  if (!o) return fail(404, 'Overtime request not found');
  if (o.userId !== p.id)
    return fail(403, 'You can only cancel your own request.');
  if (!['REQUEST', 'PENDING'].includes(o.status))
    return fail(409, 'This request was already decided.');
  o.status = 'CANCELLED';
  o.lastUpdatedDate = nowIso();
  saveOvertimes();
  o.approverIds.forEach((a) =>
    notify({
      ...base(o),
      receiverId: a,
      senderId: p.id,
      title: 'Overtime request cancelled',
      content: `${p.fullName} cancelled the overtime request for ${o.overtimeDate}.`,
      status: 'CANCELLED',
      category: 'department'
    })
  );
  return ok(null, 'Overtime request cancelled.');
});

// ---------------------------------------------------------------- managers and HR

route(
  'GET',
  '/new/manager/admin/overtime/allOvertimeRequest',
  ({ userId, query }) => {
    const p = me(userId);
    const rows = sortRows(
      reviewable(p).filter(
        (o) => inDates(o, query) && inDept(o, query.dvsn_CD)
      ),
      query.sortDirection
    );
    return otList(
      rows,
      Number(query.page),
      Number(query.size) || 20,
      'Find all overtime Request successfully'
    );
  }
);

const decide = ({ userId, params }: any) => {
  const p = me(userId);
  if (!isApproverRole(p))
    return fail(
      403,
      'User is not authorized to update overtime request status. Only MANAGER_ADMIN or HR_ADMIN can update it.'
    );
  const status = String(params.status || '').toUpperCase() as OtStatus;
  if (status !== 'ACCEPTED' && status !== 'REJECTED')
    return fail(
      400,
      'Managers cannot set status to REQUEST. Use ACCEPTED or REJECTED.'
    );
  const ids = String(params.ids || '')
    .split(',')
    .map(Number)
    .filter(Boolean);
  const list = overtimes().filter((o) => ids.includes(o.id));
  if (!list.length) return fail(404, 'Overtime request id(s) not found');
  const allowed = new Set(reviewable(p).map((o) => o.id));
  for (const o of list) {
    if (o.status === 'CANCELLED')
      return fail(409, 'The employee cancelled this request.');
    if (!allowed.has(o.id))
      return fail(403, 'You are not a manager of this user.');
    if (
      !isHr(p) &&
      [...o.approved, ...o.rejected].some((x) => x.userId === p.id)
    )
      return fail(
        403,
        'You have already approved or rejected this overtime request. Cannot change your decision.'
      );
  }
  const day = ymd(new Date());
  for (const o of list) {
    const requester = personById(o.userId);
    if (status === 'REJECTED') {
      o.rejected.push({ userId: p.id, date: day });
      o.status = 'REJECTED';
    } else {
      if (!o.approved.some((x) => x.userId === p.id))
        o.approved.push({ userId: p.id, date: day });
      const inLine = o.approverIds.includes(p.id);
      const allDone = o.approverIds.every((a) =>
        o.approved.some((x) => x.userId === a)
      );
      o.status =
        !inLine || isHr(p) || p.baseRole === 'CEO' || allDone
          ? 'ACCEPTED'
          : 'PENDING';
    }
    o.lastUpdatedDate = nowIso();
    if (o.status === 'PENDING') {
      const next = o.approverIds.find(
        (a) => !o.approved.some((x) => x.userId === a)
      );
      if (next)
        notify({
          ...base(o),
          receiverId: next,
          senderId: o.userId,
          title: 'Overtime request waiting for you',
          content: `${requester?.fullName}'s overtime on ${o.overtimeDate} was approved by ${p.fullName} and needs your approval.`,
          status: 'REQUEST',
          category: 'department'
        });
    } else {
      notify({
        ...base(o),
        receiverId: o.userId,
        senderId: p.id,
        title:
          o.status === 'ACCEPTED' ? 'Overtime approved' : 'Overtime rejected',
        content: `${p.fullName} ${
          o.status === 'ACCEPTED' ? 'approved' : 'rejected'
        } your overtime on ${o.overtimeDate}.`,
        status: o.status === 'ACCEPTED' ? 'APPROVED' : 'REJECTED',
        category: 'my-request'
      });
    }
  }
  saveOvertimes();
  return ok(
    'Update successfully',
    status === 'ACCEPTED' ? 'Overtime approved.' : 'Overtime rejected.'
  );
};
route('PUT', '/manager/admin/overtime/updateOvertime/:ids/:status', decide);
route('PUT', '/new/manager/admin/overtime/updateOvertime/:ids/:status', decide);

route('DELETE', '/new/manager/admin/overtime/:id', ({ userId, params }) => {
  const p = me(userId);
  if (!isHr(p)) return fail(403, 'Only HR can delete overtime requests.');
  const rows = overtimes();
  const i = rows.findIndex((o) => o.id === Number(params.id));
  if (i < 0) return fail(404, 'Overtime request not found');
  rows.splice(i, 1);
  saveOvertimes();
  return ok(null, 'Overtime request deleted.');
});

route('PUT', '/admin/overtime/:id', ({ userId, params, body }) => {
  const p = me(userId);
  if (!isApproverRole(p))
    return fail(403, 'Only HR or a manager can change overtime.');
  const o = overtimes().find((x) => x.id === Number(params.id));
  if (!o) return fail(404, 'Overtime request not found');
  const start = timeOf(body?.start_time) ?? o.startTime;
  const end = timeOf(body?.end_time) ?? o.endTime;
  if (toSec(start) >= toSec(end))
    return fail(400, 'Start time must be before end time.');
  o.startTime = start;
  o.endTime = end;
  if (body?.overTimeType) o.overTimeType = body.overTimeType;
  o.lastUpdatedDate = nowIso();
  saveOvertimes();
  return ok(otDto(o), 'Overtime updated successfully');
});

// ---------------------------------------------------------------- monthly balances

const scopePeople = (p: Person) =>
  p.baseRole === 'HR_ADMIN' || p.baseRole === 'CEO'
    ? people()
    : p.baseRole === 'MANAGER_ADMIN'
    ? [p, ...reportsOf(p)]
    : [p];

route('GET', '/summary/overtime_balance', ({ userId, query }) => {
  const p = me(userId);
  const now = new Date();
  const month = Number(query.month) || now.getMonth() + 1;
  const year = Number(query.year) || now.getFullYear();
  const b = balances().find(
    (x) => x.userId === p.id && x.year === year && x.month === month
  );
  if (!b)
    return {
      status: 200,
      data: {
        status: false,
        statusCode: 200,
        message: 'Not found',
        date: nowIso()
      }
    };
  return ok(balanceDto(b), 'Get overtime balance successfully');
});

route('GET', '/admin/overtime_balance/users', ({ userId, query }) => {
  const p = me(userId);
  const month = Number(query.month),
    year = Number(query.year);
  const ids = new Set(scopePeople(p).map((x) => x.id));
  const list = balances()
    .filter((b) => b.month === month && b.year === year && ids.has(b.userId))
    .map(balanceDto)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
  return ok(list, 'Get all users overtime balance successfully');
});

route('GET', '/admin/overtime_balance/missing', ({ query }) => {
  const year = Number(query.year),
    month = Number(query.month);
  const rows = balances().filter((b) => b.year === year && b.month === month);
  const started = rows.length > 0;
  const have = new Set(rows.map((b) => b.userId));
  const missing = started
    ? people()
        .filter(
          (x) =>
            x.activeStatus === 'Y' && x.baseRole !== 'CEO' && !have.has(x.id)
        )
        .map((x) => x.fullName)
    : [];
  return ok({ started, missing });
});

route(
  'PUT',
  '/admin/overtime_balance/user/:loginId',
  ({ userId, params, body }) => {
    if (me(userId).baseRole !== 'HR_ADMIN')
      return fail(403, 'Only HR can change overtime limits.');
    const p = personByLogin(params.loginId);
    if (!p) return fail(404, 'Employee not found');
    const month = Number(body?.month),
      year = Number(body?.year);
    const hours = Number(body?.monthlyLimitHours);
    if (!isFinite(hours) || hours < 0)
      return fail(400, 'Enter a valid number of hours.');
    let b = balances().find(
      (x) => x.userId === p.id && x.year === year && x.month === month
    );
    if (!b) {
      b = {
        id: balances().reduce((m, x) => Math.max(m, x.id), 0) + 1,
        userId: p.id,
        year,
        month,
        jobType: jobTypeCodeOf(p),
        monthlyLimitHours: hours
      };
      balances().push(b);
    }
    b.monthlyLimitHours = hours;
    saveBalances();
    return ok(balanceDto(b), 'Overtime balance updated successfully');
  }
);

route('POST', '/admin/overtime_balance/initialize', ({ userId, body }) => {
  if (me(userId).baseRole !== 'HR_ADMIN')
    return fail(403, 'Only HR can start overtime months.');
  const limits: Record<string, number> = body?.limitsByJobType || {};
  const months: [number, number][] = [];
  if (body?.startDate && body?.endDate) {
    const s = new Date(String(body.startDate).slice(0, 10) + 'T00:00:00');
    const e = new Date(String(body.endDate).slice(0, 10) + 'T00:00:00');
    const d = new Date(s.getFullYear(), s.getMonth(), 1);
    while (d <= e && months.length < 36) {
      months.push([d.getFullYear(), d.getMonth() + 1]);
      d.setMonth(d.getMonth() + 1);
    }
  } else if (body?.year && body?.month)
    months.push([Number(body.year), Number(body.month)]);
  if (!months.length) return fail(400, 'Choose a month.');
  let created = 0;
  const rows = balances();
  for (const [year, month] of months) {
    for (const p of people()) {
      if (p.activeStatus !== 'Y' || p.baseRole === 'CEO') continue;
      const code = jobTypeCodeOf(p);
      const limit =
        limits[code] != null && limits[code] !== ('' as any)
          ? Number(limits[code])
          : jobTypeOf(p).monthlyLimitHours;
      const b = rows.find(
        (x) => x.userId === p.id && x.year === year && x.month === month
      );
      if (b) {
        if (limits[code] != null) b.monthlyLimitHours = limit;
      } else {
        rows.push({
          id: rows.reduce((m, x) => Math.max(m, x.id), 0) + 1,
          userId: p.id,
          year,
          month,
          jobType: code,
          monthlyLimitHours: limit
        } as Balance);
        created++;
      }
    }
  }
  saveBalances();
  return ok({ created }, 'Overtime balances initialized successfully');
});

route(
  'DELETE',
  '/admin/overtime_balance/:year/:month',
  ({ userId, params }) => {
    if (me(userId).baseRole !== 'HR_ADMIN')
      return fail(403, 'Only HR can delete overtime months.');
    const rows = balances();
    const keep = rows.filter(
      (b) =>
        !(b.year === Number(params.year) && b.month === Number(params.month))
    );
    rows.splice(0, rows.length, ...keep);
    saveBalances();
    return ok(null, 'Overtime balances deleted.');
  }
);

// ---------------------------------------------------------------- job types

const jobTypeView = (j: ReturnType<typeof jobTypes>[number]) => ({
  ...j,
  people: people().filter(
    (p) => p.activeStatus === 'Y' && jobTypeCodeOf(p) === j.code
  ).length
});
const saveJobTypes = () => save('ot_job_types');
const canPolicy = (userId: string | null) => me(userId).baseRole === 'HR_ADMIN';

route('GET', '/v1/job-types', () => jobTypes().map(jobTypeView));

route('GET', '/v1/job-types/people', () =>
  people()
    .filter((p) => p.activeStatus === 'Y')
    .map((p) => {
      const d = departmentById(p.departmentId);
      return {
        id: p.id,
        name: p.fullName,
        loginId: p.loginId,
        photo: p.profilePhoto,
        position: p.position,
        unitName: d?.name ?? null,
        unitCode: d?.departmentCode ?? null,
        jobType: jobTypeCodeOf(p)
      };
    })
);

const applyToCurrentMonth = (code: string, hours: number) => {
  const now = new Date();
  balances()
    .filter(
      (b) =>
        b.jobType === code &&
        b.year === now.getFullYear() &&
        b.month === now.getMonth() + 1
    )
    .forEach((b) => (b.monthlyLimitHours = hours));
  saveBalances();
};

route('POST', '/v1/job-types', ({ userId, body }) => {
  if (!canPolicy(userId)) return fail(403, 'Only HR can change job types.');
  const name = String(body?.name || '').trim();
  if (!name) return fail(400, 'Enter a name.');
  const rows = jobTypes();
  let code =
    name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 20) || 'TYPE';
  while (rows.some((j) => j.code === code)) code += '_2';
  const j = {
    id: rows.reduce((m, x) => Math.max(m, x.id), 0) + 1,
    code,
    name,
    monthlyLimitHours: Number(body?.monthlyLimitHours) || 0,
    weekendMaxHours: Number(body?.weekendMaxHours) || 0,
    isDefault: false
  };
  if (body?.isDefault)
    rows.forEach((x) => (x.isDefault = false)), (j.isDefault = true);
  rows.push(j);
  saveJobTypes();
  return ok(jobTypeView(j), 'Job type added.');
});

route('PUT', '/v1/job-types/assign', ({ userId, body }) => {
  if (!canPolicy(userId)) return fail(403, 'Only HR can change job types.');
  const code = String(body?.code || '');
  const jt = jobTypes().find((j) => j.code === code);
  if (!jt) return fail(404, 'Job type not found');
  const o = jobTypeOverrides();
  (body?.userIds || []).forEach((id: number) => (o[String(id)] = code));
  save('ot_job_type_of');
  return ok(null, 'Saved.');
});

route('PUT', '/v1/job-types/:id/default', ({ userId, params }) => {
  if (!canPolicy(userId)) return fail(403, 'Only HR can change job types.');
  const rows = jobTypes();
  const j = rows.find((x) => x.id === Number(params.id));
  if (!j) return fail(404, 'Job type not found');
  rows.forEach((x) => (x.isDefault = x.id === j.id));
  saveJobTypes();
  return ok(jobTypeView(j), 'Saved.');
});

route('PUT', '/v1/job-types/:id', ({ userId, params, body }) => {
  if (!canPolicy(userId)) return fail(403, 'Only HR can change job types.');
  const rows = jobTypes();
  const j = rows.find((x) => x.id === Number(params.id));
  if (!j) return fail(404, 'Job type not found');
  if (body?.name) j.name = String(body.name);
  if (body?.monthlyLimitHours != null)
    j.monthlyLimitHours = Number(body.monthlyLimitHours) || 0;
  if (body?.weekendMaxHours != null)
    j.weekendMaxHours = Number(body.weekendMaxHours) || 0;
  if (body?.isDefault) rows.forEach((x) => (x.isDefault = x.id === j.id));
  saveJobTypes();
  if (body?.applyToCurrent) applyToCurrentMonth(j.code, j.monthlyLimitHours);
  return ok(jobTypeView(j), 'Saved.');
});

route('DELETE', '/v1/job-types/:id', ({ userId, params }) => {
  if (!canPolicy(userId)) return fail(403, 'Only HR can change job types.');
  const rows = jobTypes();
  const j = rows.find((x) => x.id === Number(params.id));
  if (!j) return fail(404, 'Job type not found');
  if (j.isDefault)
    return fail(
      409,
      'The default job type cannot be deleted. Make another one the default first.'
    );
  if (jobTypeView(j).people > 0)
    return fail(
      409,
      `${
        jobTypeView(j).people
      } people still have this job type. Move them first.`
    );
  rows.splice(rows.indexOf(j), 1);
  saveJobTypes();
  return ok(null, 'Job type deleted.');
});
