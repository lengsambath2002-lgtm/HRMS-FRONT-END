import 'server-only';
import type { Db } from '../../db';
import { ApiError, badRequest, notFound } from '../../http';
import type {
  FormField,
  KindContext,
  RequestKind,
  RequestRow,
  TypedValues
} from '../kinds';
import { jobTypeOf } from '../../overtime/job-type-service';
import {
  addApprovedOvertime,
  firstDayOf,
  lastDayOf
} from '../../overtime/overtime-balance-service';
import { approvedOvertimeMinutes } from '../../overtime/overtime-query-service';
import {
  LEGAL_MAX_DAY_HOURS,
  OVERTIME_TYPES,
  calculateDuration,
  deriveOvertimeType,
  fmtHours,
  loadHolidayDates,
  overtimeBalanceLimit,
  requireInsidePeriod,
  requireMinimum,
  requireTypeFitsDate,
  requireWeekdayLength,
  toMinutes,
  type OverTimeType
} from '../../overtime/overtime-rules';

/**
 * The OVERTIME request kind: the rules of OverTimeRequestService.requestOverTime / updateOverTimeInfo,
 * OvertimeRules and OvertimeApprovalService (on final approval the month's overtime_balance record is created
 * when missing, as addApprovedOvertime did). Approvers and referrers come from the engine (org workflow).
 *
 * Values: overtimeDate (yyyy-MM-dd), startTime / endTime ("HH:mm", "HH:mm:ss" or {hour, minute}),
 * overTimeType (WEEK_DAY | WEEKEND | HOLIDAY, optional: derived from the date), reason.
 * Stored: start_date = end_date = overtime date (Java refuses end before start and 00:00, so no crossing midnight),
 * start_time, end_time, minutes, overtime_type.
 */

const UNREADABLE = 'The request could not be read. Check the data you sent.';

const TYPE_LABELS: Record<OverTimeType, string> = {
  WEEK_DAY: 'Weekday overtime',
  WEEKEND: 'Weekend overtime',
  HOLIDAY: 'Holiday overtime'
};

const SELECT_LABELS: Record<OverTimeType, string> = {
  WEEK_DAY: 'Weekday',
  WEEKEND: 'Weekend',
  HOLIDAY: 'Holiday'
};

const pad = (n: number) => String(n).padStart(2, '0');
const blank = (v: unknown) =>
  v == null || (typeof v === 'string' && v.trim() === '');

/** yyyy-MM-dd (a real date), else 400. */
function parseDate(v: unknown): string {
  const s = String(v).trim().substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw badRequest(UNREADABLE);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().substring(0, 10) !== s)
    throw badRequest(UNREADABLE);
  return s;
}

/** Minutes since midnight of "HH:mm", "HH:mm:ss" or {hour, minute} (Java TimeDTO: missing parts are 0). */
function parseTime(v: unknown): number {
  let h: number;
  let m: number;
  if (typeof v === 'object' && v !== null) {
    const o = v as Record<string, unknown>;
    h = o.hour == null ? 0 : Number(o.hour);
    m = o.minute == null ? 0 : Number(o.minute);
  } else {
    const match = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(
      String(v).trim()
    );
    if (!match) throw badRequest(UNREADABLE);
    h = Number(match[1]);
    m = Number(match[2]);
  }
  if (
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
    throw badRequest(UNREADABLE);
  }
  return h * 60 + m;
}

const hhmmss = (minutes: number) =>
  `${pad(Math.trunc(minutes / 60))}:${pad(minutes % 60)}:00`;

interface Employee {
  id: number;
  loginId: string | null;
  organizationId: string | null;
  jobType: string | null;
  endWorkTime: string | null;
}

async function loadEmployee(
  orgId: string,
  employeeId: number,
  db: Db
): Promise<Employee> {
  const [u] = await db`
    select u.id, u.login_id, u.organization_id, u.job_type, h.end_work_time
    from users u left join seting_hours h on h.id = u.default_work_hour_set_id
    where u.id = ${employeeId} and u.organization_id = ${orgId}`;
  if (!u) throw notFound('Employee not found.');
  return u as unknown as Employee;
}

/** "17:30" / "17:30:00" → minutes, or null when unreadable. */
function workTimeMinutes(s: string | null): number | null {
  if (!s) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(s.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export const overtimeKind: RequestKind = {
  kind: 'OVERTIME',
  defaults: {
    name: 'Overtime',
    icon: 'clock',
    color: '#F59E0B',
    workflowType: 'OVERTIME'
  },

  async systemFields(): Promise<FormField[]> {
    return [
      {
        key: 'overtimeDate',
        label: 'Overtime date',
        type: 'date',
        required: true,
        system: true
      },
      {
        key: 'startTime',
        label: 'Start time',
        type: 'time',
        required: true,
        system: true
      },
      {
        key: 'endTime',
        label: 'End time',
        type: 'time',
        required: true,
        system: true
      },
      {
        key: 'overTimeType',
        label: 'Overtime type',
        type: 'select',
        required: false,
        system: true,
        options: OVERTIME_TYPES.map((t) => ({
          value: t,
          label: SELECT_LABELS[t]
        })),
        help: 'Leave empty to use the type of the day (weekday, weekend or public holiday).'
      },
      {
        key: 'reason',
        label: 'Reason',
        type: 'textarea',
        required: true,
        system: true,
        help: "Weekday overtime over the normal maximum is only for urgent work: start the reason with '**'."
      }
    ];
  },

  async validate(
    ctx: KindContext,
    values: Record<string, unknown>,
    existingId?: number
  ): Promise<TypedValues> {
    const db = ctx.db;
    const v = values ?? {};
    const rawStart = v.startTime ?? v.start_time;
    const rawEnd = v.endTime ?? v.end_time;
    const reason =
      typeof v.reason === 'string'
        ? v.reason
        : v.reason == null
        ? null
        : String(v.reason);

    // Required fields, in Java's order and words
    if (blank(v.overtimeDate))
      throw badRequest('OverTimeDate can not be null or blank');
    if (reason == null || reason.trim() === '')
      throw badRequest('Reason can not be null or blank');
    if (blank(rawStart))
      throw badRequest('Start time cannot be null or blank.');
    if (blank(rawEnd)) throw badRequest('End time cannot be null or blank.');

    const date = parseDate(v.overtimeDate);
    let chosenType: OverTimeType | null = null;
    if (!blank(v.overTimeType)) {
      const t = String(v.overTimeType).trim();
      if (!(OVERTIME_TYPES as string[]).includes(t))
        throw badRequest(UNREADABLE);
      chosenType = t as OverTimeType;
    }
    const start = parseTime(rawStart);
    const end = parseTime(rawEnd);

    const orgId = ctx.user.orgId;
    const employee = await loadEmployee(orgId, ctx.employeeId, db);
    const jobType = await jobTypeOf(employee, db);
    const editing = existingId != null;

    if (!editing) {
      // The month's own limit when HR started the month, else the job type's limit.
      const limit =
        (await overtimeBalanceLimit(employee.id, date, db)) ??
        jobType.monthlyLimitHours;
      await requireInsidePeriod(employee.id, date, db);

      // usage of the month the overtime is in (not the month it is requested in)
      const y = Number(date.substring(0, 4));
      const m = Number(date.substring(5, 7));
      const used = await approvedOvertimeMinutes(
        employee.id,
        firstDayOf(y, m),
        lastDayOf(y, m),
        db
      );
      const overtimeHourCount = Math.trunc((used + 59) / 60);
      if (overtimeHourCount >= limit) {
        throw badRequest(
          `Cannot request overtime: Monthly overtime limit reached. Limit: ${fmtHours(
            limit
          )} hours/month for ${jobType.name}`
        );
      }
    }

    // One overtime request per day (rejected and cancelled ones don't count)
    const [dup] = await db`
      select 1 from form_request
      where user_id = ${
        employee.id
      } and form_kind = 'OVERTIME' and start_date = ${date}
        and status in ('PENDING', 'IN_APPROVAL', 'APPROVED')
        ${editing ? db`and id <> ${existingId}` : db``}
      limit 1`;
    if (dup)
      throw badRequest('Duplicate overtime request for the same request date.');

    const holidayDates = await loadHolidayDates(employee.organizationId, db);
    const type = chosenType ?? deriveOvertimeType(date, holidayDates);
    requireTypeFitsDate(type, date, holidayDates);

    if (start === 0) throw badRequest('Start time cannot be default or blank.');
    if (end === 0) throw badRequest('End time cannot be default or blank.');
    if (start > end)
      throw new ApiError(500, 'Start time must be before end time.');

    if (type === 'WEEK_DAY') {
      const endWork = workTimeMinutes(employee.endWorkTime);
      if (endWork != null) {
        if (!(start > endWork))
          throw new ApiError(500, 'Start time must be after end work time.');
        if (!(end > endWork))
          throw new ApiError(500, 'End time must be after end work time.');
      }
    }

    const minutes = end - start;
    await requireMinimum(employee.organizationId, minutes, db);

    if (type === 'WEEK_DAY') {
      await requireWeekdayLength(employee.organizationId, minutes, reason, db);
    } else {
      const maxWeekendHolidayHours = Math.min(
        jobType.weekendMaxHours,
        LEGAL_MAX_DAY_HOURS
      );
      const hours = Math.trunc(minutes / 60);
      if (
        hours > maxWeekendHolidayHours ||
        (hours === maxWeekendHolidayHours && minutes % 60 > 0)
      ) {
        throw badRequest(
          `For ${type}, the duration cannot more than ${maxWeekendHolidayHours} hours for ${jobType.name}.`
        );
      }
    }

    return {
      startDate: date,
      endDate: date,
      startTime: hhmmss(start),
      endTime: hhmmss(end),
      minutes,
      overtimeType: type
    };
  },

  async onApproved(ctx: KindContext, req: RequestRow): Promise<void> {
    if (!req.startDate) return;
    const employee = await loadEmployee(req.orgId, req.userId, ctx.db);
    // Java logged and ignored a failure here; a savepoint keeps the engine's transaction usable.
    const tx = ctx.db as Db & {
      savepoint?: <T>(fn: (sp: Db) => Promise<T>) => Promise<T>;
    };
    try {
      if (typeof tx.savepoint === 'function') {
        await tx.savepoint((sp) =>
          addApprovedOvertime(employee, req.startDate!, sp)
        );
      } else {
        await addApprovedOvertime(employee, req.startDate, ctx.db);
      }
    } catch (e) {
      console.warn(
        '[overtime] Failed to sync overtime to overtime_balance:',
        (e as Error)?.message
      );
    }
  },

  summary(req: RequestRow): string {
    const type = (req.overtimeType ?? 'WEEK_DAY') as OverTimeType;
    const label = TYPE_LABELS[type] ?? 'Overtime';
    const s = req.startTime ? req.startTime.substring(0, 5) : '';
    const e = req.endTime ? req.endTime.substring(0, 5) : '';
    const minutes =
      req.minutes != null
        ? req.minutes
        : req.startTime && req.endTime
        ? toMinutes(req.endTime) - toMinutes(req.startTime)
        : null;
    const duration =
      minutes != null ? ` (${calculateDuration(0, minutes)})` : '';
    return `${label} · ${req.startDate ?? ''} ${s}–${e}${duration}`
      .replace(/\s+/g, ' ')
      .trim();
  }
};
