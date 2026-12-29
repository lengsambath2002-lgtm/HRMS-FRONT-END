import 'server-only';
import { sql, type Db } from '../db';

/**
 * The SQL behind every attendance report (port of the native queries in AttendanceRepository). One day of
 * one person = one row: work hours of the day's hour set (flexible windows applied), first check-in, last
 * check-out, approved leave (morning / afternoon), weekend, public holiday and HR's attendance exceptions,
 * then the late / missed / early flags the reports count.
 *
 * Leave comes from the unified requests (docs/REQUESTS_DESIGN.md): `form_request` rows with
 * form_kind 'LEAVE' and status 'APPROVED' (Spring: leave.status = 'ACCEPTED'), typed columns
 * start_date / end_date / start_shift / end_shift (0 = MORNING, 1 = afternoon) and values_json.reason.
 */

type Fragment = ReturnType<Db>;

/** Approved LEAVE requests of user `u` covering day `a."date"` (aliases of the surrounding query). */
const LEAVE_OF_DAY = (db: Db) => db`
  from form_request l
  where l.user_id = u.id and l.form_kind = 'LEAVE' and l.status = 'APPROVED'
    and a."date" between l.start_date and l.end_date`;

/**
 * is_leave, leave_reason, is_am_leave (check-in not expected), is_pm_leave (check-out not expected),
 * exactly as the Spring queries decided them from the shifts.
 */
export const leaveFlagsSql = (db: Db = sql) => db`
  (case when exists (select 1 ${LEAVE_OF_DAY(
    db
  )}) then 1 else 0 end) as is_leave,
  (select (l.values_json::json ->> 'reason') ${LEAVE_OF_DAY(
    db
  )} order by l.id limit 1) as leave_reason,
  (case when exists (select 1 ${LEAVE_OF_DAY(db)}
      and ((a."date" = l.start_date and l.start_shift = 0 and l.start_date <> l.end_date)
           or (a."date" = l.start_date and l.start_shift = 0 and l.start_date = l.end_date)
           or (a."date" = l.end_date and l.start_date <> l.end_date)
           or (a."date" > l.start_date and a."date" < l.end_date))) then 1 else 0 end) as is_am_leave,
  (case when exists (select 1 ${LEAVE_OF_DAY(db)}
      and ((a."date" = l.start_date and l.start_shift = 0 and l.start_date <> l.end_date)
           or (a."date" = l.start_date and l.start_shift = 1)
           or (a."date" = l.end_date and l.end_shift = 1 and l.start_date <> l.end_date)
           or (a."date" = l.end_date and l.end_shift = 1 and l.start_date = l.end_date)
           or (a."date" > l.start_date and a."date" < l.end_date))) then 1 else 0 end) as is_pm_leave`;

export interface DailyOptions {
  orgId: string;
  from: string;
  to: string;
  /** extra condition over aliases u (users), a (attendances), d (department) */
  where: Fragment;
  /** minutes after the start that still count as on time (reports: 1, penalties: the company rule) */
  graceMinutes: number;
}

/**
 * `with daily as (...), flagged as (...)` — select from `flagged`. Columns (camelCase in results):
 * id, date, userId, loginId, internalId, departmentName, fullName, profilePhoto, startWorkTime, endWorkTime,
 * checkin, checkout (raw), chkIn, chkOut (blank on leave), isLeave, leaveReason, isAmLeave, isPmLeave, dayIs,
 * isHoliday, holidayName, excludeDate, excludeDateReason, lateIn, missIn, earlyOut, missOut, lateTime,
 * earlyOutTime (time), yr, mo.
 */
export function flaggedCte(o: DailyOptions, db: Db = sql) {
  return db`
    with daily as (
      select a.id, a."date", u.id as user_id, u.login_id, u.internal_id, d.name as department_name,
             u.full_name, u.profile_photo,
             cast((select to_char(h.start_work_time::time + coalesce(h.flex_minutes, 0) * interval '1 minute', 'HH24:MI')
                   from seting_hours h where h.id = a.seting_hours_id) as time) as start_work_time,
             cast((select to_char(case when coalesce(h.flex_minutes, 0) > 0
                     then least(greatest(coalesce((select min(s.scan_time)::time from attendance_scans s
                                                   where s.attendance_id = a.id and s.scan_status = 0),
                                                  h.start_work_time::time), h.start_work_time::time),
                                h.start_work_time::time + h.flex_minutes * interval '1 minute')
                          + (h.end_work_time::time - h.start_work_time::time)
                     else h.end_work_time::time end, 'HH24:MI')
                   from seting_hours h where h.id = a.seting_hours_id) as time) as end_work_time,
             min(case when a2.scan_status = 0 then a2.scan_time end)::time as checkin,
             max(case when a2.scan_status = 1 then a2.scan_time end)::time as checkout,
             ${leaveFlagsSql(db)},
             extract(dow from a."date")::int as day_is,
             (case when exists (select 1 from public_holidays ph
                                where ph.date = to_char(a."date", 'YYYY-MM-DD') and ph.org_id = ${
                                  o.orgId
                                })
                   then 1 else 0 end) as is_holiday,
             (select ph.name from public_holidays ph
               where ph.date = to_char(a."date", 'YYYY-MM-DD') and ph.org_id = ${
                 o.orgId
               } limit 1) as holiday_name,
             (case when exists (select 1 from att_except t
                                where t.user_id = u.id and a."date" between t.start_date and t.end_date)
                   then 1 else 0 end) as exclude_date,
             (select t.reason from att_except t
               where t.user_id = u.id and a."date" between t.start_date and t.end_date order by t.id limit 1)
               as exclude_date_reason,
             extract(year from a."date")::int as yr,
             extract(month from a."date")::int as mo
      from users u
      join attendances a on a.user_id = u.id
      left join attendance_scans a2 on a2.attendance_id = a.id
      left join department d on d.id = u.department_id
      where a."date" between ${o.from}::date and ${o.to}::date
        and u.organization_id = ${o.orgId}
        and ${o.where}
      group by u.id, a.id, d.name
    ),
    flagged as (
      select b.*,
        case when b.is_am_leave = 1 then null else b.checkin end as chk_in,
        case when b.is_pm_leave = 1 then null else b.checkout end as chk_out,
        case when b.checkin is not null and b.checkin > b.start_work_time + make_interval(mins => ${
          o.graceMinutes
        }::int)
              and b.checkin <= greatest('12:00:00'::time, b.start_work_time) and b.day_is not in (0, 6)
              and b.is_holiday = 0 and b.exclude_date = 0 and b.is_am_leave = 0 then 1 else 0 end as late_in,
        case when (b.checkin is null or b.checkin > greatest('12:00:00'::time, b.start_work_time))
              and b.day_is not in (0, 6) and b.is_holiday = 0 and b.exclude_date = 0 and b.is_am_leave = 0
             then 1 else 0 end as miss_in,
        case when b.checkout is not null and b.checkout > '13:00:00'::time and b.checkout < b.end_work_time
              and b.day_is not in (0, 6) and b.is_holiday = 0 and b.exclude_date = 0 and b.is_pm_leave = 0
             then 1 else 0 end as early_out,
        case when (b.checkout is null or b.checkout < '13:00:00'::time)
              and b.day_is not in (0, 6) and b.is_holiday = 0 and b.exclude_date = 0 and b.is_pm_leave = 0
             then 1 else 0 end as miss_out,
        case when b.checkin <= b.start_work_time + make_interval(mins => ${
          o.graceMinutes
        }::int)
              or b.checkin > greatest('12:00:00'::time, b.start_work_time) or b.day_is in (0, 6)
              or b.is_holiday = 1 or b.exclude_date = 1 or b.is_am_leave = 1
             then '00:00:00'::time
             else coalesce((b.checkin - b.start_work_time), '00:00:00'::interval)::time end as late_time,
        case when (b.checkout >= b.end_work_time or b.checkout < '13:00:00'::time) or b.day_is in (0, 6)
              or b.is_holiday = 1 or b.exclude_date = 1 or b.is_pm_leave = 1
             then '00:00:00'::time
             else coalesce((b.end_work_time - b.checkout), '00:00:00'::interval)::time end as early_out_time
      from daily b
    )`;
}

/** Day-detail columns shared by the "me" and "team daily" reports (select ... from flagged f). */
export const dayDetailColumnsSql = (db: Db = sql) => db`
  f.id, f."date", f.login_id, f.internal_id, f.department_name, f.full_name,
  f.chk_in as checkin, f.chk_out as checkout, f.start_work_time, f.end_work_time,
  f.late_in, f.miss_in, f.early_out, f.miss_out, f.late_time, f.early_out_time,
  case when f.exclude_date = 1 then concat('[Exception Day] ', f.exclude_date_reason) else '' end as exp_day,
  case when f.is_leave = 1 and f.is_am_leave = 1 and f.is_pm_leave = 1 then concat('[Leave Full Day] ', f.leave_reason)
       when f.is_leave = 1 and f.is_am_leave = 1 and f.is_pm_leave = 0 then concat('[Leave AM, Work PM] ', f.leave_reason)
       when f.is_leave = 1 and f.is_am_leave = 0 and f.is_pm_leave = 1 then concat('[Work AM, Leave PM] ', f.leave_reason)
       when f.is_leave = 1 then concat('[Leave] ', f.leave_reason)
       else '' end as reason,
  case when f.day_is in (0, 6) then 'WEEKEND' else 'WEEKDAY' end as day_name,
  case when f."date" is null then '' else to_char(f."date", 'DAY') end as day_of_week,
  case when f.is_holiday = 1 then coalesce(f.holiday_name, '') else '' end as holidays`;

/** Ledger totals per person (the Spring "Attendance Management Summary" select over `flagged f`). */
export const ledgerColumnsSql = (db: Db = sql) => db`
  f.login_id, f.internal_id, f.department_name, f.full_name, f.profile_photo,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 1 and extract(epoch from f.late_time::interval) / 60 < 5 then f.late_in else 0 end)::text as tot_late1_5,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 1 and extract(epoch from f.late_time::interval) / 60 < 5 then f.late_time::interval else '00:00:00'::interval end)::text as tot_late_time1_5,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 5 and extract(epoch from f.late_time::interval) / 60 < 15 then f.late_in else 0 end)::text as tot_late5_15,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 5 and extract(epoch from f.late_time::interval) / 60 < 15 then f.late_time::interval else '00:00:00'::interval end)::text as tot_late_time5_15,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 15 and extract(epoch from f.late_time::interval) / 60 < 60 then f.late_in else 0 end)::text as tot_late15_60,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 15 and extract(epoch from f.late_time::interval) / 60 < 60 then f.late_time::interval else '00:00:00'::interval end)::text as tot_late_time15_60,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 60 then f.late_in else 0 end)::text as tot_late_in_rank60_over,
  sum(case when extract(epoch from f.late_time::interval) / 60 > 60 then f.late_time::interval else '00:00:00'::interval end)::text as tot_late_time60_over,
  sum(f.miss_in) as tot_miss_in,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 >= 1 and extract(epoch from f.early_out_time::interval) / 60 <= 5 then 1 else 0 end)::text as tot_early_out1_5,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 >= 1 and extract(epoch from f.early_out_time::interval) / 60 <= 5 then f.early_out_time::interval else '00:00:00'::interval end)::text as tot_early_out_time1_5,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 > 5 and extract(epoch from f.early_out_time::interval) / 60 <= 15 then 1 else 0 end)::text as tot_early_out5_15,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 > 5 and extract(epoch from f.early_out_time::interval) / 60 <= 15 then f.early_out_time::interval else '00:00:00'::interval end)::text as tot_early_out_time5_15,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 > 15 and extract(epoch from f.early_out_time::interval) / 60 <= 60 then 1 else 0 end)::text as tot_early_out15_60,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 > 15 and extract(epoch from f.early_out_time::interval) / 60 <= 60 then f.early_out_time::interval else '00:00:00'::interval end)::text as tot_early_out_time15_60,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 > 60 then 1 else 0 end)::text as tot_early_out_over_60,
  sum(case when f.early_out = 1 and extract(epoch from f.early_out_time::interval) / 60 > 60 then f.early_out_time::interval else '00:00:00'::interval end)::text as tot_early_out_time_over_60,
  sum(f.early_out) as tot_early_out,
  sum(f.miss_out) as tot_miss_out,
  coalesce(sum(f.early_out_time::interval)::text, '00:00:00') as tot_early_out_time,
  round(
      floor(sum(case when f.late_in = 1 and extract(epoch from f.late_time::interval) / 60 < 15 then 1 else 0 end) / 4.0) * 0.25
    + floor(sum(case when f.late_in = 1 and extract(epoch from f.late_time::interval) / 60 >= 15 and extract(epoch from f.late_time::interval) / 60 <= 60 then 1 else 0 end) / 2.0) * 0.50
    + sum(case when f.late_in = 1 and extract(epoch from f.late_time::interval) / 60 > 60 then 1 else 0 end) * 0.50
    + sum(case when f.miss_in = 1 and f.miss_out = 0 then 1 else 0 end) * 0.50
    + sum(case when f.miss_out = 1 and f.miss_in = 0 then 1 else 0 end) * 0.50
    + sum(case when f.miss_in = 1 and f.miss_out = 1 then 1 else 0 end) * 1.00
  , 2) as tot_penalty`;

/** Integer from a text/numeric aggregate (Spring converted "3" to Integer); null stays null. */
export const toInt = (v: unknown): number | null =>
  v == null ? null : Math.trunc(Number(v));
/** Double from numeric (postgres sends numeric as text). */
export const toDouble = (v: unknown): number | null =>
  v == null ? null : Number(v);
