import 'server-only';
import { sql, type Db } from '../db';
import { todayLocal } from '../time';
import {
  nums,
  PENALTY_DEDUCT,
  PENALTY_OFF
} from '../core/company-rule-service';
import { flaggedCte, toDouble, toInt } from './attendance-sql';

/**
 * Port of AttendancePenaltyService: days of annual leave counted for late arrivals and missed check-ins /
 * check-outs, following the company's attendance rules (Off / Warn / Deduct). Only finished days from the
 * hire date on count; weekends, public holidays, approved leave (form_request LEAVE) and HR's attendance
 * exceptions never do.
 */

/** AttendancePenaltyProjection (getter names → JSON). */
export interface AttendancePenalty {
  loginId: string;
  userId: number;
  internalId: string | null;
  departmentName: string | null;
  fullName: string | null;
  profilePhoto: string | null;
  year: number | null;
  penalty: number | null;
}

/** PENALTY_OFF, PENALTY_WARN or PENALTY_DEDUCT. */
export async function mode(orgId: string, db: Db = sql): Promise<number> {
  const r = await nums(orgId, db);
  return Math.round(r['attendance.penaltyMode']);
}

/** One employee's counted days per year in the range (empty when the company has turned it off). */
export async function forEmployee(
  orgId: string,
  loginId: string,
  from: string,
  to: string
): Promise<AttendancePenalty[]> {
  if ((await mode(orgId)) === PENALTY_OFF) return [];
  return query(orgId, loginId, from, to);
}

/** Days to take off one employee's annual leave balance for the period: 0 unless the company deducts. */
export async function deduction(
  orgId: string,
  loginId: string | null,
  from: string,
  to: string
): Promise<number> {
  if ((await mode(orgId)) !== PENALTY_DEDUCT || loginId == null) return 0;
  return (await query(orgId, loginId, from, to)).reduce(
    (s, p) => s + (p.penalty ?? 0),
    0
  );
}

/** Days to take off each employee's balance (by users.id) for the period: empty unless the company deducts. */
export async function deductionsByUser(
  orgId: string,
  from: string,
  to: string
): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  if ((await mode(orgId)) !== PENALTY_DEDUCT) return out;
  for (const p of await query(orgId, null, from, to)) {
    if (p.userId != null && p.penalty != null)
      out.set(p.userId, (out.get(p.userId) ?? 0) + p.penalty);
  }
  return out;
}

async function query(
  orgId: string,
  loginId: string | null,
  from: string,
  to: string,
  db: Db = sql
): Promise<AttendancePenalty[]> {
  const r = await nums(orgId, db);
  const rule = (k: string) => r['attendance.' + k];
  const grace = Math.round(rule('lateGraceMinutes'));
  // "today" in the app's zone (Spring used CURRENT_DATE of a server running in Asia/Phnom_Penh)
  const today = todayLocal();
  const rows = await db`
    ${flaggedCte(
      {
        orgId,
        from,
        to,
        graceMinutes: grace,
        where: db`u.active_status = 'Y'
          and (${loginId}::varchar is null or u.login_id = ${loginId}::varchar)
          and a."date" < ${today}::date
          and (u.hired_date is null or a."date" >= u.hired_date)`
      },
      db
    )},
    monthly_counts as (
      select login_id, user_id, internal_id, department_name, full_name, profile_photo, yr, mo,
        sum(case when late_in = 1 and extract(epoch from late_time::interval) / 60 < 15 then 1 else 0 end) as cnt_lt15,
        sum(case when late_in = 1 and extract(epoch from late_time::interval) / 60 >= 15
                  and extract(epoch from late_time::interval) / 60 <= 60 then 1 else 0 end) as cnt_15to60,
        sum(case when late_in = 1 and extract(epoch from late_time::interval) / 60 > 60 then 1 else 0 end) as cnt_gt60,
        sum(case when miss_in = 1 and miss_out = 0 then 1 else 0 end) as cnt_miss_in,
        sum(case when miss_out = 1 and miss_in = 0 then 1 else 0 end) as cnt_miss_out,
        sum(case when miss_in = 1 and miss_out = 1 then 1 else 0 end) as cnt_miss_both
      from flagged
      group by login_id, user_id, internal_id, department_name, full_name, profile_photo, yr, mo
    ),
    monthly_penalty as (
      select login_id, user_id, internal_id, department_name, full_name, profile_photo, yr, mo,
        floor(cnt_lt15 / ${rule('lateMinorCount')}::numeric) * ${rule(
          'lateMinorDays'
        )}::numeric as al_lt15,
        floor(cnt_15to60 / ${rule('lateMidCount')}::numeric) * ${rule(
          'lateMidDays'
        )}::numeric as al_15to60,
        cnt_gt60 * ${rule('lateMajorDays')}::numeric as al_gt60,
        cnt_miss_in * ${rule('missInDays')}::numeric as al_miss_in,
        cnt_miss_out * ${rule('missOutDays')}::numeric as al_miss_out,
        cnt_miss_both * ${rule('missBothDays')}::numeric as al_miss_both
      from monthly_counts
    )
    select login_id, user_id, internal_id, department_name, full_name, profile_photo, yr as year,
           round(sum(al_lt15) + sum(al_15to60) + sum(al_gt60) + sum(al_miss_in) + sum(al_miss_out) + sum(al_miss_both), 2) as penalty
    from monthly_penalty
    group by login_id, user_id, internal_id, department_name, full_name, profile_photo, yr
    order by department_name, internal_id`;
  return rows.map((x) => ({
    loginId: x.loginId,
    userId: x.userId,
    internalId: x.internalId,
    departmentName: x.departmentName,
    fullName: x.fullName,
    profilePhoto: x.profilePhoto,
    year: toInt(x.year),
    penalty: toDouble(x.penalty)
  }));
}
