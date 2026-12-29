/**
 * Demo data for overtime: requests in every status and type, job types (monthly limits) and the
 * monthly overtime balances. Everything is invented and relative to today.
 */
import { dayOffset, nowIso, save, table, ymd } from './db';
import { OT_BASE } from './requestIds';
import { notify } from './notify';
import {
  Person,
  departmentById,
  departmentDto,
  people,
  personById
} from './people';
import {
  hourSetDto,
  isWeekend,
  rnd,
  scheduleOf,
  toSec
} from './attendance-data';

// ---------------------------------------------------------------- job types

export type JobType = {
  id: number;
  code: string;
  name: string;
  monthlyLimitHours: number;
  weekendMaxHours: number;
  isDefault: boolean;
};
export const jobTypes = () =>
  table<JobType[]>('ot_job_types', () => [
    {
      id: 1,
      code: 'SW',
      name: 'Software engineer',
      monthlyLimitHours: 40,
      weekendMaxHours: 8,
      isDefault: false
    },
    {
      id: 2,
      code: 'NON_SW',
      name: 'Office staff',
      monthlyLimitHours: 12,
      weekendMaxHours: 5,
      isDefault: true
    }
  ]);
/** Job type changes made in the demo (person id → code); the seed's job type otherwise. */
export const jobTypeOverrides = () =>
  table<Record<string, string>>('ot_job_type_of', () => ({}));
export const jobTypeCodeOf = (p: Person) =>
  jobTypeOverrides()[String(p.id)] ?? p.jobType;
export const jobTypeOf = (p: Person) =>
  jobTypes().find((j) => j.code === jobTypeCodeOf(p)) ||
  jobTypes().find((j) => j.isDefault) ||
  jobTypes()[0];

// ---------------------------------------------------------------- requests

export type OtStatus =
  | 'REQUEST'
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED';
export type OtType = 'WEEK_DAY' | 'WEEKEND' | 'HOLIDAY';
export type Ot = {
  id: number;
  userId: number;
  requestDate: string;
  overtimeDate: string;
  startTime: string; // HH:mm:ss
  endTime: string;
  overTimeType: OtType;
  reason: string;
  status: OtStatus;
  approverIds: number[];
  referrerId: number | null;
  approved: { userId: number; date: string }[];
  rejected: { userId: number; date: string }[];
  createdDate: string;
  lastUpdatedDate: string;
};

/** Approvers for a person: the line manager, then that manager's manager when it is not the CEO. */
export function approversFor(p: Person): number[] {
  const out: number[] = [];
  const m1 = personById(p.managerId ?? -1);
  if (m1) {
    out.push(m1.id);
    const m2 = personById(m1.managerId ?? -1);
    if (m2 && m2.baseRole === 'MANAGER_ADMIN') out.push(m2.id);
  }
  if (!out.length && p.baseRole === 'CEO') out.push(1);
  return out;
}

export const durationText = (start: string, end: string) => {
  const m = Math.max(0, Math.round((toSec(end) - toSec(start)) / 60));
  return `${Math.floor(m / 60)}h ${m % 60}m`;
};
export const minutesOf = (o: Ot) =>
  Math.max(0, Math.round((toSec(o.endTime) - toSec(o.startTime)) / 60));

const REASONS: Record<OtType, string[]> = {
  WEEK_DAY: [
    'Release preparation for the mobile app',
    'Fixing a production issue reported by a client',
    'Month-end closing',
    'Client demo preparation',
    'Database migration window',
    'Finishing the quarterly report'
  ],
  WEEKEND: [
    'Server maintenance window',
    'Trade fair booth setup',
    'Year-end inventory count',
    'Data centre move'
  ],
  HOLIDAY: [
    'On-call support during the public holiday',
    'Urgent client delivery'
  ]
};

/** Nearest weekday / Saturday at or before `offset` days from today. */
function dayAt(offset: number, want: 'weekday' | 'saturday') {
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + offset - i);
    const w = d.getDay();
    if (want === 'saturday' ? w === 6 : w !== 0 && w !== 6) return ymd(d);
  }
  return dayOffset(offset);
}

function seedOvertime(): Ot[] {
  const rows: Ot[] = [];
  let id = 0;
  const add = (
    userId: number,
    offset: number,
    type: OtType,
    status: OtStatus,
    opts: { start?: string; end?: string; reason?: string } = {}
  ) => {
    const p = personById(userId);
    if (!p) return;
    const date = dayAt(offset, type === 'WEEKEND' ? 'saturday' : 'weekday');
    const start =
      opts.start ??
      (type === 'WEEK_DAY'
        ? '17:30:00'
        : type === 'WEEKEND'
        ? '09:00:00'
        : '08:00:00');
    const end =
      opts.end ??
      (type === 'WEEK_DAY'
        ? '19:30:00'
        : type === 'WEEKEND'
        ? '14:00:00'
        : '12:00:00');
    const approverIds = approversFor(p);
    const created =
      Math.min(offset, 0) - 2 - Math.floor(rnd(userId, offset) * 3);
    const decided = ymd(
      new Date(new Date(dayOffset(created)).getTime() + 86400000)
    );
    const approved: Ot['approved'] = [];
    const rejected: Ot['rejected'] = [];
    if (status === 'ACCEPTED')
      approverIds.forEach((a) => approved.push({ userId: a, date: decided }));
    if (status === 'PENDING' && approverIds[0])
      approved.push({ userId: approverIds[0], date: decided });
    if (status === 'REJECTED' && approverIds[0])
      rejected.push({
        userId: approverIds[approverIds.length - 1],
        date: decided
      });
    id += 1;
    rows.push({
      id,
      userId,
      requestDate: dayOffset(created),
      overtimeDate: date,
      startTime: start,
      endTime: end,
      overTimeType: type,
      reason:
        opts.reason ??
        REASONS[type][
          Math.floor(rnd(userId, offset, 3) * REASONS[type].length)
        ],
      status,
      approverIds,
      referrerId: userId === 1 ? 1 : 1,
      approved,
      rejected,
      createdDate: `${dayOffset(created)}T10:${String(10 + (id % 40)).padStart(
        2,
        '0'
      )}:00`,
      lastUpdatedDate:
        status === 'REQUEST'
          ? `${dayOffset(created)}T10:00:00`
          : `${decided}T15:20:00`
    });
  };

  // the demo employee (approved by the manager): every status and type
  add(3, -62, 'WEEK_DAY', 'ACCEPTED');
  add(3, -48, 'WEEKEND', 'ACCEPTED', { start: '09:00:00', end: '15:00:00' });
  add(3, -40, 'WEEK_DAY', 'REJECTED', { reason: 'Code review backlog' });
  add(3, -30, 'WEEK_DAY', 'ACCEPTED', { end: '20:00:00' });
  add(3, -22, 'HOLIDAY', 'ACCEPTED');
  add(3, -15, 'WEEK_DAY', 'CANCELLED');
  add(3, -8, 'WEEK_DAY', 'ACCEPTED');
  add(3, -3, 'WEEKEND', 'ACCEPTED', { start: '08:30:00', end: '12:30:00' });
  add(3, -1, 'WEEK_DAY', 'REQUEST', {
    reason: 'Hotfix for the payment screen'
  });
  add(3, 2, 'WEEK_DAY', 'REQUEST', { start: '17:30:00', end: '20:00:00' });

  // the manager's team: pending requests to review
  add(4, -1, 'WEEK_DAY', 'REQUEST', {
    reason: 'Finishing the new dashboard screens'
  });
  add(5, 0, 'WEEK_DAY', 'REQUEST', {
    start: '17:30:00',
    end: '20:30:00',
    reason: 'Database migration window'
  });
  add(8, 3, 'WEEKEND', 'REQUEST', {
    reason: 'Regression testing before the release'
  });
  add(7, -2, 'WEEK_DAY', 'PENDING', { reason: 'App store submission' });
  add(6, 1, 'WEEK_DAY', 'REQUEST', {
    reason: 'Release preparation for the mobile app'
  });
  // and their history
  add(4, -55, 'WEEK_DAY', 'ACCEPTED');
  add(4, -26, 'WEEKEND', 'REJECTED');
  add(4, -9, 'WEEK_DAY', 'ACCEPTED');
  add(5, -44, 'WEEK_DAY', 'ACCEPTED');
  add(5, -19, 'HOLIDAY', 'ACCEPTED');
  add(5, -6, 'WEEK_DAY', 'CANCELLED');
  add(6, -35, 'WEEKEND', 'ACCEPTED');
  add(6, -12, 'WEEK_DAY', 'ACCEPTED');
  add(7, -38, 'WEEK_DAY', 'ACCEPTED');
  add(7, -16, 'WEEK_DAY', 'REJECTED');
  add(8, -27, 'WEEK_DAY', 'ACCEPTED');
  add(8, -5, 'WEEK_DAY', 'ACCEPTED');

  // the manager's own (approved by the CEO)
  add(2, -33, 'WEEK_DAY', 'ACCEPTED', { reason: 'Client demo preparation' });
  add(2, -10, 'WEEKEND', 'ACCEPTED', {
    start: '09:00:00',
    end: '13:00:00',
    reason: 'Server maintenance window'
  });
  add(2, 1, 'WEEK_DAY', 'REQUEST', {
    reason: 'Sprint planning with the overseas client'
  });

  // other departments
  add(1, -20, 'WEEK_DAY', 'ACCEPTED', { reason: 'Payroll closing' });
  add(1, 0, 'WEEK_DAY', 'REQUEST', {
    reason: 'Year-end performance review forms'
  });
  add(10, -41, 'WEEKEND', 'ACCEPTED', { reason: 'Trade fair booth setup' });
  add(10, -4, 'WEEK_DAY', 'REQUEST', { reason: 'Client proposal deadline' });
  add(11, -24, 'WEEK_DAY', 'ACCEPTED');
  add(11, -7, 'WEEK_DAY', 'REJECTED');
  add(14, -29, 'WEEK_DAY', 'ACCEPTED', {
    reason: 'New-hire onboarding paperwork'
  });
  add(14, -2, 'WEEK_DAY', 'REQUEST', {
    reason: 'Preparing contracts for January starters'
  });
  add(15, -31, 'WEEK_DAY', 'ACCEPTED', { reason: 'Month-end closing' });
  add(15, -1, 'WEEK_DAY', 'ACCEPTED', {
    start: '17:30:00',
    end: '20:00:00',
    reason: 'Month-end closing'
  });
  add(12, -14, 'WEEK_DAY', 'ACCEPTED', {
    reason: 'Budget planning for next year'
  });
  add(9, -18, 'WEEKEND', 'ACCEPTED', { reason: 'Trade fair booth setup' });

  // notifications for what is waiting and what was decided recently
  for (const o of rows) {
    const base = {
      type: o.overTimeType,
      requestId: OT_BASE + o.id,
      startDate: o.overtimeDate,
      endDate: o.overtimeDate,
      duration: durationText(o.startTime, o.endTime)
    };
    const who = personById(o.userId);
    if (o.status === 'REQUEST' || o.status === 'PENDING') {
      const next = o.approverIds.find(
        (a) => !o.approved.some((x) => x.userId === a)
      );
      if (next)
        notify({
          ...base,
          receiverId: next,
          senderId: o.userId,
          title: 'New overtime request',
          content: `${who?.fullName} requested overtime on ${o.overtimeDate} (${base.duration}).`,
          status: 'REQUEST',
          category: 'department',
          createdDate: o.createdDate
        });
    } else if (
      (o.status === 'ACCEPTED' || o.status === 'REJECTED') &&
      o.overtimeDate >= dayOffset(-12)
    ) {
      notify({
        ...base,
        receiverId: o.userId,
        senderId: o.approverIds[o.approverIds.length - 1] ?? 1,
        title:
          o.status === 'ACCEPTED' ? 'Overtime approved' : 'Overtime rejected',
        content: `Your overtime on ${o.overtimeDate} was ${
          o.status === 'ACCEPTED' ? 'approved' : 'rejected'
        }.`,
        status: o.status === 'ACCEPTED' ? 'APPROVED' : 'REJECTED',
        category: 'my-request',
        createdDate: o.lastUpdatedDate,
        isRead: o.overtimeDate < dayOffset(-5)
      });
    }
  }
  return rows;
}

export const overtimes = () => table<Ot[]>('ot_requests', seedOvertime);
export const saveOvertimes = () => save('ot_requests');

// ---------------------------------------------------------------- DTOs

/** The backend's UserDto. */
export function userDto(p: Person | undefined) {
  if (!p) return null;
  const d = departmentById(p.departmentId);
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
    department: departmentDto(d),
    position: p.position,
    jobType: jobTypeCodeOf(p),
    defaultWorkHour: hourSetDto(scheduleOf(p)),
    managerUserDto: null,
    updatedBy: null,
    updatedAd: null,
    availableChecking: 'Y',
    activeStatus: p.activeStatus,
    multiDevices: null
  };
}

export function otDto(o: Ot) {
  const line = (x: { userId: number; date: string }) => ({
    loginId: personById(x.userId)?.loginId ?? '',
    dateTime: x.date
  });
  return {
    id: o.id,
    user: userDto(personById(o.userId)),
    requestDate: o.requestDate,
    overtimeDate: o.overtimeDate,
    startTime: o.startTime,
    endTime: o.endTime,
    overTimeType: o.overTimeType,
    duration: durationText(o.startTime, o.endTime),
    reason: o.reason,
    status: o.status,
    approver: o.approverIds.map((a) => userDto(personById(a))).filter(Boolean),
    referrers: userDto(personById(o.referrerId ?? -1)),
    managerApproved: o.approved.map(line),
    managerRejected: o.rejected.map(line),
    createdDate: o.createdDate,
    lastUpdatedDate: o.lastUpdatedDate
  };
}

/** List payload + pagination, as ApiResponseV2 sends it (pagination next to the payload). */
export function otList(
  items: Ot[],
  page: number,
  size: number,
  message: string
) {
  const s = Math.max(1, size || 20);
  const p = Math.max(0, page || 0);
  const slice = items.slice(p * s, p * s + s);
  const count = (st: OtStatus) => items.filter((o) => o.status === st).length;
  return {
    status: 200,
    data: {
      status: true,
      message,
      payload: {
        data: slice.map(otDto),
        request_count: count('REQUEST'),
        pending_count: count('PENDING'),
        rejected_count: count('REJECTED'),
        accepted_count: count('ACCEPTED'),
        total_count: count('REQUEST') + count('PENDING')
      },
      pagination: {
        last: (p + 1) * s >= items.length,
        first: p === 0,
        size: s,
        empty: slice.length === 0,
        total_pages: Math.ceil(items.length / s),
        current_page: p,
        current_total_elements: slice.length,
        total_elements: items.length
      },
      date: nowIso()
    }
  };
}

// ---------------------------------------------------------------- monthly balances

export type Balance = {
  id: number;
  userId: number;
  year: number;
  month: number;
  jobType: string;
  monthlyLimitHours: number;
};
export const balances = () =>
  table<Balance[]>('ot_balances', () => {
    const out: Balance[] = [];
    let id = 0;
    const now = new Date();
    for (let back = 3; back >= 0; back--) {
      const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
      for (const p of people()) {
        if (p.activeStatus !== 'Y' || p.baseRole === 'CEO') continue;
        const jt = jobTypeOf(p);
        out.push({
          id: ++id,
          userId: p.id,
          year: d.getFullYear(),
          month: d.getMonth() + 1,
          jobType: jt.code,
          monthlyLimitHours: jt.monthlyLimitHours
        });
      }
    }
    return out;
  });
export const saveBalances = () => save('ot_balances');

const hoursText = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)} hours ${m % 60} minutes`;
};
const pad = (n: number) => String(n).padStart(2, '0');
export const monthRange = (year: number, month: number) => {
  const last = new Date(year, month, 0).getDate();
  return [`${year}-${pad(month)}-01`, `${year}-${pad(month)}-${pad(last)}`];
};

export function balanceDto(b: Balance) {
  const p = personById(b.userId);
  const [from, to] = monthRange(b.year, b.month);
  const used = overtimes().filter(
    (o) =>
      o.userId === b.userId &&
      o.status === 'ACCEPTED' &&
      o.overtimeDate >= from &&
      o.overtimeDate <= to
  );
  const minutes = used.reduce((s, o) => s + minutesOf(o), 0);
  const hoursUsed = Math.round((minutes / 60) * 100) / 100;
  const remaining = Math.max(0, b.monthlyLimitHours - hoursUsed);
  return {
    id: b.id,
    userId: b.userId,
    loginId: p?.loginId ?? '',
    jobType: b.jobType,
    year: b.year,
    month: b.month,
    hoursUsed,
    hoursUsedFormatted: `${Math.floor(minutes / 60)} hours ${
      minutes % 60
    } minutes`,
    sessionCount: used.length,
    monthlyLimitHours: b.monthlyLimitHours,
    monthlyLimitHoursFormatted: hoursText(b.monthlyLimitHours),
    remainingHours: Math.round(remaining * 100) / 100,
    remainingHoursFormatted: hoursText(remaining),
    fullName: p?.fullName ?? '',
    departmentName: departmentById(p?.departmentId)?.name ?? '',
    validFrom: from,
    validUntil: to
  };
}

export const otIsWeekend = isWeekend;
