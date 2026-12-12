/**
 * Demo seed data for leave, public holidays, the company calendar and month working days.
 * Everything is invented; dates are relative to today so the demo always looks current.
 */
import { dateTime, dayOffset, ymd } from './db';
import { ORG_ID, people } from './people';

// ---------- leave types ----------

export type LeaveTypeRow = {
  id: string;
  name: string;
  description: string;
  standardDays: number;
  defaultBalanceDay: number;
  enabled: boolean;
  custom: boolean;
};

export const seedLeaveTypes = (): LeaveTypeRow[] => [
  {
    id: 'ANNUAL_LEAVE',
    name: 'Annual Leave',
    description: 'Annual leave',
    standardDays: 18,
    defaultBalanceDay: 18,
    enabled: true,
    custom: false
  },
  {
    id: 'MATERNITY_LEAVE',
    name: 'Maternity Leave',
    description: '90 days, given when needed (not a yearly balance)',
    standardDays: 0,
    defaultBalanceDay: 0,
    enabled: true,
    custom: false
  },
  {
    id: 'SICK_LEAVE',
    name: 'Sick Leave',
    description: 'Sick leave (3 days or more need a medical certificate)',
    standardDays: 7,
    defaultBalanceDay: 7,
    enabled: true,
    custom: false
  },
  {
    id: 'SPECIAL_LEAVE',
    name: 'Special Leave',
    description:
      'Special leave: marriage, birth of a child, bereavement in the immediate family',
    standardDays: 7,
    defaultBalanceDay: 7,
    enabled: true,
    custom: false
  },
  {
    id: 'WORK_RELATED_LEAVE',
    name: 'Work Related Leave',
    description: 'Training, conferences and other work-related absence',
    standardDays: 0,
    defaultBalanceDay: 0,
    enabled: true,
    custom: false
  }
];

// ---------- public holidays (Cambodia) ----------

export type HolidayRow = {
  id: number;
  name: string;
  day: string;
  date: string;
  orgId: string;
};

/** Cambodian public holidays. Fixed dates every year; lunar ones use their 2026 dates as an approximation. */
const HOLIDAY_TEMPLATE: [string, string][] = [
  ['01-01', "International New Year's Day"],
  ['01-07', 'Victory over Genocide Day'],
  ['03-08', "International Women's Day"],
  ['04-14', 'Khmer New Year'],
  ['04-15', 'Khmer New Year'],
  ['04-16', 'Khmer New Year'],
  ['05-01', 'International Labour Day'],
  ['05-02', 'Visak Bochea Day'],
  ['05-06', 'Royal Ploughing Ceremony'],
  ['05-14', "King's Birthday"],
  ['06-18', "Queen Mother's Birthday"],
  ['09-24', 'Constitution Day'],
  ['10-10', 'Pchum Ben Festival'],
  ['10-11', 'Pchum Ben Festival'],
  ['10-12', 'Pchum Ben Festival'],
  ['10-15', 'Commemoration Day of the late King Father'],
  ['10-29', "King's Coronation Day"],
  ['11-09', 'Independence Day'],
  ['11-23', 'Water Festival'],
  ['11-24', 'Water Festival'],
  ['11-25', 'Water Festival'],
  ['12-29', 'Peace Day']
];

const WEEKDAY = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

export function holidaysFor(year: number, startId: number): HolidayRow[] {
  return HOLIDAY_TEMPLATE.map(([md, name], i) => {
    const date = `${year}-${md}`;
    return {
      id: startId + i,
      name,
      date,
      day: WEEKDAY[new Date(date + 'T00:00:00').getDay()],
      orgId: ORG_ID
    };
  });
}

export const seedHolidays = (): HolidayRow[] => {
  const y = new Date().getFullYear();
  return [
    ...holidaysFor(y - 1, 1),
    ...holidaysFor(y, 101),
    ...holidaysFor(y + 1, 201)
  ];
};

// ---------- leave requests ----------

export type LeaveRow = {
  id: number;
  userId: number;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  startShift: 'MORNING' | 'EVENING';
  endShift: 'MORNING' | 'EVENING';
  reason: string;
  status: 'REQUEST' | 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
  appliedDate: string;
  approverIds: number[];
  referrerId: number | null;
  managerApproved: { loginId: string; dateTime: string }[];
  managerRejected: { loginId: string; dateTime: string }[];
  workDayFraction: number;
  file: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Today + n days, moved forward to a Monday when it falls on a weekend. */
export function weekdayOffset(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return ymd(d);
}

/** `days` working days starting at `start` (inclusive), skipping weekends. */
export function addWorkingDays(start: string, days: number): string {
  const d = new Date(start + 'T00:00:00');
  let left = Math.max(1, Math.ceil(days)) - 1;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left--;
  }
  return ymd(d);
}

type Seed = {
  user: number;
  type: string;
  at: number;
  days: number;
  status: LeaveRow['status'];
  reason: string;
  /** half day: MORNING or EVENING only */
  half?: 'MORNING' | 'EVENING';
  /** a second approver (HR) after the line manager */
  twoLevel?: boolean;
  /** calendar days, not working days (maternity) */
  calendarDays?: boolean;
  file?: string;
};

const SEEDS: Seed[] = [
  // employee (3), approver: manager (2)
  {
    user: 3,
    type: 'ANNUAL_LEAVE',
    at: -120,
    days: 2,
    status: 'ACCEPTED',
    reason: 'Family trip to Kampot'
  },
  {
    user: 3,
    type: 'SICK_LEAVE',
    at: -61,
    days: 1,
    status: 'ACCEPTED',
    reason: 'Fever, visited the clinic'
  },
  {
    user: 3,
    type: 'SPECIAL_LEAVE',
    at: -40,
    days: 1,
    status: 'CANCELLED',
    reason: "Cousin's wedding (date moved)"
  },
  {
    user: 3,
    type: 'ANNUAL_LEAVE',
    at: -25,
    days: 1,
    status: 'REJECTED',
    reason: 'Personal errands'
  },
  {
    user: 3,
    type: 'SICK_LEAVE',
    at: -3,
    days: 1,
    status: 'ACCEPTED',
    reason: 'Dental appointment',
    half: 'MORNING'
  },
  {
    user: 3,
    type: 'ANNUAL_LEAVE',
    at: 6,
    days: 3,
    status: 'REQUEST',
    reason: "Brother's wedding in Siem Reap"
  },
  {
    user: 3,
    type: 'ANNUAL_LEAVE',
    at: 13,
    days: 1,
    status: 'PENDING',
    reason: 'Moving to a new apartment',
    half: 'EVENING',
    twoLevel: true
  },
  // manager's (2) team
  {
    user: 4,
    type: 'ANNUAL_LEAVE',
    at: -80,
    days: 3,
    status: 'ACCEPTED',
    reason: 'Holiday in Kep'
  },
  {
    user: 4,
    type: 'SICK_LEAVE',
    at: -1,
    days: 1,
    status: 'REQUEST',
    reason: 'Flu, resting at home'
  },
  {
    user: 4,
    type: 'ANNUAL_LEAVE',
    at: 3,
    days: 2,
    status: 'REQUEST',
    reason: 'Visiting parents in Battambang'
  },
  {
    user: 5,
    type: 'ANNUAL_LEAVE',
    at: -15,
    days: 2,
    status: 'ACCEPTED',
    reason: 'Long weekend trip'
  },
  {
    user: 5,
    type: 'ANNUAL_LEAVE',
    at: 0,
    days: 1,
    status: 'ACCEPTED',
    reason: 'Bank and government paperwork'
  },
  {
    user: 5,
    type: 'SPECIAL_LEAVE',
    at: 9,
    days: 2,
    status: 'REQUEST',
    reason: 'Wife expecting a baby'
  },
  {
    user: 8,
    type: 'ANNUAL_LEAVE',
    at: -30,
    days: 2,
    status: 'REJECTED',
    reason: 'Short trip (overlaps release week)'
  },
  {
    user: 8,
    type: 'WORK_RELATED_LEAVE',
    at: 2,
    days: 1,
    status: 'REQUEST',
    reason: 'QA automation training course'
  },
  {
    user: 6,
    type: 'ANNUAL_LEAVE',
    at: 20,
    days: 3,
    status: 'REQUEST',
    reason: 'Year-end family holiday'
  },
  {
    user: 6,
    type: 'SICK_LEAVE',
    at: -50,
    days: 1,
    status: 'ACCEPTED',
    reason: 'Migraine'
  },
  {
    user: 7,
    type: 'MATERNITY_LEAVE',
    at: -10,
    days: 90,
    status: 'ACCEPTED',
    reason: 'Maternity leave',
    twoLevel: true,
    calendarDays: true
  },
  // other departments
  {
    user: 2,
    type: 'ANNUAL_LEAVE',
    at: -45,
    days: 2,
    status: 'ACCEPTED',
    reason: 'Wedding anniversary trip'
  },
  {
    user: 2,
    type: 'ANNUAL_LEAVE',
    at: 10,
    days: 2,
    status: 'REQUEST',
    reason: 'Personal time off'
  },
  {
    user: 1,
    type: 'ANNUAL_LEAVE',
    at: -70,
    days: 3,
    status: 'ACCEPTED',
    reason: 'Family holiday'
  },
  {
    user: 1,
    type: 'ANNUAL_LEAVE',
    at: 16,
    days: 1,
    status: 'REQUEST',
    reason: 'Parent-teacher meeting',
    half: 'MORNING'
  },
  {
    user: 9,
    type: 'ANNUAL_LEAVE',
    at: 0,
    days: 2,
    status: 'ACCEPTED',
    reason: 'Trip to Mondulkiri'
  },
  {
    user: 10,
    type: 'ANNUAL_LEAVE',
    at: 4,
    days: 2,
    status: 'REQUEST',
    reason: 'Visiting relatives'
  },
  {
    user: 10,
    type: 'SICK_LEAVE',
    at: -35,
    days: 2,
    status: 'ACCEPTED',
    reason: 'Food poisoning'
  },
  {
    user: 11,
    type: 'SICK_LEAVE',
    at: -2,
    days: 1,
    status: 'ACCEPTED',
    reason: 'Cold and sore throat'
  },
  {
    user: 11,
    type: 'ANNUAL_LEAVE',
    at: 22,
    days: 4,
    status: 'REQUEST',
    reason: 'Year-end trip abroad'
  },
  {
    user: 12,
    type: 'SICK_LEAVE',
    at: -20,
    days: 1,
    status: 'ACCEPTED',
    reason: 'Medical check-up'
  },
  {
    user: 14,
    type: 'ANNUAL_LEAVE',
    at: 7,
    days: 1,
    status: 'REQUEST',
    reason: 'Personal appointment'
  },
  {
    user: 14,
    type: 'SPECIAL_LEAVE',
    at: -95,
    days: 3,
    status: 'ACCEPTED',
    reason: 'Bereavement in the family'
  },
  {
    user: 15,
    type: 'ANNUAL_LEAVE',
    at: -5,
    days: 2,
    status: 'PENDING',
    reason: 'Short family trip',
    twoLevel: true
  },
  {
    user: 15,
    type: 'ANNUAL_LEAVE',
    at: -150,
    days: 1,
    status: 'CANCELLED',
    reason: 'Plans changed'
  }
];

export function seedLeaves(
  fraction: (
    r: Pick<LeaveRow, 'startDate' | 'endDate' | 'startShift' | 'endShift'>
  ) => number
): LeaveRow[] {
  const all = people();
  const byId = (id: number) => all.find((p) => p.id === id);
  return SEEDS.map((s, i) => {
    const p = byId(s.user)!;
    const manager = p.managerId ?? p.id;
    const approverIds = s.twoLevel && manager !== 1 ? [manager, 1] : [manager];
    // start on a working day (not a weekend or public holiday)
    let shift = 0;
    let startDate = weekdayOffset(s.at);
    while (
      shift < 10 &&
      fraction({
        startDate,
        endDate: startDate,
        startShift: 'MORNING',
        endShift: 'EVENING'
      }) === 0
    )
      startDate = weekdayOffset(s.at + ++shift);
    let endDate: string;
    if (s.calendarDays) {
      const d = new Date(startDate + 'T00:00:00');
      d.setDate(d.getDate() + s.days - 1);
      endDate = ymd(d);
    } else endDate = addWorkingDays(startDate, s.days);
    const startShift = s.half ?? 'MORNING';
    const endShift = s.half ?? 'EVENING';
    const applied = Math.min(s.at - 7, -1);
    const decided = Math.min(applied + 1, 0);
    const login = (id: number) => byId(id)?.loginId ?? '';
    const row: LeaveRow = {
      id: i + 1,
      userId: p.id,
      leaveTypeId: s.type,
      startDate,
      endDate,
      startShift,
      endShift,
      reason: s.reason,
      status: s.status,
      appliedDate: dayOffset(applied),
      approverIds,
      referrerId: p.id === 1 ? 13 : 1,
      managerApproved: [],
      managerRejected: [],
      workDayFraction: 0,
      file: s.file ?? null,
      createdAt: dateTime(applied, 9, 10 + (i % 40)),
      updatedAt: dateTime(applied, 9, 10 + (i % 40))
    };
    row.workDayFraction = s.calendarDays ? s.days : fraction(row);
    if (s.status === 'ACCEPTED') {
      row.managerApproved = approverIds.map((a) => ({
        loginId: login(a),
        dateTime: dayOffset(decided)
      }));
      row.updatedAt = dateTime(decided, 10, 30);
    } else if (s.status === 'PENDING') {
      row.managerApproved = [
        { loginId: login(approverIds[0]), dateTime: dayOffset(decided) }
      ];
      row.updatedAt = dateTime(decided, 10, 30);
    } else if (s.status === 'REJECTED') {
      row.managerRejected = [
        { loginId: login(approverIds[0]), dateTime: dayOffset(decided) }
      ];
      row.updatedAt = dateTime(decided, 11, 0);
    } else if (s.status === 'CANCELLED')
      row.updatedAt = dateTime(decided, 8, 45);
    return row;
  });
}

// ---------- company calendar ----------

export type CalendarEventRow = {
  id: number;
  type: 'MEETING' | 'EVENT' | 'HOLIDAY';
  title: string;
  description: string | null;
  location: string | null;
  meetingLink: string | null;
  start: string;
  end: string;
  allDay: boolean;
  everyone: boolean;
  organizerId: number;
  attendeeIds: number[];
  unitIds: number[];
};

const at = (n: number, hh: number, mm = 0) => {
  const day = weekdayOffset(n);
  return `${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(
    2,
    '0'
  )}:00`;
};
const allDay = (first: string, last: string) => {
  const d = new Date(last + 'T00:00:00');
  d.setDate(d.getDate() + 1);
  return {
    start: `${first}T00:00:00`,
    end: `${ymd(d)}T00:00:00`,
    allDay: true
  };
};

export const seedCalendarEvents = (): CalendarEventRow[] => {
  const rows: Omit<CalendarEventRow, 'id'>[] = [];
  // weekly engineering stand-up, a few weeks back and ahead
  for (let w = -3; w <= 4; w++) {
    const d = new Date();
    d.setDate(d.getDate() + w * 7 - ((d.getDay() + 6) % 7)); // that week's Monday
    const day = ymd(d);
    rows.push({
      type: 'MEETING',
      title: 'Engineering weekly sync',
      description: 'Progress, blockers and plans for the week.',
      location: 'Meeting room A',
      meetingLink: 'https://meet.example.com/eng-weekly',
      start: `${day}T09:30:00`,
      end: `${day}T10:00:00`,
      allDay: false,
      everyone: false,
      organizerId: 2,
      attendeeIds: [3, 4, 5, 6, 7, 8],
      unitIds: [2, 5]
    });
  }
  const one = (
    r: Omit<
      CalendarEventRow,
      | 'id'
      | 'description'
      | 'location'
      | 'meetingLink'
      | 'attendeeIds'
      | 'unitIds'
    > &
      Partial<CalendarEventRow>
  ) =>
    rows.push({
      description: null,
      location: null,
      meetingLink: null,
      attendeeIds: [],
      unitIds: [],
      ...r
    });
  one({
    type: 'MEETING',
    title: 'Sprint review and demo',
    description: 'Show what the team finished this sprint.',
    location: 'Meeting room B',
    start: at(2, 14),
    end: at(2, 15, 30),
    allDay: false,
    everyone: false,
    organizerId: 2,
    attendeeIds: [1, 3, 4, 5, 6, 7, 8],
    unitIds: []
  });
  one({
    type: 'MEETING',
    title: '1:1 Dara / Vanna',
    location: 'Small room',
    start: at(1, 16),
    end: at(1, 16, 30),
    allDay: false,
    everyone: false,
    organizerId: 2,
    attendeeIds: [3]
  });
  one({
    type: 'MEETING',
    title: 'Monthly HR update',
    description: 'Policies, new joiners and upcoming events.',
    meetingLink: 'https://meet.example.com/hr-monthly',
    start: at(-6, 15),
    end: at(-6, 16),
    allDay: false,
    everyone: true,
    organizerId: 1
  });
  one({
    type: 'MEETING',
    title: 'Q1 sales pipeline review',
    location: 'Meeting room A',
    start: at(5, 10),
    end: at(5, 11),
    allDay: false,
    everyone: false,
    organizerId: 9,
    attendeeIds: [10, 11, 13],
    unitIds: [3]
  });
  one({
    type: 'MEETING',
    title: 'Budget planning',
    location: 'Finance office',
    start: at(8, 9),
    end: at(8, 11),
    allDay: false,
    everyone: false,
    organizerId: 12,
    attendeeIds: [13, 15, 1]
  });
  one({
    type: 'EVENT',
    title: 'Year-end company party',
    description: 'Dinner, awards and lucky draw. Everyone is welcome.',
    location: 'Riverside restaurant',
    start: at(9, 18),
    end: at(9, 22),
    allDay: false,
    everyone: true,
    organizerId: 1
  });
  one({
    type: 'EVENT',
    title: 'Blood donation drive',
    location: 'Lobby',
    ...allDay(weekdayOffset(-12), weekdayOffset(-12)),
    everyone: true,
    organizerId: 1
  });
  one({
    type: 'EVENT',
    title: 'New joiner orientation',
    location: 'Training room',
    start: at(15, 9),
    end: at(15, 12),
    allDay: false,
    everyone: false,
    organizerId: 14,
    attendeeIds: [1],
    unitIds: [1]
  });
  one({
    type: 'HOLIDAY',
    title: 'Company day off (year-end)',
    description: 'Office closed.',
    ...allDay(weekdayOffset(18), weekdayOffset(18)),
    everyone: true,
    organizerId: 1
  });
  return rows.map((r, i) => ({ ...r, id: i + 1 }));
};
