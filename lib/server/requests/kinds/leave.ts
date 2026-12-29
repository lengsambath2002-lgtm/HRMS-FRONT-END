import 'server-only';
import { sql, type Db } from '../../db';
import { badRequest, notFound, serverError } from '../../http';
import { todayLocal } from '../../time';
import type {
  FormField,
  KindContext,
  RequestKind,
  RequestRow,
  TypedValues
} from '../kinds';
import { leaveTypesFor } from '../../core/company-settings';
import { num } from '../../core/company-rule-service';
import { findUserById } from '../../core/user-service';
import { findBalance } from '../../leave/leave-balance-service';
import { days as daysText } from '../../leave/leave-balance-check';
import {
  calculateWorkdayFraction,
  checkEnoughDays,
  hasOverlappingLeave,
  loadHolidayDates,
  ruleDays,
  validateNotWeekendOrHoliday
} from '../../leave/leave-rules';
import {
  ensureLeaveTypes,
  offeredLeaveType
} from '../../leave/leave-type-service';

/**
 * The LEAVE request kind: the rules and messages of LeaveService.requestLeave, LeaveRules and LeaveBalanceCheck.
 * Approvers / referrers come from the engine (org workflow), so Spring's "Approver is required" and
 * "Referrer can not be null or blank" checks are the engine's business. Approval changed no other data in Spring
 * (balances are counted from the requests), so there is no onApproved / onWithdrawn.
 *
 * Values: leaveTypeId, startDate, endDate (yyyy-MM-dd), startShift, endShift (0 / 1, "MORNING" / "EVENING" /
 * "AFTERNOON"), reason, file (optional). Stored: leave_type_id, start_date, end_date, start_shift, end_shift,
 * days (working days, as workDayFraction), file.
 */

const UNREADABLE = 'The request could not be read. Check the data you sent.';

const blank = (v: unknown) =>
  v == null || (typeof v === 'string' && v.trim() === '');

/** yyyy-MM-dd (a real date), else 400 like Jackson. */
function parseDate(v: unknown): string {
  const s = String(v).trim().substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw badRequest(UNREADABLE);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().substring(0, 10) !== s)
    throw badRequest(UNREADABLE);
  return s;
}

/** WorkShift: 0 / "0" / "MORNING" → 0; 1 / "1" / "EVENING" / "AFTERNOON" → 1. */
function parseShift(v: unknown): number {
  if (v === 0 || v === 1) return v;
  const s = String(v).trim().toUpperCase();
  if (s === '0' || s === 'MORNING') return 0;
  if (s === '1' || s === 'EVENING' || s === 'AFTERNOON') return 1;
  throw badRequest(UNREADABLE);
}

/** Spring stored the file name: "string" / empty → ""; a long address lost its 49-character prefix. */
function storedFile(v: unknown): string {
  let f: unknown = v;
  if (f != null && typeof f === 'object') {
    const o = f as Record<string, unknown>;
    f = o.url ?? o.name ?? o.filename ?? null;
  }
  if (f == null) return '';
  const s = String(f).trim();
  if (s === '' || s === 'string') return '';
  const at = s.lastIndexOf('/files/');
  if (at >= 0) return s.substring(at + '/files/'.length).substring(0, 255);
  if (s.length > 45) {
    if (s.length < 49) throw serverError();
    return s.substring(49).substring(0, 255);
  }
  return s;
}

const SHIFT_OPTIONS = [
  { value: '0', label: 'Morning' },
  { value: '1', label: 'Afternoon' }
];

const STANDARD_NAMES: Record<string, string> = {
  ANNUAL_LEAVE: 'Annual leave',
  SICK_LEAVE: 'Sick leave',
  SPECIAL_LEAVE: 'Special leave',
  MATERNITY_LEAVE: 'Maternity leave',
  WORK_RELATED_LEAVE: 'Work related leave'
};

export const leaveKind: RequestKind = {
  kind: 'LEAVE',
  defaults: {
    name: 'Leave',
    icon: 'calendar',
    color: '#2563EB',
    workflowType: 'LEAVE'
  },

  async systemFields(orgId: string, db: Db): Promise<FormField[]> {
    await ensureLeaveTypes().catch(() => undefined);
    const types = await leaveTypesFor(orgId, db);
    return [
      {
        key: 'leaveTypeId',
        label: 'Leave type',
        type: 'select',
        required: true,
        options: types.map((t) => ({ value: t.id, label: t.name })),
        system: true
      },
      {
        key: 'startDate',
        label: 'Start date',
        type: 'date',
        required: true,
        system: true
      },
      {
        key: 'startShift',
        label: 'Start shift',
        type: 'select',
        required: true,
        options: SHIFT_OPTIONS,
        system: true
      },
      {
        key: 'endDate',
        label: 'End date',
        type: 'date',
        required: true,
        system: true
      },
      {
        key: 'endShift',
        label: 'End shift',
        type: 'select',
        required: true,
        options: SHIFT_OPTIONS,
        system: true
      },
      {
        key: 'reason',
        label: 'Reason',
        type: 'textarea',
        required: true,
        system: true
      },
      {
        key: 'file',
        label: 'Attachment',
        type: 'file',
        required: false,
        system: true
      }
    ];
  },

  async validate(
    ctx: KindContext,
    values: Record<string, unknown>,
    existingId?: number
  ): Promise<TypedValues> {
    const db = ctx.db ?? sql;
    const orgId = ctx.user.orgId;
    const employee = await findUserById(orgId, ctx.employeeId, db);
    if (!employee) throw notFound('Employee not found.');

    // Only leave types the company offers
    const leaveTypeId = blank(values.leaveTypeId)
      ? null
      : String(values.leaveTypeId).trim();
    const leaveType = leaveTypeId
      ? await offeredLeaveType(orgId, leaveTypeId, db)
      : null;
    if (!leaveType) throw notFound('Leave type not found');

    if (blank(values.startDate))
      throw badRequest('Start date can not be null or blank');
    if (blank(values.endDate))
      throw badRequest('End date can not be blank or null');
    if (blank(values.startShift))
      throw badRequest('StartShift can not be blank or null');
    if (blank(values.endShift))
      throw badRequest('EndShift can not be blank or null');
    const startDate = parseDate(values.startDate);
    const endDate = parseDate(values.endDate);
    const startShift = parseShift(values.startShift);
    const endShift = parseShift(values.endShift);

    // the company's holidays, loaded once
    const holidays = await loadHolidayDates(orgId, db);
    validateNotWeekendOrHoliday(startDate, 'StartDate', holidays);
    validateNotWeekendOrHoliday(endDate, 'EndDate', holidays);

    const workdayFraction = calculateWorkdayFraction(
      startDate,
      endDate,
      startShift,
      endShift,
      holidays
    );

    // Leave policy of the company (Settings → Leave → Policy)
    if (leaveType.id === 'SICK_LEAVE') {
      const minDays = await num(orgId, 'leave', 'sickMinDays', db);
      if (workdayFraction < minDays)
        throw badRequest(
          `Sick leave must be at least ${ruleDays(minDays)} days.`
        );
    }
    if (leaveType.id === 'SPECIAL_LEAVE') {
      const maxDays = await num(orgId, 'leave', 'specialMaxDays', db);
      if (workdayFraction > maxDays)
        throw badRequest(
          `Special leave cannot be more than ${ruleDays(maxDays)} days.`
        );
    }

    if (
      await hasOverlappingLeave(
        employee.id,
        startDate,
        endDate,
        startShift,
        endShift,
        existingId,
        db
      )
    ) {
      throw badRequest('Cannot request leave with overlapping shifts');
    }

    // Leave days can only be used inside the period HR generated them for; afterwards they have expired.
    const year = Number(startDate.substring(0, 4));
    const b = await findBalance(employee.id, leaveType.id, year, db);
    if (b) {
      if (b.validUntil != null && endDate > b.validUntil) {
        throw badRequest(
          `Your ${leaveType.name} days for ${b.year} expire${
            b.validUntil < todayLocal() ? 'd' : ''
          } on ${b.validUntil}. ` + 'Choose days up to that date.'
        );
      }
      if (b.validFrom != null && startDate < b.validFrom) {
        throw badRequest(
          `Your ${leaveType.name} days for ${b.year} can be used from ${b.validFrom}.`
        );
      }
      // Enough days left? Requests waiting for approval hold their days too. Only leave types with a balance.
      await checkEnoughDays(
        employee,
        leaveType,
        year,
        workdayFraction,
        existingId,
        db
      );
    }

    if (blank(values.reason))
      throw badRequest('Reason can not be blank or null');

    return {
      leaveTypeId: leaveType.id,
      startDate,
      endDate,
      startShift,
      endShift,
      days: workdayFraction,
      file: storedFile(values.file)
    };
  },

  summary(req: RequestRow): string {
    const v = req.values ?? {};
    const name =
      (req.leaveTypeId && STANDARD_NAMES[req.leaveTypeId]) ||
      (typeof v.leaveTypeName === 'string' && v.leaveTypeName) ||
      req.formName ||
      'Leave';
    const start =
      req.startDate ?? (typeof v.startDate === 'string' ? v.startDate : null);
    const end =
      req.endDate ?? (typeof v.endDate === 'string' ? v.endDate : null);
    const range =
      start && end && start !== end ? `${start} – ${end}` : start ?? end ?? '';
    const d = req.days;
    const length =
      d == null ? '' : ` (${daysText(d)} ${d === 1 ? 'day' : 'days'})`;
    return range ? `${name} · ${range}${length}` : `${name}${length}`;
  }
};
