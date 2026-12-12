/**
 * Demo handlers: leave requests and approvals, leave types and balances, public holidays,
 * the company calendar, month working days and the year summary.
 */
import { Reply, fail, ok, route } from '../core';
import { dayOffset, inRange, nextId, nowIso, save, table, ymd } from '../db';
import {
  CalendarEventRow,
  HolidayRow,
  LeaveRow,
  LeaveTypeRow,
  holidaysFor,
  seedCalendarEvents,
  seedHolidays,
  seedLeaveTypes,
  seedLeaves
} from '../leave-data';
import { notify } from '../notify';
import {
  Person,
  WORK_HOUR,
  departmentById,
  departmentDto,
  departments,
  loginUserDto,
  me,
  people,
  personById,
  personByLogin,
  reportsOf
} from '../people';

// ---------- tables ----------

const leaveTypes = () => table<LeaveTypeRow[]>('leaveTypes', seedLeaveTypes);
const holidays = () => table<HolidayRow[]>('holidays', seedHolidays);
const calendarEvents = () =>
  table<CalendarEventRow[]>('calendarEvents', seedCalendarEvents);
const leaves = () => table<LeaveRow[]>('leaves', seedLeavesWithNotifications);

type BalanceYear = {
  validFrom: string;
  validUntil: string;
  /** userId -> leave type id -> days entitled */
  people: Record<string, Record<string, number>>;
};
const balances = () =>
  table<Record<string, BalanceYear>>('leaveBalances', () => {
    const y = new Date().getFullYear();
    return { [y - 1]: balanceYear(y - 1), [y]: balanceYear(y) };
  });

type MonthDays = {
  id: number;
  year: number;
  month: number;
  workingDays: number;
};
const monthWorkingDays = () =>
  table<MonthDays[]>('monthWorkingDays', () => {
    const y = new Date().getFullYear();
    return Array.from({ length: 12 }, (_, i) => ({
      id: i + 1,
      year: y,
      month: i + 1,
      workingDays: monthWorkdays(y, i + 1)
    }));
  });

// ---------- helpers ----------

const isHr = (p: Person) => p.baseRole === 'HR_ADMIN';
const isTop = (p: Person) => p.baseRole === 'HR_ADMIN' || p.baseRole === 'CEO';
const thisYear = () => new Date().getFullYear();
const SHIFT_NAME: Record<string, string> = {
  MORNING: 'Morning',
  EVENING: 'Afternoon'
};

function defaultEntitlement(p: Person): Record<string, number> {
  const out: Record<string, number> = {};
  leaveTypes().forEach((t) => (out[t.id] = t.defaultBalanceDay));
  if (p.baseRole === 'MANAGER_ADMIN' || p.baseRole === 'CEO')
    out.ANNUAL_LEAVE = (out.ANNUAL_LEAVE ?? 18) + 3;
  if (p.gender === 'FEMALE' && p.id === 7) out.MATERNITY_LEAVE = 90;
  return out;
}

function balanceYear(year: number): BalanceYear {
  const ppl: BalanceYear['people'] = {};
  people().forEach((p) => (ppl[p.id] = defaultEntitlement(p)));
  return {
    validFrom: `${year}-01-01`,
    validUntil: `${year}-12-31`,
    people: ppl
  };
}

const holidaySet = () => new Set(holidays().map((h) => h.date));

/** Working days of a request, minus public holidays and half days (the backend's workDayFraction). */
function fraction(
  r: Pick<LeaveRow, 'startDate' | 'endDate' | 'startShift' | 'endShift'>
): number {
  const hol = holidaySet();
  const work = (s: string) => {
    const d = new Date(s + 'T00:00:00').getDay();
    return d !== 0 && d !== 6 && !hol.has(s);
  };
  let n = 0;
  const d = new Date(r.startDate + 'T00:00:00');
  const e = new Date(r.endDate + 'T00:00:00');
  while (d <= e) {
    if (work(ymd(d))) n++;
    d.setDate(d.getDate() + 1);
  }
  if (r.startDate === r.endDate) {
    if (!work(r.startDate)) return 0;
    return r.startShift === r.endShift ? 0.5 : 1;
  }
  if (work(r.startDate) && r.startShift === 'EVENING') n -= 0.5;
  if (work(r.endDate) && r.endShift === 'MORNING') n -= 0.5;
  return Math.max(0, n);
}

function monthWorkdays(year: number, month: number): number {
  const hol = new Set(seedHolidays().map((h) => h.date));
  let n = 0;
  const d = new Date(year, month - 1, 1);
  while (d.getMonth() === month - 1) {
    const w = d.getDay();
    if (w !== 0 && w !== 6 && !hol.has(ymd(d))) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

const typeName = (id: string) =>
  leaveTypes().find((t) => t.id === id)?.name ??
  id
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

function seedLeavesWithNotifications(): LeaveRow[] {
  const rows = seedLeaves(fraction);
  // tell approvers about open requests, and the requester about decisions on their own requests
  rows.forEach((r) => {
    const p = personById(r.userId);
    if (!p) return;
    const base = {
      type: r.leaveTypeId,
      requestId: r.id,
      startDate: r.startDate,
      endDate: r.endDate,
      duration: days(r.workDayFraction)
    };
    if (r.status === 'REQUEST' || r.status === 'PENDING') {
      const waiting = r.approverIds.find(
        (a) =>
          !r.managerApproved.some((m) => m.loginId === personById(a)?.loginId)
      );
      if (waiting)
        notify({
          ...base,
          receiverId: waiting,
          senderId: p.id,
          title: `${typeName(r.leaveTypeId)} request`,
          content: `${p.fullName} requested ${typeName(
            r.leaveTypeId
          ).toLowerCase()} for ${days(r.workDayFraction)}.`,
          status: 'REQUEST',
          category: 'department',
          createdDate: r.createdAt,
          isRead: false
        });
    } else if (
      (r.status === 'ACCEPTED' || r.status === 'REJECTED') &&
      [2, 3].includes(r.userId)
    ) {
      const approved = r.status === 'ACCEPTED';
      notify({
        ...base,
        receiverId: p.id,
        senderId: r.approverIds[0],
        title: `${typeName(r.leaveTypeId)} ${
          approved ? 'approved' : 'rejected'
        }`,
        content: `Your ${typeName(r.leaveTypeId).toLowerCase()} request was ${
          approved ? 'approved' : 'rejected'
        }.`,
        status: approved ? 'APPROVED' : 'REJECTED',
        category: 'my-request',
        createdDate: r.updatedAt,
        isRead: true
      });
    }
  });
  return rows;
}

/** The backend's UserDto (embedded in leave requests). */
function userDto(p: Person | undefined) {
  if (!p) return null;
  const mgr = personById(p.managerId ?? -1);
  return {
    id: p.id,
    name: p.fullName,
    fullName: p.fullName,
    loginId: p.loginId,
    role: [p.baseRole],
    email: p.email,
    internal_id: p.employeeNo,
    etrDT: p.hiredDate,
    phone: p.phone,
    profilePhoto: p.profilePhoto,
    department: departmentDto(departmentById(p.departmentId)),
    position: p.position,
    jobType: p.jobType,
    defaultWorkHour: WORK_HOUR,
    managerUserDto: {
      userId: p.id,
      userName: p.fullName,
      loginId: p.loginId,
      managers: mgr
        ? [
            {
              managerId: mgr.id,
              managerName: mgr.fullName,
              loginId: mgr.loginId,
              level: 1,
              relationshipType: 'line-manager'
            }
          ]
        : []
    },
    updatedBy: null,
    updatedAd: null,
    availableChecking: 'Y',
    activeStatus: p.activeStatus,
    multiDevices: 'OFF'
  };
}

function leaveDto(r: LeaveRow) {
  const p = personById(r.userId);
  return {
    id: r.id,
    leaveId: r.id,
    user: userDto(p),
    leaveTypeId: r.leaveTypeId,
    leaveTypeName: typeName(r.leaveTypeId),
    startDate: r.startDate,
    endDate: r.endDate,
    reason: r.reason,
    status: r.status,
    appliedDate: r.appliedDate,
    startShift: r.startShift,
    startShiftName: SHIFT_NAME[r.startShift],
    endShift: r.endShift,
    endShiftName: SHIFT_NAME[r.endShift],
    managerApproved: r.managerApproved,
    managerRejected: r.managerRejected,
    workDayFraction: r.workDayFraction,
    file: r.file,
    approver: r.approverIds
      .map((id) => userDto(personById(id)))
      .filter(Boolean),
    referrers: userDto(personById(r.referrerId ?? -1)),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt
  };
}

const overlaps = (
  r: { startDate: string; endDate: string },
  start?: string,
  end?: string
) =>
  (!end || r.startDate <= end.slice(0, 10)) &&
  (!start || r.endDate >= start.slice(0, 10));

/** Paged list with status counts, as ApiResponseV2 (pagination next to the payload). */
function listWithCounts(
  rows: LeaveRow[],
  query: Record<string, string>,
  message: string
): Reply {
  const dir =
    String(query.sortDirection || query.sort || 'DESC').toUpperCase() === 'ASC'
      ? 1
      : -1;
  const sorted = rows
    .slice()
    .sort(
      (a, b) => dir * (a.startDate.localeCompare(b.startDate) || a.id - b.id)
    );
  const page = Math.max(0, Number(query.page) || 0);
  const size = Math.max(1, Number(query.size) || 20);
  const items = sorted.slice(page * size, page * size + size);
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const totalPages = Math.ceil(rows.length / size);
  return {
    status: 200,
    data: {
      status: true,
      message,
      payload: {
        data: items.map(leaveDto),
        request_count: count('REQUEST'),
        pending_count: count('PENDING'),
        rejected_count: count('REJECTED'),
        accepted_count: count('ACCEPTED'),
        total_count: count('REQUEST') + count('PENDING')
      },
      pagination: {
        last: page >= totalPages - 1,
        first: page === 0,
        size,
        empty: items.length === 0,
        total_pages: totalPages,
        current_page: page,
        current_total_elements: items.length,
        total_elements: rows.length
      },
      date: nowIso()
    }
  };
}

/** Leave requests the signed-in user reviews (not their own). */
function reviewable(user: Person): LeaveRow[] {
  const team = new Set(reportsOf(user).map((p) => p.id));
  return leaves().filter(
    (r) =>
      r.userId !== user.id &&
      (team.has(r.userId) || r.approverIds.includes(user.id))
  );
}

const canSee = (user: Person, r: LeaveRow) =>
  r.userId === user.id ||
  isTop(user) ||
  r.approverIds.includes(user.id) ||
  reportsOf(user).some((p) => p.id === r.userId);

/** Days taken per leave type in a period (approved requests). */
function takenFor(
  userId: number,
  from: string,
  until: string
): Record<string, number> {
  const out: Record<string, number> = {};
  leaves()
    .filter(
      (r) =>
        r.userId === userId &&
        r.status === 'ACCEPTED' &&
        overlaps(r, from, until)
    )
    .forEach(
      (r) =>
        (out[r.leaveTypeId] = (out[r.leaveTypeId] ?? 0) + r.workDayFraction)
    );
  return out;
}

function balanceOf(userId: number, year: number) {
  const y = balances()[year];
  const ent = y?.people[userId];
  const taken = y ? takenFor(userId, y.validFrom, y.validUntil) : {};
  const cells: Record<
    string,
    { entitled: number | null; taken: number; available: number | null }
  > = {};
  leaveTypes()
    .filter((t) => t.enabled)
    .forEach((t) => {
      const e = ent ? ent[t.id] ?? t.defaultBalanceDay : null;
      const tk = taken[t.id] ?? 0;
      cells[t.id] = {
        entitled: e,
        taken: tk,
        available: e == null ? null : Math.max(0, e - tk)
      };
    });
  return cells;
}

/** The /summary leaveBalances map (annual_leave_available, sick_leave_taken, ...). */
function summaryBalances(userId: number, year: number) {
  const out: Record<string, number> = { annual_leave_attendance_deduction: 0 };
  const cells = balanceOf(userId, year);
  [
    'ANNUAL_LEAVE',
    'SICK_LEAVE',
    'SPECIAL_LEAVE',
    'MATERNITY_LEAVE',
    'WORK_RELATED_LEAVE'
  ].forEach((id) => {
    const k = id.toLowerCase();
    const c = cells[id] ?? { entitled: 0, taken: 0, available: 0 };
    out[`${k}_entitlement`] = c.entitled ?? 0;
    out[`${k}_taken`] = c.taken;
    out[`${k}_available`] = c.available ?? 0;
  });
  return out;
}

function approversOf(p: Person) {
  const mgr = personById(p.managerId ?? -1);
  return mgr
    ? [
        {
          managerId: mgr.id,
          managerName: mgr.fullName,
          loginId: mgr.loginId,
          level: 1,
          relationshipType: 'line-manager'
        }
      ]
    : [
        {
          managerId: p.id,
          managerName: p.fullName,
          loginId: p.loginId,
          level: 1,
          relationshipType: 'self-top-admin'
        }
      ];
}

const asList = (v: any): string[] =>
  (Array.isArray(v) ? v : String(v ?? '').split(','))
    .map((s: any) => String(s).trim())
    .filter((s: string) => s && s !== 'undefined' && s !== 'null');

const SHIFTS = new Set(['MORNING', 'EVENING']);

/** Validate and normalise a leave request body (create and edit). */
function readRequest(
  user: Person,
  body: any,
  editingId?: number
): { row?: Partial<LeaveRow>; error?: Reply } {
  const leaveTypeId = String(body?.leaveTypeId ?? '');
  const startDate = String(body?.startDate ?? '').slice(0, 10);
  const endDate = String(body?.endDate ?? '').slice(0, 10);
  if (!leaveTypes().some((t) => t.id === leaveTypeId && t.enabled))
    return { error: fail(400, 'Please choose a leave type.') };
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(endDate)
  )
    return { error: fail(400, 'Please choose the start and end dates.') };
  if (endDate < startDate)
    return {
      error: fail(400, 'The end date must be on or after the start date.')
    };
  const startShift = SHIFTS.has(body?.startShift) ? body.startShift : 'MORNING';
  const endShift = SHIFTS.has(body?.endShift) ? body.endShift : 'EVENING';
  const workDayFraction =
    leaveTypeId === 'MATERNITY_LEAVE'
      ? Math.round(
          (new Date(endDate).getTime() - new Date(startDate).getTime()) / 864e5
        ) + 1
      : fraction({ startDate, endDate, startShift, endShift });
  if (workDayFraction <= 0)
    return {
      error: fail(400, 'The selected days are weekends or public holidays.')
    };
  const clash = leaves().find(
    (r) =>
      r.userId === user.id &&
      r.id !== editingId &&
      ['REQUEST', 'PENDING', 'ACCEPTED'].includes(r.status) &&
      overlaps(r, startDate, endDate)
  );
  if (clash)
    return {
      error: fail(
        400,
        `You already have a leave request from ${clash.startDate} to ${clash.endDate}.`
      )
    };
  if (['ANNUAL_LEAVE', 'SICK_LEAVE', 'SPECIAL_LEAVE'].includes(leaveTypeId)) {
    const cell = balanceOf(user.id, Number(startDate.slice(0, 4)))[leaveTypeId];
    // open requests count against the balance too
    const open = leaves()
      .filter(
        (r) =>
          r.userId === user.id &&
          r.id !== editingId &&
          r.leaveTypeId === leaveTypeId &&
          ['REQUEST', 'PENDING'].includes(r.status)
      )
      .reduce((s, r) => s + r.workDayFraction, 0);
    if (cell?.available != null && cell.available - open < workDayFraction)
      return {
        error: fail(
          400,
          `Not enough ${typeName(
            leaveTypeId
          ).toLowerCase()} balance: ${Math.max(
            0,
            cell.available - open
          )} day(s) left.`
        )
      };
  }
  const chosen = asList(body?.approverLoginId)
    .map((l) => personByLogin(l)?.id)
    .filter((id): id is number => !!id);
  const approverIds = chosen.length
    ? chosen
    : approversOf(user).map((a) => a.managerId);
  const ref = personByLogin(asList(body?.referrerLoginIds)[0]);
  return {
    row: {
      leaveTypeId,
      startDate,
      endDate,
      startShift,
      endShift,
      reason: String(body?.reason ?? '').replace(/^undefined$/, ''),
      workDayFraction,
      approverIds,
      referrerId: ref?.id ?? null,
      file: body?.file && body.file !== 'null' ? String(body.file) : null
    }
  };
}

function notifyApprovers(
  r: LeaveRow,
  status: 'REQUEST' | 'CANCELLED',
  ids = r.approverIds
) {
  const p = personById(r.userId);
  if (!p) return;
  ids.forEach((a) => {
    if (a === p.id) return;
    notify({
      receiverId: a,
      senderId: p.id,
      title: `${typeName(r.leaveTypeId)} ${
        status === 'REQUEST' ? 'request' : 'cancelled'
      }`,
      content:
        status === 'REQUEST'
          ? `${p.fullName} requested ${typeName(
              r.leaveTypeId
            ).toLowerCase()} for ${days(r.workDayFraction)}.`
          : `${p.fullName} cancelled a ${typeName(
              r.leaveTypeId
            ).toLowerCase()} request.`,
      type: r.leaveTypeId,
      status,
      requestId: r.id,
      category: 'department',
      startDate: r.startDate,
      endDate: r.endDate,
      duration: days(r.workDayFraction)
    });
  });
}

// ---------- my leave ----------

route('GET', '/leave/leave_types', () =>
  ok(
    leaveTypes()
      .filter((t) => t.enabled)
      .map((t) => ({
        id: t.id,
        name: t.name,
        defaultBalanceDay: t.defaultBalanceDay,
        description: t.description,
        orgId: t.custom ? 'ORG_DEMO0001' : null
      })),
    'Get listLeaveTypes successfully'
  )
);
route('GET', '/leave/work_shifts', () =>
  ok(['MORNING', 'EVENING'], 'Work shifts retrieved successfully')
);

route('GET', '/leave/my_leaves', ({ userId, query }) => {
  const u = me(userId);
  const rows = leaves().filter(
    (r) => r.userId === u.id && overlaps(r, query.startDate, query.endDate)
  );
  return listWithCounts(rows, query, 'Get Leave successfully');
});

route('GET', '/leave/overall', ({ userId }) =>
  ok(
    summaryBalances(me(userId).id, thisYear()),
    'Get Leave status successfully'
  )
);

route('GET', '/leave/get/leave/login_user/:year', ({ userId, params }) => {
  const u = me(userId);
  const y = String(params.year);
  return ok(
    leaves()
      .filter((r) => r.userId === u.id && r.startDate.startsWith(y))
      .map(leaveDto)
  );
});
route('GET', '/leave/get/leave/:leaveTypeId', ({ userId, params }) => {
  const u = me(userId);
  return ok(
    leaves()
      .filter((r) => r.userId === u.id && r.leaveTypeId === params.leaveTypeId)
      .map(leaveDto)
  );
});

route('POST', '/leave/request', ({ userId, body }) => {
  const u = me(userId);
  const { row, error } = readRequest(u, body);
  if (error) return error;
  const rows = leaves();
  const now = nowIso();
  const r: LeaveRow = {
    ...(row as LeaveRow),
    id: nextId(rows),
    userId: u.id,
    status: 'REQUEST',
    appliedDate: dayOffset(0),
    managerApproved: [],
    managerRejected: [],
    createdAt: now,
    updatedAt: now
  };
  // the top of the company approves their own request
  if (r.approverIds.length === 1 && r.approverIds[0] === u.id) {
    r.status = 'ACCEPTED';
    r.managerApproved = [{ loginId: u.loginId, dateTime: dayOffset(0) }];
  }
  rows.push(r);
  save('leaves');
  if (r.status === 'REQUEST') notifyApprovers(r, 'REQUEST', [r.approverIds[0]]);
  return ok(leaveDto(r), 'Request leave successfully');
});

route('GET', '/leave/getLeaveBy/:id', ({ userId, params }) => {
  const r = leaves().find((x) => x.id === Number(params.id));
  if (!r || !canSee(me(userId), r))
    return fail(404, 'Leave request not found.');
  return ok(leaveDto(r), ' Get Request leave by Id successfully');
});

route('POST', '/leave/:id/cancel', ({ userId, params }) => {
  const u = me(userId);
  const r = leaves().find((x) => x.id === Number(params.id));
  if (!r || r.userId !== u.id) return fail(404, 'Leave request not found.');
  if (!['REQUEST', 'PENDING'].includes(r.status))
    return fail(
      400,
      'Only a request that is still waiting for approval can be cancelled.'
    );
  r.status = 'CANCELLED';
  r.updatedAt = nowIso();
  save('leaves');
  notifyApprovers(r, 'CANCELLED');
  return ok(null, 'Leave request cancelled.');
});

route('DELETE', '/leave/delete/leave/:id', ({ userId, params }) => {
  const u = me(userId);
  const rows = leaves();
  const i = rows.findIndex((x) => x.id === Number(params.id));
  if (i < 0 || rows[i].userId !== u.id)
    return fail(404, 'Leave request not found.');
  if (rows[i].status !== 'REQUEST')
    return fail(400, 'Only a request nobody has acted on can be deleted.');
  rows.splice(i, 1);
  save('leaves');
  return ok(null, 'Delete leave successfully');
});

route(
  'PUT',
  '/leave/updateleaveRequest/:id',
  ({ userId, params, query, body }) => {
    const u = me(userId);
    const r = leaves().find((x) => x.id === Number(params.id));
    if (!r || r.userId !== u.id) return fail(404, 'Leave request not found.');
    if (r.status !== 'REQUEST')
      return fail(400, 'Only a request nobody has acted on can be changed.');
    const input = {
      ...(body && typeof body === 'object' ? body : {}),
      ...query
    };
    const { row, error } = readRequest(
      u,
      { ...input, file: input.file ?? r.file },
      r.id
    );
    if (error) return error;
    Object.assign(r, row, { updatedAt: nowIso() });
    save('leaves');
    return ok(leaveDto(r), 'Update leave request successfully');
  }
);

// ---------- team calendar and holidays ----------

route('GET', '/leave/get/all/leave/team/calendar', ({ userId, query }) => {
  const u = me(userId);
  const code = isTop(u)
    ? query.dvsn_CD
    : departmentById(u.departmentId)?.departmentCode;
  const deptIds = code
    ? departments()
        .filter((d) => d.departmentCode === code)
        .map((d) => d.id)
    : null;
  const rows = leaves().filter((r) => {
    if (r.userId === u.id || ['REJECTED', 'CANCELLED'].includes(r.status))
      return false;
    if (
      !overlaps(
        r,
        query.start_date || query.startDate,
        query.end_date || query.endDate
      )
    )
      return false;
    const p = personById(r.userId);
    return !deptIds || (!!p && deptIds.includes(p.departmentId));
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      leaveId: r.id,
      startDate: r.startDate,
      endDate: r.endDate,
      reason: r.reason,
      workDayFraction: r.workDayFraction,
      status: r.status,
      user: userDto(personById(r.userId)),
      startShift: r.startShift,
      endShift: r.endShift,
      leaveTypeId: r.leaveTypeId,
      leaveTypeName: typeName(r.leaveTypeId)
    })),
    '✅ Successfully fetched leave records'
  );
});

route('GET', '/holidays/get/all/holidays', ({ query }) =>
  ok(
    holidays()
      .filter((h) =>
        inRange(
          h.date,
          query.start_date || query.startDate,
          query.end_date || query.endDate
        )
      )
      .sort((a, b) => a.date.localeCompare(b.date)),
    'Get all holidays  successfully'
  )
);
route('GET', '/holidays/initialize', () =>
  ok('Holidays initialized', 'Initialize holidays successfully')
);
route('GET', '/public_holidays/get/all/public_holiday', () =>
  ok(holidays(), 'Get all public holidays successfully')
);
route('POST', '/public_holidays/sync', ({ userId, query }) => {
  if (!isHr(me(userId))) return fail(403, 'Only HR can sync public holidays.');
  const year = Number(query.year) || thisYear();
  const rows = holidays();
  const have = new Set(rows.map((h) => h.date));
  let id = nextId(rows);
  const added = holidaysFor(year, 0)
    .filter((h) => !have.has(h.date))
    .map((h) => ({ ...h, id: id++ }));
  rows.push(...added);
  save('holidays');
  return ok(
    rows.filter((h) => h.date.startsWith(String(year))),
    added.length
      ? `Synced ${added.length} public holidays for ${year}.`
      : `Public holidays for ${year} are up to date.`
  );
});

// ---------- company calendar ----------

const mini = (p?: Person) =>
  p ? { id: p.id, name: p.fullName, photo: p.profilePhoto } : null;

function eventDto(e: CalendarEventRow, u: Person) {
  const unitPeople = (ids: number[]) => {
    const all = new Set<number>();
    ids.forEach((id) =>
      departments().forEach(
        (d) => (d.id === id || d.parentId === id) && all.add(d.id)
      )
    );
    return all;
  };
  const invited =
    e.everyone ||
    e.attendeeIds.includes(u.id) ||
    unitPeople(e.unitIds).has(u.departmentId);
  return {
    id: e.id,
    type: e.type,
    title: e.title,
    description: e.description,
    location: e.location,
    meetingLink: e.meetingLink,
    start: e.start,
    end: e.end,
    allDay: e.allDay,
    everyone: e.everyone,
    organizer: mini(personById(e.organizerId)),
    attendees: e.attendeeIds.map((id) => mini(personById(id))).filter(Boolean),
    units: e.unitIds
      .map((id) => departmentById(id))
      .filter(Boolean)
      .map((d) => ({ id: d!.id, name: d!.name, type: d!.unitType })),
    mine: e.organizerId === u.id,
    invited,
    canEdit: e.organizerId === u.id || isHr(u)
  };
}

const visibleEvent = (e: CalendarEventRow, u: Person) =>
  e.organizerId === u.id || eventDto(e, u).invited;

function readEvent(
  u: Person,
  body: any
): { row?: Omit<CalendarEventRow, 'id' | 'organizerId'>; error?: Reply } {
  const type = ['MEETING', 'EVENT', 'HOLIDAY'].includes(body?.type)
    ? body.type
    : 'MEETING';
  if (type !== 'MEETING' && !isHr(u))
    return { error: fail(403, 'Only HR can add company events and holidays.') };
  const title = String(body?.title ?? '').trim();
  if (!title) return { error: fail(400, 'Please enter a title.') };
  const allDay = !!body?.allDay || type === 'HOLIDAY';
  let start = String(body?.start ?? '');
  let end = String(body?.end ?? start);
  if (!/^\d{4}-\d{2}-\d{2}/.test(start))
    return { error: fail(400, 'Please choose a date.') };
  if (allDay) {
    const last = new Date(end.slice(0, 10) + 'T00:00:00');
    last.setDate(last.getDate() + 1);
    start = `${start.slice(0, 10)}T00:00:00`;
    end = `${ymd(last)}T00:00:00`;
  } else {
    start = start.length === 16 ? start + ':00' : start;
    end = end.length === 16 ? end + ':00' : end;
    if (end <= start)
      return { error: fail(400, 'The end time must be after the start time.') };
  }
  return {
    row: {
      type,
      title,
      description: body?.description || null,
      location: body?.location || null,
      meetingLink: body?.meetingLink || null,
      start,
      end,
      allDay,
      everyone: type === 'HOLIDAY' ? true : !!body?.everyone,
      attendeeIds: (Array.isArray(body?.attendeeIds) ? body.attendeeIds : [])
        .map(Number)
        .filter(Boolean),
      unitIds: (Array.isArray(body?.unitIds) ? body.unitIds : [])
        .map(Number)
        .filter(Boolean)
    }
  };
}

route('GET', '/v1/calendar/events', ({ userId, query }) => {
  const u = me(userId);
  const from = query.from || '0000';
  const to = query.to || '9999';
  return calendarEvents()
    .filter(
      (e) =>
        e.start.slice(0, 10) < to &&
        e.end.slice(0, 10) >= from.slice(0, 10) &&
        visibleEvent(e, u)
    )
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((e) => eventDto(e, u));
});
route('GET', '/v1/calendar/events/:id', ({ userId, params }) => {
  const u = me(userId);
  const e = calendarEvents().find((x) => x.id === Number(params.id));
  return e && visibleEvent(e, u)
    ? eventDto(e, u)
    : fail(404, 'Event not found.');
});
route('POST', '/v1/calendar/events', ({ userId, body }) => {
  const u = me(userId);
  const { row, error } = readEvent(u, body);
  if (error) return error;
  const rows = calendarEvents();
  const e: CalendarEventRow = { ...row!, id: nextId(rows), organizerId: u.id };
  rows.push(e);
  save('calendarEvents');
  e.attendeeIds
    .filter((id) => id !== u.id)
    .forEach((id) =>
      notify({
        receiverId: id,
        senderId: u.id,
        title: e.title,
        content: `${u.fullName} invited you to ${e.title} on ${e.start.slice(
          0,
          10
        )}.`,
        type: e.type,
        status: 'REMINDER',
        requestId: null,
        category: 'general',
        startDate: e.start.slice(0, 10),
        endDate: e.end.slice(0, 10),
        duration: null
      })
    );
  return ok(eventDto(e, u), 'Saved.');
});
route('PUT', '/v1/calendar/events/:id', ({ userId, params, body }) => {
  const u = me(userId);
  const e = calendarEvents().find((x) => x.id === Number(params.id));
  if (!e) return fail(404, 'Event not found.');
  if (e.organizerId !== u.id && !isHr(u))
    return fail(403, 'Only the organizer can change this event.');
  const { row, error } = readEvent(u, body);
  if (error) return error;
  Object.assign(e, row);
  save('calendarEvents');
  return ok(eventDto(e, u), 'Saved.');
});
route('DELETE', '/v1/calendar/events/:id', ({ userId, params }) => {
  const u = me(userId);
  const rows = calendarEvents();
  const i = rows.findIndex((x) => x.id === Number(params.id));
  if (i < 0) return fail(404, 'Event not found.');
  if (rows[i].organizerId !== u.id && !isHr(u))
    return fail(403, 'Only the organizer can delete this event.');
  rows.splice(i, 1);
  save('calendarEvents');
  return ok(null, 'Deleted.');
});
route('GET', '/v1/calendar/directory', ({ userId }) => ({
  people: people()
    .filter((p) => p.activeStatus === 'Y')
    .map((p) => ({
      id: p.id,
      name: p.fullName,
      photo: p.profilePhoto,
      position: p.position,
      unitName: departmentById(p.departmentId)?.name ?? null
    })),
  units: departments().map((d) => ({
    id: d.id,
    name: d.name,
    type: d.unitType,
    parentId: d.parentId
  })),
  canManage: isHr(me(userId))
}));

// ---------- review and approve (managers, HR) ----------

const reviewList = ({ userId, query }: any) => {
  const u = me(userId);
  const code = query.dvsn_CD;
  const deptIds = code
    ? departments()
        .filter(
          (d) =>
            d.departmentCode === code ||
            departmentById(d.parentId)?.departmentCode === code
        )
        .map((d) => d.id)
    : null;
  const rows = reviewable(u).filter((r) => {
    if (!overlaps(r, query.startDate, query.endDate)) return false;
    const p = personById(r.userId);
    return !deptIds || (!!p && deptIds.includes(p.departmentId));
  });
  return listWithCounts(rows, query, 'Get all Leave Request successfully');
};
route('GET', '/new/manager/admin/leave/getAllLeaveRequest', reviewList);
route('GET', '/manager/admin/leave/getAllLeaveRequest', ({ userId }) =>
  ok(reviewable(me(userId)).map(leaveDto), 'Get all Leave Request successfully')
);

route(
  'GET',
  '/admin/leave/leaveRequestById/:leaveId/:userId',
  ({ userId, params }) => {
    const r = leaves().find((x) => x.id === Number(params.leaveId));
    if (!r || !canSee(me(userId), r))
      return fail(404, 'Leave request not found.');
    return ok(leaveDto(r), 'Get leave request successfully');
  }
);

route('DELETE', '/new/manager/admin/leave/:leaveId', ({ userId, params }) => {
  if (!isHr(me(userId))) return fail(403, 'Only HR can delete leave requests.');
  const rows = leaves();
  const i = rows.findIndex((x) => x.id === Number(params.leaveId));
  if (i < 0) return fail(404, 'Leave request not found.');
  rows.splice(i, 1);
  save('leaves');
  return ok(null, 'Leave request deleted.');
});

const decide = ({ userId, params, query }: any): Reply => {
  const u = me(userId);
  const status = String(params.status || query.leaveStatus || '').toUpperCase();
  if (!['ACCEPTED', 'REJECTED', 'APPROVED'].includes(status))
    return fail(400, 'Unknown status.');
  const accept = status !== 'REJECTED';
  const ids = String(params.ids).split(',').map(Number).filter(Boolean);
  const rows = leaves().filter((r) => ids.includes(r.id));
  if (!rows.length) return fail(404, 'Leave request not found.');
  for (const r of rows) {
    if (r.userId === u.id)
      return fail(403, 'You cannot approve your own request.');
    if (!isTop(u) && !r.approverIds.includes(u.id))
      return fail(403, 'You are not an approver of this request.');
    if (!['REQUEST', 'PENDING'].includes(r.status))
      return fail(400, `This request was already ${r.status.toLowerCase()}.`);
    if (!isTop(u) && r.managerApproved.some((m) => m.loginId === u.loginId))
      return fail(
        400,
        'You already approved this request. It is waiting for the next approver.'
      );
  }
  const today = dayOffset(0);
  rows.forEach((r) => {
    const p = personById(r.userId);
    if (accept) {
      if (!r.managerApproved.some((m) => m.loginId === u.loginId))
        r.managerApproved.push({ loginId: u.loginId, dateTime: today });
      const done = r.approverIds.every((a) =>
        r.managerApproved.some((m) => m.loginId === personById(a)?.loginId)
      );
      r.status = done || isTop(u) ? 'ACCEPTED' : 'PENDING';
      if (r.status === 'PENDING') {
        const next = r.approverIds.find(
          (a) =>
            !r.managerApproved.some((m) => m.loginId === personById(a)?.loginId)
        );
        if (next) notifyApprovers(r, 'REQUEST', [next]);
      }
    } else {
      r.managerRejected.push({ loginId: u.loginId, dateTime: today });
      r.status = 'REJECTED';
    }
    r.updatedAt = nowIso();
    if (p && r.status !== 'PENDING')
      notify({
        receiverId: p.id,
        senderId: u.id,
        title: `${typeName(r.leaveTypeId)} ${accept ? 'approved' : 'rejected'}`,
        content: `${u.fullName} ${
          accept ? 'approved' : 'rejected'
        } your ${typeName(r.leaveTypeId).toLowerCase()} request (${days(
          r.workDayFraction
        )}).`,
        type: r.leaveTypeId,
        status: accept ? 'APPROVED' : 'REJECTED',
        requestId: r.id,
        category: 'my-request',
        startDate: r.startDate,
        endDate: r.endDate,
        duration: days(r.workDayFraction)
      });
  });
  save('leaves');
  return ok(
    accept ? 'Leave approved' : 'Leave rejected',
    `Update leave status successfully`
  );
};
route('PUT', '/manager/admin/leave/updateLeave/status/:ids', decide);
route('PUT', '/manager/admin/leave/updateLeave/:ids/:status', decide);

// ---------- approvers ----------

route('GET', '/summary/getManagerApprover', ({ userId }) => {
  const u = me(userId);
  const ref = personById(u.id === 1 ? 13 : 1)!;
  return ok(
    {
      userId: u.id,
      userName: u.fullName,
      loginId: u.loginId,
      managers: approversOf(u),
      approverRemark: 'This User are able to approve your request',
      referrerLoginId: loginUserDto(ref),
      reffererRemark: 'This User is able to see your request'
    },
    'Get user with manager successfully'
  );
});

route('GET', '/admin/manage-user/findAlluserManager', () =>
  ok(
    people()
      .filter((p) => p.managerId)
      .map((p, i) => ({
        id: i + 1,
        user: userDto(p),
        relationshipType: 'line-manager',
        managerLevel: 1,
        manager: userDto(personById(p.managerId)),
        enabled: true,
        hasDeviceRequest: false
      })),
    'Get all user manager successfully'
  )
);

route('GET', '/summary/positions', () =>
  ok(
    Array.from(new Set(people().map((p) => p.position))).sort(),
    'Get all positions successfully'
  )
);

// ---------- year summary ----------

route('GET', '/summary', ({ userId, query }) => {
  const u = me(userId);
  const year = Number(query.year) || thisYear();
  const end = year === thisYear() ? dayOffset(0) : `${year}-12-31`;
  let worked = 0;
  const d = new Date(`${year}-01-01T00:00:00`);
  const hol = holidaySet();
  while (ymd(d) <= end && d.getFullYear() === year) {
    const w = d.getDay();
    if (w !== 0 && w !== 6 && !hol.has(ymd(d))) worked++;
    d.setDate(d.getDate() + 1);
  }
  const taken = Object.values(takenFor(u.id, `${year}-01-01`, end)).reduce(
    (s, n) => s + n,
    0
  );
  return ok(
    {
      attendanceCount: Math.max(0, Math.round(worked - taken)),
      leaveBalances: summaryBalances(u.id, year)
    },
    'Get user summary successfully'
  );
});

// ---------- leave types (company settings) ----------

const adminTypes = () => leaveTypes().map((t) => ({ ...t }));
route('GET', '/admin/leave-types', () => adminTypes());
route('PUT', '/admin/leave-types/:id', ({ userId, params, body }) => {
  if (!isHr(me(userId))) return fail(403, 'Only HR can change leave types.');
  const t = leaveTypes().find((x) => x.id === params.id);
  if (!t) return fail(404, 'Leave type not found.');
  if (body?.defaultBalanceDay != null)
    t.defaultBalanceDay = Math.max(0, Number(body.defaultBalanceDay) || 0);
  if (body?.enabled != null) t.enabled = !!body.enabled;
  if (t.custom && body?.name) t.name = String(body.name).trim();
  if (t.custom && body?.description != null)
    t.description = String(body.description);
  save('leaveTypes');
  return ok(adminTypes(), 'Saved.');
});
route('POST', '/admin/leave-types', ({ userId, body }) => {
  if (!isHr(me(userId))) return fail(403, 'Only HR can add leave types.');
  const name = String(body?.name ?? '').trim();
  if (!name) return fail(400, 'Please enter a name.');
  const id =
    name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '') + (/LEAVE$/i.test(name) ? '' : '_LEAVE');
  if (leaveTypes().some((t) => t.id === id))
    return fail(400, 'A leave type with this name already exists.');
  const days = Math.max(0, Number(body?.defaultBalanceDay) || 0);
  leaveTypes().push({
    id,
    name,
    description: String(body?.description ?? ''),
    standardDays: days,
    defaultBalanceDay: days,
    enabled: true,
    custom: true
  });
  save('leaveTypes');
  return ok(adminTypes(), 'Added.');
});
route('DELETE', '/admin/leave-types/:id', ({ userId, params }) => {
  if (!isHr(me(userId))) return fail(403, 'Only HR can delete leave types.');
  const rows = leaveTypes();
  const i = rows.findIndex((x) => x.id === params.id);
  if (i < 0) return fail(404, 'Leave type not found.');
  if (!rows[i].custom)
    return fail(400, 'Standard leave types can be turned off but not deleted.');
  if (leaves().some((r) => r.leaveTypeId === params.id))
    return fail(
      400,
      'This leave type is used by leave requests. Turn it off instead.'
    );
  rows.splice(i, 1);
  save('leaveTypes');
  return ok(adminTypes(), 'Deleted.');
});

// ---------- balances and entitlements ----------

const scopeOf = (u: Person) =>
  (isTop(u) ? people() : [u, ...reportsOf(u)]).filter(
    (p) => p.activeStatus === 'Y'
  );

route('GET', '/v1/leave-ops/balances', ({ userId, query }) => {
  const u = me(userId);
  const year = Number(query.year) || thisYear();
  const y = balances()[year];
  const types = leaveTypes()
    .filter((t) => t.enabled)
    .map((t) => ({ id: t.id, name: t.name }));
  const list = scopeOf(u)
    .slice()
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
  return {
    year,
    types,
    people: list.map((p) => {
      const d = departmentById(p.departmentId);
      return {
        id: p.id,
        name: p.fullName,
        loginId: p.loginId,
        employeeNo: p.employeeNo,
        photo: p.profilePhoto,
        position: p.position,
        unitName: d?.name ?? null,
        unitCode: d?.departmentCode ?? null,
        hiredDate: p.hiredDate,
        balances: balanceOf(p.id, year)
      };
    }),
    started: !!y,
    validFrom: y?.validFrom ?? `${year}-01-01`,
    validUntil: y?.validUntil ?? `${year}-12-31`,
    missing: y ? list.filter((p) => !y.people[p.id]).map((p) => p.fullName) : []
  };
});

route('GET', '/subordinate/get/leave_balance_detail', ({ userId, query }) => {
  const u = me(userId);
  const year =
    Number(String(query.filter_date || '').slice(0, 4)) || thisYear();
  const code = query.dvsn_CD;
  const list = scopeOf(u).filter(
    (p) => !code || departmentById(p.departmentId)?.departmentCode === code
  );
  const rows = list.map((p) => ({
    userId: p.id,
    subordinateName: p.fullName,
    internalId: p.employeeNo,
    position: p.position,
    hiredDate: p.hiredDate,
    leaveBalanceSummary: Object.entries(balanceOf(p.id, year)).map(
      ([id, c]) => ({
        leave_type_id: id,
        entitle: c.entitled ?? 0,
        taken: c.taken,
        available: c.available ?? 0,
        ...(id === 'ANNUAL_LEAVE' ? { attendanceDeduction: 0 } : {})
      })
    )
  }));
  return balances()[year]
    ? ok(rows, 'Get leave balance detail successfully')
    : ok([], 'No leave balance for this year');
});
route(
  'GET',
  '/admin/leave_balance/get/leave_balance_detail',
  ({ userId, query }) => {
    const u = me(userId);
    const year =
      Number(String(query.filter_date || '').slice(0, 4)) || thisYear();
    return ok(
      scopeOf(u).map((p) => ({
        userId: p.id,
        subordinateName: p.fullName,
        internalId: p.employeeNo,
        position: p.position,
        hiredDate: p.hiredDate,
        leaveBalanceSummary: Object.entries(balanceOf(p.id, year)).map(
          ([id, c]) => ({
            leave_type_id: id,
            entitle: c.entitled ?? 0,
            taken: c.taken,
            available: c.available ?? 0
          })
        )
      }))
    );
  }
);

const availableMap = (userId: number) => {
  const s = summaryBalances(userId, thisYear());
  return {
    annual_leave_available: s.annual_leave_available,
    sick_leave_available: s.sick_leave_available,
    special_leave_available: s.special_leave_available,
    work_related_leave_available: s.work_related_leave_available,
    maternity_leave_available: s.maternity_leave_available
  };
};
route('GET', '/admin/leave_balance/get/all/leave_balance', () =>
  ok(
    people().map((p) => ({
      id: p.id,
      user: userDto(p),
      leaveType: availableMap(p.id)
    }))
  )
);
route('GET', '/admin/leave_balance/get/leave_balance/:userId', ({ params }) => {
  const p = personById(params.userId);
  if (!p) return fail(404, 'User not found.');
  return ok(
    {
      id: p.id,
      user: loginUserDto(p),
      leaveType: availableMap(p.id),
      managers: approversOf(p)
    },
    'Get leave balance successfully'
  );
});

const requireHr = (userId: string | null) =>
  isHr(me(userId)) ? null : fail(403, 'Only HR can change leave balances.');

/** Set entitlements so that "available" becomes the given numbers (the old annual-leave screens send available days). */
function setAvailable(
  p: Person,
  year: number,
  typeId: string,
  available: number
) {
  const y = (balances()[year] ||= balanceYear(year));
  const ent = (y.people[p.id] ||= defaultEntitlement(p));
  const taken = takenFor(p.id, y.validFrom, y.validUntil)[typeId] ?? 0;
  ent[typeId] = Math.max(0, available + taken);
}

route(
  'PUT',
  '/admin/leave_balance/update/user/:userId/leave_balance',
  ({ userId, params, body }) => {
    const denied = requireHr(userId);
    if (denied) return denied;
    const p = personById(params.userId);
    if (!p) return fail(404, 'User not found.');
    const year = Number(body?.year) || thisYear();
    const y = (balances()[year] ||= balanceYear(year));
    const ent = (y.people[p.id] ||= defaultEntitlement(p));
    Object.entries(body?.leaveTypeBalances || {}).forEach(
      ([id, v]) => (ent[id] = Math.max(0, Number(v) || 0))
    );
    save('leaveBalances');
    return ok(
      { userId: p.id, year, leaveTypeBalances: ent },
      'Leave balance updated successfully'
    );
  }
);

route(
  'POST',
  '/admin/leave_balance/assign/leave_type/:userId',
  ({ userId, params, body }) => {
    const denied = requireHr(userId);
    if (denied) return denied;
    const p = personById(params.userId);
    if (!p) return fail(404, 'User not found.');
    const year = thisYear();
    const y = (balances()[year] ||= balanceYear(year));
    const ent = (y.people[p.id] ||= defaultEntitlement(p));
    Object.entries(body || {}).forEach(
      ([id, v]) => (ent[id] = Math.max(0, Number(v) || 0))
    );
    save('leaveBalances');
    return ok(ent, 'Assign leave type successfully');
  }
);

route(
  'PUT',
  '/admin/leave_balance/update/annual_leave_balance',
  ({ userId, query }) => {
    const denied = requireHr(userId);
    if (denied) return denied;
    // login_id may repeat in the query string; the mock joins repeats with commas
    const ids = asList(query.login_id);
    const value = Number(query.annual_leave_balance) || 0;
    const changed = ids
      .map((l) => personByLogin(l))
      .filter((p): p is Person => !!p)
      .map((p) => {
        setAvailable(p, thisYear(), 'ANNUAL_LEAVE', value);
        return { loginId: p.loginId, annual_leave_balance: value };
      });
    save('leaveBalances');
    return ok(changed, 'Update annual leave balance successfully');
  }
);

route('POST', '/admin/leave_balance/initialize/period', ({ userId, body }) => {
  const denied = requireHr(userId);
  if (denied) return denied;
  const from = String(body?.startDate ?? '').slice(0, 10);
  const until = String(body?.endDate ?? '').slice(0, 10);
  if (!from || !until || until < from)
    return fail(400, 'Please choose a valid period.');
  const year = Number(from.slice(0, 4));
  const y = (balances()[year] ||= {
    validFrom: from,
    validUntil: until,
    people: {}
  });
  y.validFrom = from;
  y.validUntil = until;
  let n = 0;
  people().forEach((p) => {
    if (!y.people[p.id]) {
      y.people[p.id] = defaultEntitlement(p);
      n++;
    }
  });
  save('leaveBalances');
  return ok(n, `Leave balances generated for ${n} people.`);
});

route(
  'POST',
  '/admin/leave_balance/initialize/leave_balance/:year',
  ({ userId, params }) => {
    const denied = requireHr(userId);
    if (denied) return denied;
    const year = Number(params.year) || thisYear();
    const y = (balances()[year] ||= {
      validFrom: `${year}-01-01`,
      validUntil: `${year}-12-31`,
      people: {}
    });
    people().forEach((p) => (y.people[p.id] ||= defaultEntitlement(p)));
    save('leaveBalances');
    return ok(null, `Leave balances for ${year} are ready.`);
  }
);
route('POST', '/admin/leave_balance/initialize/leave_type', () =>
  ok(null, 'Leave types initialized')
);

route(
  'DELETE',
  '/admin/leave_balance/delete/leave_balance',
  ({ userId, query }) => {
    const denied = requireHr(userId);
    if (denied) return denied;
    const year = Number(query.year);
    if (!balances()[year])
      return fail(404, `There are no leave balances for ${year}.`);
    delete balances()[year];
    save('leaveBalances');
    return ok(null, `Leave balances for ${year} deleted.`);
  }
);

// ---------- month working days ----------

const sortMonths = (rows: MonthDays[]) =>
  rows.slice().sort((a, b) => a.year - b.year || a.month - b.month);

function setMonth(
  year: number,
  month: number,
  workingDays: number
): MonthDays | Reply {
  if (!(month >= 1 && month <= 12)) return fail(400, 'Month must be 1-12.');
  if (!(workingDays >= 1 && workingDays <= 31))
    return fail(400, 'Working days must be 1-31.');
  const rows = monthWorkingDays();
  let r = rows.find((x) => x.year === year && x.month === month);
  if (r) r.workingDays = workingDays;
  else rows.push((r = { id: nextId(rows), year, month, workingDays }));
  return r;
}

route('GET', '/admin/month-working-days', () => sortMonths(monthWorkingDays()));
route('GET', '/admin/month-working-days/year/:year', ({ params }) =>
  sortMonths(monthWorkingDays().filter((r) => r.year === Number(params.year)))
);
route(
  'GET',
  '/admin/month-working-days/year/:year/month/:month',
  ({ params }) => {
    const year = Number(params.year);
    const month = Number(params.month);
    return (
      monthWorkingDays().find((r) => r.year === year && r.month === month) ?? {
        id: null,
        year,
        month,
        workingDays: 22
      }
    );
  }
);
route(
  'PUT',
  '/admin/month-working-days/year/:year/month/:month',
  ({ userId, params, query, body }) => {
    const denied = isHr(me(userId))
      ? null
      : fail(403, 'Only HR can change working days.');
    if (denied) return denied;
    const out = setMonth(
      Number(params.year),
      Number(params.month),
      Number(query.workingDays ?? body?.workingDays)
    );
    if ('data' in out) return out;
    save('monthWorkingDays');
    return ok(out, 'Saved.');
  }
);
route('PUT', '/admin/month-working-days/batch', ({ userId, body }) => {
  if (!isHr(me(userId))) return fail(403, 'Only HR can change working days.');
  const year = Number(body?.year);
  const out: MonthDays[] = [];
  for (const m of Array.isArray(body?.months) ? body.months : []) {
    const r = setMonth(year, Number(m?.month), Number(m?.workingDays));
    if ('data' in r) return r;
    out.push(r);
  }
  save('monthWorkingDays');
  return ok(sortMonths(out), 'Saved.');
});
route(
  'DELETE',
  '/admin/month-working-days/year/:year/month/:month',
  ({ userId, params }) => {
    if (!isHr(me(userId))) return fail(403, 'Only HR can change working days.');
    const rows = monthWorkingDays();
    const i = rows.findIndex(
      (r) => r.year === Number(params.year) && r.month === Number(params.month)
    );
    if (i < 0) return fail(404, 'No working days set for this month.');
    rows.splice(i, 1);
    save('monthWorkingDays');
    return ok(null, 'Deleted. The default of 22 days applies.');
  }
);
