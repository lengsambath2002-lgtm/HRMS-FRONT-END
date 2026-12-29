import 'server-only';
import type { Principal } from '../auth';
import { deny } from '../access-policy';
import { permissionsOf } from '../auth';
import { todayLocal } from '../time';
import { requireValid } from '../core/date-ranges';
import { loadCurrentUser } from '../core/user-service';
import { hasRole } from '../core/user-model';
import { myAccess } from '../core/role-service';
import { currentSession } from '../account/local-auth-service';
import { getOvertimeBalanceByMonthYear } from '../overtime/overtime-balance-service';
import { pendingApprovalCount as overtimePendingCount } from '../overtime/overtime-query-service';
import {
  getAllLeavesInTimeframe,
  pendingApprovalCount as leavePendingCount
} from '../leave/leave-query-service';
import { getAttendancePenalty } from '../attendance/attendance-report-service';
import {
  getActiveAnnouncements,
  getAllAnnouncements
} from '../board/announcement-service';
import { myCounts } from '../board/board-service';
import { accountCounts } from '../employee/account-bridge';
import { pendingCount as pendingProfileChanges } from '../employee/profile-service';
import { getUserLogInWithManagersDto } from '../employee/manage-user-service';
import { getSummaryByUser } from './summary-service';
import { loggedInUserJson } from './user-summary-service';
import { branding, checkinStatus, waitingForMe } from './local-reads';

/**
 * Port of summary/service/MeOverviewService: several endpoints answered in one call. Every part calls the same
 * service function as its own endpoint (same payload, same permission rule). A part the caller may not see, or
 * that fails, is null; the rest still comes back. Parts run one after another (each in its own statement, as
 * Spring ran each in its own transaction), so one failure never spoils another part.
 */

export interface BadgeRanges {
  leaveStart: string | null;
  leaveEnd: string | null;
  overtimeStart: string | null;
  overtimeEnd: string | null;
}

export interface HomeParams {
  year: number | null;
  month: number | null;
  monthYear: number | null;
  teamFrom: string | null;
  teamTo: string | null;
  dvsnCd: string | null;
  penaltyFrom: string | null;
  penaltyTo: string | null;
}

/** Parts.part: the value, or null (logged) when it throws. */
async function part<T>(
  name: string,
  f: () => Promise<T> | T
): Promise<T | null> {
  try {
    const v = await f();
    return v === undefined ? null : v;
  } catch (e) {
    console.warn(
      `[me-overview] part "${name}" failed:`,
      e instanceof Error ? e.message : e
    );
    return null;
  }
}

// ------------------------------------------------------------------ badges

/**
 * {pendingSignups, lockedAccounts, pendingProfileChanges, pendingLeave, pendingOvertime, pendingForms,
 * boardUnread, boardToConfirm}. The first three are for HR admins only (null otherwise). pendingLeave /
 * pendingOvertime: open LEAVE / OVERTIME requests in the range waiting for the caller (null when the old
 * /team approval lists would have refused them). pendingForms: other request forms waiting for my decision.
 */
export async function badgeCounts(p: Principal, ranges: BadgeRanges | null) {
  const r: BadgeRanges = ranges ?? {
    leaveStart: null,
    leaveEnd: null,
    overtimeStart: null,
    overtimeEnd: null
  };
  const today = todayLocal();
  const m: Record<string, number | null> = {};
  const hr = await isHrAdmin(p);
  const accounts = hr
    ? await part('pendingSignups/lockedAccounts', () => accountCounts(p))
    : null;
  m.pendingSignups = accounts == null ? null : accounts.pendingSignups ?? null;
  m.lockedAccounts = accounts == null ? null : accounts.lockedAccounts ?? null;
  m.pendingProfileChanges = hr
    ? await part('pendingProfileChanges', () => pendingProfileChanges(p))
    : null;

  // sidebar defaults: leave one month back to one month ahead, overtime one month back to today
  const leaveStart = r.leaveStart ?? plusMonths(today, -1);
  const leaveEnd = r.leaveEnd ?? plusMonths(today, 1);
  const otStart = r.overtimeStart ?? plusMonths(today, -1);
  const otEnd = r.overtimeEnd ?? today;
  m.pendingLeave = await part('pendingLeave', async () =>
    (await allows(p, '/team/leave-requests'))
      ? leavePendingCount(p, leaveStart, leaveEnd)
      : null
  );
  m.pendingOvertime = await part('pendingOvertime', async () => {
    if (!(await allows(p, '/team/overtime-requests'))) return null;
    // OvertimeQueryService.pendingApprovalCount answered null for anyone neither HR admin nor manager
    if (!p.roles.has('HR_ADMIN') && !p.roles.has('MANAGER_ADMIN')) return null;
    return overtimePendingCount(p, otStart, otEnd);
  });
  m.pendingForms = await part('pendingForms', () => waitingForMe(p));
  const board = await part('boardUnread', () => myCounts(p));
  m.boardUnread = board == null ? null : board.unread;
  m.boardToConfirm = board == null ? null : board.toConfirm;
  return m;
}

// ------------------------------------------------------------------ bootstrap

/** What the app shell loads on every page; each field is the payload of the endpoint named in the comment. */
export async function bootstrap(
  p: Principal,
  token: string | null,
  ranges: BadgeRanges | null
) {
  return {
    session: await part('session', () => currentSession(p, token)), // GET /v1/session
    user: await part('user', () => loggedInUserJson(p)), // GET /summary/logInUser
    access: await part('access', () => myAccess(p)), // GET /v1/me/access
    branding: await part('branding', () => branding(p)), // GET /v1/company/branding
    approvers: await part('approvers', () =>
      getUserLogInWithManagersDto(p, 'LEAVE')
    ), // GET /summary/getManagerApprover
    checkinToday: await part('checkinToday', () => checkinStatus(p)), // GET /v1/checkin/me
    badges: await part('badges', () => badgeCounts(p, ranges)) // GET /v1/me/badge-counts
  };
}

// ------------------------------------------------------------------ home

/** The dashboard's data: {summary, overtimeBalance, penalty, checkinToday, announcements, teamLeave}. */
export async function home(p: Principal, hp: HomeParams) {
  const today = todayLocal();
  const thisYear = Number(today.slice(0, 4));
  const year = hp.year ?? thisYear;
  const month = hp.month ?? Number(today.slice(5, 7));
  const balanceYear = hp.monthYear ?? year;
  const penaltyFrom = hp.penaltyFrom ?? `${pad4(year)}-01-01`;
  const penaltyTo = hp.penaltyTo ?? `${pad4(year)}-12-31`;
  const teamFrom = hp.teamFrom ?? today;
  const teamTo = hp.teamTo ?? teamFrom;
  const dvsn = hp.dvsnCd == null ? '' : hp.dvsnCd;
  // checked on the effective ranges (after defaults), so e.g. a lone penaltyFrom far back is refused too (400)
  requireValid(teamFrom, teamTo, 'from', 'to');
  requireValid(penaltyFrom, penaltyTo, 'penaltyFrom', 'penaltyTo');

  return {
    summary: await part('summary', () => getSummaryByUser(p, year)), // GET /summary?year
    overtimeBalance: await part('overtimeBalance', () =>
      getOvertimeBalanceByMonthYear(p, month, balanceYear)
    ), // GET /summary/overtime_balance
    penalty: await part('penalty', () =>
      getAttendancePenalty(p, penaltyFrom, penaltyTo)
    ), // GET /summary/attendance-penalty
    checkinToday: await part('checkinToday', () => checkinStatus(p)), // GET /v1/checkin/me
    announcements: await part(
      'announcements',
      async () =>
        (await hrOnly(p))
          ? getAllAnnouncements(p) // GET /admin/announcements/all (HR admin, not manager)
          : getActiveAnnouncements(p) // GET /summary/announcements/all
    ),
    teamLeave: await part('teamLeave', () =>
      getAllLeavesInTimeframe(p, teamFrom, teamTo, dvsn)
    ) // team leave calendar
  };
}

// ------------------------------------------------------------------ helpers

/** ApiAccess.allows: whether AdminAccessPolicy lets the signed-in user call this path with GET. */
async function allows(p: Principal, path: string): Promise<boolean> {
  const me = await loadCurrentUser(p);
  const roles = new Set(me.roles ?? []);
  return (await deny('/api' + path, roles, () => permissionsOf(p))) == null;
}

async function isHrAdmin(p: Principal): Promise<boolean> {
  try {
    return hasRole(await loadCurrentUser(p), 'HR_ADMIN');
  } catch {
    return false;
  }
}

/** Same rule as the dashboard's announcement widget: HR admins who are not managers see every announcement. */
async function hrOnly(p: Principal): Promise<boolean> {
  try {
    const me = await loadCurrentUser(p);
    return hasRole(me, 'HR_ADMIN') && !hasRole(me, 'MANAGER_ADMIN');
  } catch {
    return false;
  }
}

/** LocalDate.plusMonths: the day is clamped to the target month's length. */
function plusMonths(day: string, months: number): string {
  let y = Number(day.slice(0, 4));
  let m = Number(day.slice(5, 7)) - 1 + months;
  y += Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = Math.min(Number(day.slice(8, 10)), last);
  return `${pad4(y)}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(
    2,
    '0'
  )}`;
}

const pad4 = (y: number) => String(y).padStart(4, '0');
