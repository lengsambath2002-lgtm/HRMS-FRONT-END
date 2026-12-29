import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import type { RequestStatus } from '../requests/kinds';

/**
 * Read-only overtime lookups over form_request (form_kind 'OVERTIME'): port of the parts of
 * OverTimeRequestRepository / OvertimeQueryService other modules used. The overtime date is start_date,
 * the duration is `minutes` (fallback: end_time - start_time, like Java's countOTApprovedDuration).
 */

/** Minutes of one overtime row, as SQL (alias fr). */
const minutesSql = (db: Db) =>
  db`coalesce(fr.minutes, (extract(epoch from (fr.end_time - fr.start_time)) / 60)::int, 0)`;

/**
 * countOTApprovedDuration: total minutes of the user's APPROVED overtime with its date in [from, to].
 * `excludeId` leaves one request out (an edited one). Always a number (0 when none).
 */
export async function approvedOvertimeMinutes(
  userId: number,
  from: string,
  to: string,
  db: Db = sql,
  excludeId?: number
): Promise<number> {
  const [r] = await db`
    select coalesce(sum(${minutesSql(db)}), 0)::int as total
    from form_request fr
    where fr.user_id = ${userId} and fr.form_kind = 'OVERTIME' and fr.status = 'APPROVED'
      and fr.start_date between ${from} and ${to}
      ${excludeId != null ? db`and fr.id <> ${excludeId}` : db``}`;
  return Number(r?.total ?? 0);
}

/** countOTApprovedStatus: number of APPROVED overtime requests of the user with their date in [from, to]. */
export async function approvedOvertimeCount(
  userId: number,
  from: string,
  to: string,
  db: Db = sql
): Promise<number> {
  const [r] = await db`
    select count(*)::int as n from form_request fr
    where fr.user_id = ${userId} and fr.form_kind = 'OVERTIME' and fr.status = 'APPROVED'
      and fr.start_date between ${from} and ${to}`;
  return Number(r?.n ?? 0);
}

/** Minutes and count of APPROVED overtime per user of a company in [from, to] (one query, for lists/reports). */
export async function approvedOvertimeTotalsByUser(
  orgId: string,
  from: string,
  to: string,
  db: Db = sql
): Promise<Map<number, { minutes: number; sessions: number }>> {
  const rows = await db`
    select fr.user_id, coalesce(sum(${minutesSql(
      db
    )}), 0)::int as minutes, count(*)::int as sessions
    from form_request fr
    where fr.org_id = ${orgId} and fr.form_kind = 'OVERTIME' and fr.status = 'APPROVED'
      and fr.start_date between ${from} and ${to}
    group by fr.user_id`;
  return new Map(
    rows.map((r) => [
      Number(r.userId),
      { minutes: Number(r.minutes), sessions: Number(r.sessions) }
    ])
  );
}

/** One overtime request with the fields reports need. */
export interface OvertimeRecord {
  id: number;
  userId: number;
  status: RequestStatus;
  overtimeDate: string; // yyyy-MM-dd (start_date)
  startTime: string | null; // HH:mm:ss
  endTime: string | null;
  minutes: number | null;
  overtimeType: 'WEEK_DAY' | 'WEEKEND' | 'HOLIDAY' | null;
  reason: string | null;
  submittedAt: string;
  decidedAt: string | null;
}

function toRecord(r: Record<string, any>): OvertimeRecord {
  let reason: string | null = null;
  try {
    const v = JSON.parse(r.valuesJson ?? '{}');
    reason = v && typeof v.reason === 'string' ? v.reason : null;
  } catch {
    reason = null;
  }
  return {
    id: Number(r.id),
    userId: Number(r.userId),
    status: r.status,
    overtimeDate: r.startDate,
    startTime: r.startTime ?? null,
    endTime: r.endTime ?? null,
    minutes: r.minutes == null ? null : Number(r.minutes),
    overtimeType: r.overtimeType ?? null,
    reason,
    submittedAt: r.submittedAt,
    decidedAt: r.decidedAt ?? null
  };
}

/**
 * Overtime requests of a company with their date in [from, to], newest date first (findAllByOrganizationAndOvertimeDateBetween).
 * `statuses` limits the status (default: all); `userIds` limits the people.
 */
export async function overtimeInRange(
  orgId: string,
  from: string,
  to: string,
  opts: { statuses?: RequestStatus[]; userIds?: number[] } = {},
  db: Db = sql
): Promise<OvertimeRecord[]> {
  if (opts.userIds && opts.userIds.length === 0) return [];
  const rows = await db`
    select fr.id, fr.user_id, fr.status, fr.start_date, fr.start_time, fr.end_time, fr.minutes, fr.overtime_type,
           fr.values_json, fr.submitted_at, fr.decided_at
    from form_request fr
    where fr.org_id = ${orgId} and fr.form_kind = 'OVERTIME'
      and fr.start_date between ${from} and ${to}
      ${
        opts.statuses?.length ? db`and fr.status in ${db(opts.statuses)}` : db``
      }
      ${opts.userIds ? db`and fr.user_id in ${db(opts.userIds)}` : db``}
    order by fr.start_date desc, fr.id desc`;
  return rows.map(toRecord);
}

/** findAllByUserAndRequestDateBetween: one person's overtime requests (any status) in [from, to], newest date first. */
export async function userOvertimeInRange(
  orgId: string,
  userId: number,
  from: string,
  to: string,
  db: Db = sql
): Promise<OvertimeRecord[]> {
  return overtimeInRange(orgId, from, to, { userIds: [userId] }, db);
}

/**
 * OvertimeQueryService.pendingApprovalCount: open overtime requests (PENDING + IN_APPROVAL) with their date in
 * [from, to] the signed-in user has to act on. HR admins: every open request of the company except their own.
 * Others: requests whose current step (lowest undecided level) is theirs. Delegations are not counted here (the
 * request engine's /v1/approvals/counts is the full badge count).
 */
export async function pendingApprovalCount(
  p: Principal,
  from: string,
  to: string,
  db: Db = sql
): Promise<number> {
  if (p.userId == null) return 0;
  if (p.roles.has('HR_ADMIN')) {
    const [r] = await db`
      select count(*)::int as n from form_request fr join users u on u.id = fr.user_id
      where fr.org_id = ${p.orgId} and fr.form_kind = 'OVERTIME' and fr.status in ('PENDING', 'IN_APPROVAL')
        and fr.start_date between ${from} and ${to} and u.active_status = 'Y' and fr.user_id <> ${p.userId}`;
    return Number(r?.n ?? 0);
  }
  const [r] = await db`
    select count(*)::int as n from form_request fr
    join form_request_step s on s.request_id = fr.id and s.approver_id = ${p.userId} and s.decision is null
    where fr.org_id = ${p.orgId} and fr.form_kind = 'OVERTIME' and fr.status in ('PENDING', 'IN_APPROVAL')
      and fr.start_date between ${from} and ${to}
      and s.level = (select min(s2.level) from form_request_step s2 where s2.request_id = fr.id and s2.decision is null)`;
  return Number(r?.n ?? 0);
}
