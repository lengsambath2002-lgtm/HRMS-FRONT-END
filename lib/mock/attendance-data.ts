/**
 * Demo data for attendance, check-in, schedules and the company rules: punches for every person on
 * working days over the last ~10 weeks (on time, late, left early, missed punches, leave days), the
 * check-in setup (methods, work locations, machines) and the day-row / ledger / penalty maths the
 * backend does in SQL. Everything is invented and relative to today.
 */
import { dayOffset, nowIso, save, table, ymd } from './db';
import {
  COMPANY,
  ORG_ID,
  Person,
  departmentById,
  people,
  personById
} from './people';

// ---------------------------------------------------------------- small helpers

const pad = (n: number) => String(n).padStart(2, '0');
/** 'HH:mm' or 'HH:mm:ss' → seconds after midnight. */
export const toSec = (t: string | null | undefined) => {
  if (!t) return 0;
  const [h, m, s] = String(t)
    .split(':')
    .map((x) => Number(x) || 0);
  return h * 3600 + m * 60 + (s || 0);
};
/** seconds → 'HH:mm:ss' */
export const fromSec = (s: number) => {
  const v = Math.max(0, Math.round(s));
  return `${pad(Math.floor(v / 3600))}:${pad(
    Math.floor((v % 3600) / 60)
  )}:${pad(v % 60)}`;
};
export const hhmm = (s: number) => fromSec(s).slice(0, 5);
export const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
export const today = () => ymd(new Date());
/** Deterministic 0..1 from a few numbers, so the seed looks random but is stable. */
export function rnd(...k: number[]) {
  let h = 2166136261;
  for (const n of k) {
    h ^= n + 0x9e3779b9 + (h << 6) + (h >>> 2);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const dayNum = (d: string) => Number(d.replace(/-/g, ''));
export const dow = (d: string) => new Date(d + 'T00:00:00').getDay();
export const isWeekend = (d: string) => [0, 6].includes(dow(d));
const DAYS = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY'
];
/** Every date from start to end, inclusive (YYYY-MM-DD). */
export function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start.slice(0, 10) + 'T00:00:00');
  const e = new Date(end.slice(0, 10) + 'T00:00:00');
  let guard = 0;
  while (d <= e && guard++ < 800) {
    out.push(ymd(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}
export const isManagerish = (p: Person) => p.baseRole !== 'USER';

// ---------------------------------------------------------------- company rules

export const RULE_LIMITS: Record<
  string,
  { default: number; min: number; max: number }
> = {
  'leave.sickMinDays': { default: 3, max: 30, min: 0 },
  'leave.specialMaxDays': { default: 6, max: 60, min: 0 },
  'leave.advanceDays': { default: 0, max: 30, min: 0 },
  'overtime.minHours': { default: 1, max: 4, min: 0.5 },
  'overtime.weekdayNormalMaxHours': { default: 2, max: 2, min: 0 },
  'overtime.weekdayExceptionalMaxHours': { default: 3, max: 3, min: 0 },
  'attendance.duplicateSeconds': { default: 60, max: 600, min: 10 },
  'attendance.gpsAllowanceMeters': { default: 50, max: 200, min: 0 },
  'attendance.remindCheckInMinutes': { default: 10, max: 120, min: 0 },
  'attendance.remindCheckOutMinutes': { default: 15, max: 120, min: 0 },
  'attendance.penaltyMode': { default: 1, max: 2, min: 0 },
  'attendance.lateGraceMinutes': { default: 1, max: 30, min: 0 },
  'attendance.lateMinorCount': { default: 4, max: 31, min: 1 },
  'attendance.lateMinorDays': { default: 0.25, max: 1, min: 0 },
  'attendance.lateMidCount': { default: 2, max: 31, min: 1 },
  'attendance.lateMidDays': { default: 0.5, max: 1, min: 0 },
  'attendance.lateMajorDays': { default: 0.5, max: 1, min: 0 },
  'attendance.missInDays': { default: 0.5, max: 1, min: 0 },
  'attendance.missOutDays': { default: 0.5, max: 1, min: 0 },
  'attendance.missBothDays': { default: 1, max: 1, min: 0 }
};

export type AreaRules = Record<string, any>;
export const rules = () =>
  table<{ leave: AreaRules; overtime: AreaRules; attendance: AreaRules }>(
    'rules',
    () => {
      const out: any = { leave: {}, overtime: {}, attendance: {} };
      Object.entries(RULE_LIMITS).forEach(([k, v]) => {
        const [area, key] = k.split('.');
        out[area][key] = v.default;
      });
      (['leave', 'overtime', 'attendance'] as const).forEach((a) =>
        Object.assign(out[a], { notes: '', updatedAt: null, updatedBy: null })
      );
      return out;
    }
  );
export const rule = (
  area: 'leave' | 'overtime' | 'attendance',
  key: string
): number =>
  Number(rules()[area]?.[key] ?? RULE_LIMITS[`${area}.${key}`]?.default ?? 0);

// ---------------------------------------------------------------- schedules (hour sets)

export type Kind = {
  id: number;
  workType: 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE';
  name: string | null;
};
export type HourSet = {
  id: number;
  startWorkTime: string;
  endWorkTime: string;
  flexMinutes: number;
  workHourSetId: number;
};

export const kinds = () =>
  table<Kind[]>('att_kinds', () => [
    { id: 1, workType: 'FULL_TIME', name: 'Office hours' },
    { id: 2, workType: 'PART_TIME', name: 'Part time' },
    { id: 3, workType: 'FLEXIBLE', name: null }
  ]);
export const hourSets = () =>
  table<HourSet[]>('att_hoursets', () => [
    {
      id: 1,
      startWorkTime: '08:00',
      endWorkTime: '17:00',
      flexMinutes: 15,
      workHourSetId: 1
    },
    {
      id: 2,
      startWorkTime: '09:00',
      endWorkTime: '18:00',
      flexMinutes: 0,
      workHourSetId: 1
    },
    {
      id: 3,
      startWorkTime: '08:00',
      endWorkTime: '12:00',
      flexMinutes: 0,
      workHourSetId: 2
    }
  ]);
export const scheduleMeta = () =>
  table<{
    defaultHourSetId: number | null;
    assigned: Record<string, number | null>;
  }>('att_schedule_of', () => ({
    defaultHourSetId: 1,
    // Malis (sales/marketing) works 09:00–18:00; everyone else the default office hours
    assigned: Object.fromEntries(
      people().map((p) => [String(p.id), p.id === 11 ? 2 : 1])
    )
  }));
export const scheduleIdOf = (p: Person): number | null => {
  const m = scheduleMeta();
  const id = m.assigned[String(p.id)];
  if (id === undefined) return m.defaultHourSetId;
  return id;
};
export const scheduleOf = (p: Person): HourSet => {
  const id = scheduleIdOf(p) ?? scheduleMeta().defaultHourSetId;
  return (
    hourSets().find((h) => h.id === id) ||
    hourSets()[0] || {
      id: 0,
      startWorkTime: '08:00',
      endWorkTime: '17:00',
      flexMinutes: 0,
      workHourSetId: 1
    }
  );
};
export function kindDto(k: Kind | undefined) {
  return k
    ? { id: k.id, workType: k.workType, name: k.name, orgId: ORG_ID }
    : null;
}
export function hourSetDto(h: HourSet | undefined) {
  if (!h) return null;
  return {
    id: h.id,
    startWorkTime: h.startWorkTime,
    endWorkTime: h.endWorkTime,
    flexMinutes: h.flexMinutes,
    orgId: ORG_ID,
    workHourSet: kindDto(kinds().find((k) => k.id === h.workHourSetId))
  };
}

// ---------------------------------------------------------------- check-in setup

export type Loc = {
  id: number;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  radius: number;
  active: boolean;
};
export type Machine = {
  id: number;
  name: string;
  serialNo: string | null;
  locationId: number | null;
  keyPrefix: string;
  active: boolean;
  lastSeenAt: string | null;
  punchCount: number;
};
export const checkinSetup = () =>
  table<{ methods: string[]; locations: Loc[]; machines: Machine[] }>(
    'att_checkin',
    () => ({
      methods: COMPANY.checkInMethods.split(','),
      locations: [
        {
          id: 1,
          name: 'Head Office',
          address: 'Main building, 3rd floor',
          lat: COMPANY.lat,
          lng: COMPANY.lng,
          radius: COMPANY.range,
          active: true
        },
        {
          id: 2,
          name: 'Sales Branch',
          address: 'Riverside branch, ground floor',
          lat: 11.5649,
          lng: 104.9311,
          radius: 100,
          active: true
        }
      ],
      machines: [
        {
          id: 1,
          name: 'Front door scanner',
          serialNo: 'FD-20418',
          locationId: 1,
          keyPrefix: 'mk_7f3a2c',
          active: true,
          lastSeenAt: `${dayOffset(0)}T07:58:12`,
          punchCount: 1284
        },
        {
          id: 2,
          name: 'Branch fingerprint reader',
          serialNo: 'BR-11902',
          locationId: 2,
          keyPrefix: 'mk_c41d9e',
          active: true,
          lastSeenAt: `${dayOffset(-1)}T17:21:40`,
          punchCount: 342
        }
      ]
    })
  );
export const saveCheckin = () => save('att_checkin');

// ---------------------------------------------------------------- punches

export type Scan = {
  userId: number;
  date: string;
  time: string; // HH:mm:ss
  status: 'CHECK_IN' | 'CHECK_OUT';
  source: string; // MOBILE | WEB | QR | MACHINE
  place: string | null;
};
export type DayLeave = {
  userId: number;
  date: string;
  part: 'FULL' | 'AM' | 'PM';
  reason: string;
};

const SEED_DAYS = 75;
export const seedStart = () => dayOffset(-SEED_DAYS);

/** People with a demo sign-in keep an empty "today" for some, so Check in is the next action. */
const NO_PUNCH_TODAY = new Set([2, 3, 8, 15]);
/** Today for a few others, so Team attendance shows late, absent and on-leave people. */
const TODAY_PLAN: Record<number, Plan['kind']> = {
  4: 'leave',
  5: 'late',
  7: 'late',
  10: 'leave',
  11: 'late'
};

type Plan = {
  kind:
    | 'ok'
    | 'late'
    | 'early'
    | 'missOut'
    | 'missIn'
    | 'leave'
    | 'leaveAm'
    | 'off';
  r: number;
};

function planFor(p: Person, d: string): Plan {
  const r = rnd(p.id, dayNum(d));
  const r2 = rnd(dayNum(d), p.id * 7 + 3);
  // a person-specific tendency: some are more often late than others
  const lateBias =
    [
      0, 0.04, 0.02, 0.06, 0.03, 0.08, 0.02, 0.05, 0.03, 0.02, 0.1, 0.04, 0.01,
      0, 0.03, 0.06
    ][p.id] ?? 0.03;
  let acc = 0;
  const pick = (w: number) => (acc += w) > r;
  if (pick(0.025)) return { kind: 'leave', r: r2 };
  if (pick(0.012)) return { kind: 'leaveAm', r: r2 };
  if (pick(0.025)) return { kind: 'missOut', r: r2 };
  if (pick(0.015)) return { kind: 'missIn', r: r2 };
  if (pick(0.06 + lateBias)) return { kind: 'late', r: r2 };
  if (pick(0.05)) return { kind: 'early', r: r2 };
  return { kind: 'ok', r: r2 };
}

const LEAVE_REASONS = [
  'Annual leave',
  'Family matter',
  'Medical appointment',
  'Personal errand',
  'Sick leave'
];

function seedPunches(): { scans: Scan[]; leaves: DayLeave[] } {
  const scans: Scan[] = [];
  const leaves: DayLeave[] = [];
  const t = today();
  const nowS = toSec(nowTime());
  const setup = checkinSetup();
  for (const p of people()) {
    if (p.activeStatus !== 'Y') continue;
    const h = scheduleOf(p);
    const st = toSec(h.startWorkTime);
    const en = toSec(h.endWorkTime);
    const place =
      p.departmentId === 3 && p.id !== 9
        ? setup.locations[1]?.name ?? 'Head Office'
        : setup.locations[0]?.name ?? 'Head Office';
    for (const d of datesBetween(seedStart(), t)) {
      if (isWeekend(d)) continue;
      if (d < p.hiredDate) continue;
      const isToday = d === t;
      if (isToday && NO_PUNCH_TODAY.has(p.id)) continue;
      let plan = planFor(p, d);
      // the demo employee: a recognisable mix in the last weeks
      if (p.id === 3) {
        const back = Math.round(
          (new Date(t).getTime() - new Date(d).getTime()) / 86400000
        );
        const fixed: Record<number, Plan['kind']> = {
          1: 'late',
          4: 'early',
          6: 'ok',
          8: 'missOut',
          11: 'late',
          15: 'leave',
          18: 'late',
          22: 'missIn',
          25: 'late'
        };
        if (fixed[back]) plan = { kind: fixed[back], r: plan.r };
        else if (plan.kind === 'leave' || plan.kind === 'leaveAm')
          plan = { kind: 'ok', r: plan.r };
      }
      if (isToday && TODAY_PLAN[p.id])
        plan = { kind: TODAY_PLAN[p.id], r: plan.r };
      else if (isToday && ['leave', 'leaveAm', 'missIn'].includes(plan.kind))
        plan = { kind: 'ok', r: plan.r };
      const src =
        rnd(p.id, dayNum(d), 11) < 0.55
          ? 'MOBILE'
          : rnd(p.id, dayNum(d), 12) < 0.6
          ? 'MACHINE'
          : 'QR';
      const machineName =
        place === setup.locations[1]?.name
          ? setup.machines[1]?.name
          : setup.machines[0]?.name;
      const add = (sec: number, status: Scan['status']) => {
        if (isToday && sec > nowS) return;
        scans.push({
          userId: p.id,
          date: d,
          time: fromSec(sec),
          status,
          source: src,
          place: src === 'MACHINE' ? machineName ?? place : place
        });
      };
      const r = plan.r;
      const onTimeIn = st - 25 * 60 + Math.floor(r * 34 * 60); // 07:35–08:09
      const normalOut = en + Math.floor(rnd(p.id, dayNum(d), 5) * 50 * 60); // 17:00–17:50
      switch (plan.kind) {
        case 'leave':
          leaves.push({
            userId: p.id,
            date: d,
            part: 'FULL',
            reason: LEAVE_REASONS[Math.floor(r * LEAVE_REASONS.length)]
          });
          break;
        case 'leaveAm':
          leaves.push({
            userId: p.id,
            date: d,
            part: 'AM',
            reason: LEAVE_REASONS[Math.floor(r * LEAVE_REASONS.length)]
          });
          add(st + 5 * 3600 + Math.floor(r * 20 * 60), 'CHECK_IN'); // after lunch
          add(normalOut, 'CHECK_OUT');
          break;
        case 'late': {
          // mostly a few minutes, sometimes a long delay
          const mins =
            r < 0.45
              ? 17 + Math.floor(r * 20)
              : r < 0.8
              ? 25 + Math.floor(r * 40)
              : 75 + Math.floor(r * 60);
          add(
            st + mins * 60 + Math.floor(rnd(p.id, dayNum(d), 9) * 50),
            'CHECK_IN'
          );
          add(normalOut, 'CHECK_OUT');
          break;
        }
        case 'early':
          add(onTimeIn, 'CHECK_IN');
          add(en - (10 + Math.floor(r * 80)) * 60, 'CHECK_OUT');
          break;
        case 'missOut':
          add(onTimeIn, 'CHECK_IN');
          break;
        case 'missIn':
          add(normalOut, 'CHECK_OUT');
          break;
        default:
          add(onTimeIn, 'CHECK_IN');
          // a short trip out and back in now and then
          if (r > 0.93) {
            add(st + 4 * 3600 + 10 * 60, 'CHECK_OUT');
            add(st + 5 * 3600 + 5 * 60, 'CHECK_IN');
          }
          add(normalOut, 'CHECK_OUT');
      }
    }
  }
  // the HR admin and the CEO have already checked in this morning
  for (const id of [1, 13]) {
    const p = personById(id);
    if (!p) continue;
    if (!scans.some((s) => s.userId === id && s.date === t)) {
      const sec = Math.min(toSec('07:52:10') + id * 60, nowS);
      if (sec < nowS)
        scans.push({
          userId: id,
          date: t,
          time: fromSec(sec),
          status: 'CHECK_IN',
          source: 'MOBILE',
          place: setup.locations[0]?.name ?? 'Head Office'
        });
    }
  }
  scans.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { scans, leaves };
}

let seeded: { scans: Scan[]; leaves: DayLeave[] } | null = null;
const seedOnce = () => (seeded ??= seedPunches());
export const scans = () => table<Scan[]>('att_scans', () => seedOnce().scans);
export const dayLeaves = () =>
  table<DayLeave[]>('att_leaves', () => seedOnce().leaves);
export const saveScans = () => save('att_scans');

export type Exception = {
  id: number;
  userId: number;
  startDate: string;
  endDate: string;
  reason: string;
};
export const exceptions = () =>
  table<Exception[]>('att_exceptions', () => [
    {
      id: 1,
      userId: 10,
      startDate: dayOffset(-12),
      endDate: dayOffset(-11),
      reason: 'Client visits in Siem Reap'
    },
    {
      id: 2,
      userId: 7,
      startDate: dayOffset(-30),
      endDate: dayOffset(-28),
      reason: 'Mobile developer training (off-site)'
    },
    {
      id: 3,
      userId: 15,
      startDate: dayOffset(3),
      endDate: dayOffset(4),
      reason: 'Year-end audit at the bank'
    }
  ]);

/** Scans of one person on one day, in order. */
export function scansOf(userId: number, date: string): Scan[] {
  return scans()
    .filter((s) => s.userId === userId && s.date === date)
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** Record a punch like the backend: repeat within the duplicate window, else the opposite of the last one. */
export function recordPunch(
  p: Person,
  source: string,
  place: string | null,
  opts: { forced?: Scan['status']; date?: string; time?: string } = {}
) {
  const date = opts.date || today();
  const time = opts.time || nowTime();
  const mine = scansOf(p.id, date);
  const last = mine[mine.length - 1];
  // same as the server: the app's hold-to-punch button is always meant, so no repeat window for it
  const window =
    source === 'WEB' || source === 'MOBILE'
      ? 0
      : rule('attendance', 'duplicateSeconds');
  if (
    last &&
    Math.abs(toSec(time) - toSec(last.time)) < window &&
    !opts.forced
  ) {
    return { status: last.status, time: last.time, place, duplicate: true };
  }
  const status: Scan['status'] =
    // one check-in a day; every later punch checks out (the last one counts)
    opts.forced ?? (!last ? 'CHECK_IN' : 'CHECK_OUT');
  scans().push({ userId: p.id, date, time, status, source, place });
  saveScans();
  const out: any = {};
  if (status === 'CHECK_IN' && !last) {
    const h = scheduleOf(p);
    const start = toSec(h.startWorkTime) + (h.flexMinutes || 0) * 60;
    const missedAfter = Math.max(start, 12 * 3600);
    if (toSec(time) > missedAfter)
      Object.assign(out, { lateness: 'MISSED', limit: hhmm(missedAfter) });
    else if (toSec(time) > start)
      Object.assign(out, { lateness: 'LATE', limit: hhmm(start) });
  }
  return { ...out, status, time, place, duplicate: false };
}

// ---------------------------------------------------------------- day rows (the backend's SQL, in JS)

export type DayRow = {
  id: number;
  date: string;
  loginId: string;
  internalId: string | null;
  departmentName: string;
  fullName: string;
  profilePhoto: string | null;
  startTime: string;
  endTime: string;
  checkIn: string | null;
  checkOut: string | null;
  lateIn: number;
  missIn: number;
  earlyOut: number;
  missOut: number;
  lateTime: string;
  earlyOutTime: string;
  expDay: string;
  reason: string;
  dayName: 'WEEKDAY' | 'WEEKEND';
  dayOfWeek: string;
  holiday: string;
  /** internal: late minutes / early minutes, for buckets */
  _lateSec: number;
  _earlySec: number;
  _userId: number;
};

export const attendanceId = (userId: number, date: string) =>
  userId * 100000000 + dayNum(date);
export const decodeAttendanceId = (id: number) => {
  const userId = Math.floor(id / 100000000);
  const n = String(id % 100000000);
  return { userId, date: `${n.slice(0, 4)}-${n.slice(4, 6)}-${n.slice(6, 8)}` };
};

export function dayRow(p: Person, d: string): DayRow {
  const h = scheduleOf(p);
  const st0 = toSec(h.startWorkTime);
  const flex = (h.flexMinutes || 0) * 60;
  const st = st0 + flex;
  const list = scansOf(p.id, d);
  const ins = list
    .filter((s) => s.status === 'CHECK_IN')
    .map((s) => toSec(s.time));
  const outs = list
    .filter((s) => s.status === 'CHECK_OUT')
    .map((s) => toSec(s.time));
  const cin = ins.length ? Math.min(...ins) : null;
  const cout = outs.length ? Math.max(...outs) : null;
  const len = toSec(h.endWorkTime) - st0;
  const en =
    flex > 0
      ? Math.min(Math.max(cin ?? st0, st0), st0 + flex) + len
      : toSec(h.endWorkTime);
  const weekend = isWeekend(d);
  const exc = exceptions().find(
    (e) => e.userId === p.id && d >= e.startDate && d <= e.endDate
  );
  const lv = dayLeaves().find((l) => l.userId === p.id && l.date === d);
  const am = !!lv && (lv.part === 'FULL' || lv.part === 'AM');
  const pm = !!lv && (lv.part === 'FULL' || lv.part === 'PM');
  const off = weekend || !!exc;
  const noon = Math.max(12 * 3600, st);
  // today is not over: do not flag what can still happen
  const isToday = d === today();
  const nowS = toSec(nowTime());
  const grace = 60;
  const lateIn =
    cin != null && cin > st + grace && cin <= noon && !off && !am ? 1 : 0;
  const missIn =
    (cin == null || cin > noon) &&
    !off &&
    !am &&
    !(isToday && cin == null && nowS < noon)
      ? 1
      : 0;
  const earlyOut =
    cout != null && cout > 13 * 3600 && cout < en && !off && !pm ? 1 : 0;
  const missOut =
    (cout == null || cout < 13 * 3600) && !off && !pm && !(isToday && nowS < en)
      ? 1
      : 0;
  const lateSec = lateIn ? cin! - st : 0;
  const earlySec = earlyOut ? en - cout! : 0;
  const dept = departmentById(p.departmentId);
  return {
    id: attendanceId(p.id, d),
    date: d,
    loginId: p.loginId,
    internalId: p.employeeNo,
    departmentName: dept?.name ?? '',
    fullName: p.fullName,
    profilePhoto: p.profilePhoto,
    startTime: fromSec(st),
    endTime: fromSec(en),
    checkIn: am || cin == null ? null : fromSec(cin),
    checkOut: pm || cout == null ? null : fromSec(cout),
    lateIn,
    missIn,
    earlyOut,
    missOut,
    lateTime: fromSec(lateSec),
    earlyOutTime: fromSec(earlySec),
    expDay: exc ? `[Exception Day] ${exc.reason}` : '',
    reason: lv
      ? lv.part === 'FULL'
        ? `[Leave Full Day] ${lv.reason}`
        : lv.part === 'AM'
        ? `[Leave AM, Work PM] ${lv.reason}`
        : `[Work AM, Leave PM] ${lv.reason}`
      : '',
    dayName: weekend ? 'WEEKEND' : 'WEEKDAY',
    dayOfWeek: DAYS[dow(d)],
    holiday: '',
    _lateSec: lateSec,
    _earlySec: earlySec,
    _userId: p.id
  };
}

/** Public shape (without the internal fields). */
export const rowDto = (r: DayRow) => {
  const { _lateSec, _earlySec, _userId, ...rest } = r;
  return rest;
};

/** Rows for a person in a date range, newest first; only days the person could have worked (seeded period, hired). */
export function rowsFor(p: Person, start: string, end: string): DayRow[] {
  const t = today();
  const from = [start.slice(0, 10), seedStart(), p.hiredDate].sort().pop()!;
  const to = end.slice(0, 10) < t ? end.slice(0, 10) : t;
  if (from > to) return [];
  return datesBetween(from, to)
    .reverse()
    .map((d) => dayRow(p, d));
}

/** The backend's filter values (comma list): LT15, 15TO60, GT60, MISS_IN, MISS_OUT, MISS_BOTH, plus LATE/EARLY/MISSED. */
export function applyFilter(rows: DayRow[], filter?: string) {
  const f = String(filter || '').toUpperCase();
  if (!f) return rows;
  const m = (r: DayRow) => r._lateSec / 60;
  return rows.filter(
    (r) =>
      (f.includes('LT15') && r.lateIn === 1 && m(r) < 15) ||
      (f.includes('15TO60') && r.lateIn === 1 && m(r) >= 15 && m(r) <= 60) ||
      (f.includes('GT60') && r.lateIn === 1 && m(r) > 60) ||
      (f.includes('MISS_IN') && r.missIn === 1 && r.missOut === 0) ||
      (f.includes('MISS_OUT') && r.missOut === 1 && r.missIn === 0) ||
      (f.includes('MISS_BOTH') && r.missIn === 1 && r.missOut === 1) ||
      (/(^|,)LATE($|,)/.test(f) && r.lateIn === 1) ||
      (/(^|,)EARLY($|,)/.test(f) && r.earlyOut === 1) ||
      (/(^|,)MISSED($|,)/.test(f) && (r.missIn === 1 || r.missOut === 1))
  );
}

/** Days of annual leave counted for lates / missed punches, per the attendance rules (finished days only). */
export function penaltyOf(rows: DayRow[]): number {
  if (rule('attendance', 'penaltyMode') === 0) return 0;
  const t = today();
  const grace = rule('attendance', 'lateGraceMinutes');
  const byMonth = new Map<string, DayRow[]>();
  rows
    .filter((r) => r.date < t && r.dayName === 'WEEKDAY' && !r.expDay)
    .forEach((r) => {
      const k = r.date.slice(0, 7);
      byMonth.set(k, [...(byMonth.get(k) || []), r]);
    });
  let total = 0;
  byMonth.forEach((list) => {
    const lates = list
      .filter((r) => r.lateIn === 1 && r._lateSec / 60 > grace)
      .map((r) => r._lateSec / 60);
    const minor = lates.filter((m) => m < 15).length;
    const mid = lates.filter((m) => m >= 15 && m <= 60).length;
    const major = lates.filter((m) => m > 60).length;
    total +=
      Math.floor(minor / Math.max(1, rule('attendance', 'lateMinorCount'))) *
      rule('attendance', 'lateMinorDays');
    total +=
      Math.floor(mid / Math.max(1, rule('attendance', 'lateMidCount'))) *
      rule('attendance', 'lateMidDays');
    total += major * rule('attendance', 'lateMajorDays');
    list.forEach((r) => {
      if (r.missIn && r.missOut) total += rule('attendance', 'missBothDays');
      else if (r.missIn) total += rule('attendance', 'missInDays');
      else if (r.missOut) total += rule('attendance', 'missOutDays');
    });
  });
  return Math.round(total * 100) / 100;
}

/** The ledger row (totals per person) the team attendance page reads. */
export function ledgerRow(p: Person, start: string, end: string) {
  const rows = rowsFor(p, start, end).filter((r) => r.dayName === 'WEEKDAY');
  const buckets: [string, (m: number) => boolean][] = [
    ['1_5', (m) => m < 5],
    ['5_15', (m) => m >= 5 && m < 15],
    ['15_60', (m) => m >= 15 && m <= 60],
    ['Over_60', (m) => m > 60]
  ];
  const out: Record<string, any> = {
    loginId: p.loginId,
    internalId: p.employeeNo,
    departmentName: departmentById(p.departmentId)?.name ?? '',
    fullName: p.fullName,
    profilePhoto: p.profilePhoto
  };
  for (const [b, test] of buckets) {
    const late = rows.filter((r) => r.lateIn === 1 && test(r._lateSec / 60));
    const early = rows.filter(
      (r) => r.earlyOut === 1 && test(r._earlySec / 60)
    );
    out[`totLateIn${b}`] = late.length;
    out[`totLateTime${b}`] = fromSec(late.reduce((s, r) => s + r._lateSec, 0));
    out[`totEarlyOut${b}`] = early.length;
    out[`totEarlyOutTime${b}`] = fromSec(
      early.reduce((s, r) => s + r._earlySec, 0)
    );
  }
  out.totMissIn = rows.filter((r) => r.missIn === 1).length;
  out.totEarlyOut = rows.filter((r) => r.earlyOut === 1).length;
  out.totMissOut = rows.filter((r) => r.missOut === 1).length;
  out.totEarlyOutTime = fromSec(rows.reduce((s, r) => s + r._earlySec, 0));
  out.totPenalty = penaltyOf(rows);
  return out;
}

export const stamp = () => nowIso();
