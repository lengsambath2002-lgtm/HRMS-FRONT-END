# lib/server/leave — leave settings, balances and leave data (port of Java `leave/`)

Leave requests are `form_request` rows with `form_kind = 'LEAVE'` (docs/REQUESTS_DESIGN.md). Typed columns:
`leave_type_id, start_date, end_date, start_shift, end_shift` (0 MORNING, 1 EVENING/afternoon), `days`, `file`;
the reason is `values_json ->> 'reason'`. Never query the old `leave*` tables (schema `legacy`).
Statuses: PENDING (old REQUEST) → IN_APPROVAL (old PENDING) → APPROVED (old ACCEPTED) | REJECTED | CANCELLED.
Functions take an optional last `db: Db = sql` (pass your `tx`). Dates are `"yyyy-MM-dd"` strings.

The request kind itself is `lib/server/requests/kinds/leave.ts` (`leaveKind`).

## leave-query-service.ts (LeaveQueryService)

- `LEAVE_ACTIVE_STATUSES` (PENDING, IN_APPROVAL, APPROVED), `LEAVE_WAITING_STATUSES` (PENDING, IN_APPROVAL).
- `WORK_SHIFTS`, `shiftName(n)` → 'MORNING' | 'EVENING'; `legacyLeaveStatus(status)` → REQUEST/PENDING/ACCEPTED/… for old-shape responses.
- `usedDaysByType(userId, year, statuses = ['APPROVED'], excludeId?, db?)` → `{ANNUAL_LEAVE: 3, …}` (by start-date year).
- `getCountOfLeavesByLeaveType(userId, year, excludeId?, db?)` → approved days per lower-case type id.
- `usedDaysByUserAndType(orgId, year, statuses = ['APPROVED'], db?)` → `Map<userId, {typeId: days}>` (whole company, one query).
- `leavesInRange(orgId, from, to, {statuses?, userIds?, departmentCode?, activeOnly?}, db?)` → `LeaveRequestRow[]` overlapping the range (default: pending + approved).
- `approvedLeavesOfUsers(orgId, userIds, from, to, db?)` → approved leave of these employees (attendance, salary, reports).
- `getAllLeavesInTimeframe(p, from, to, dvsnCd)` → `LeaveByUserListDTO[]` (team calendar; HR all departments, others own department; no rejected/cancelled; old status names).
- `pendingApprovalCount(p, from, to)` → open leave requests the user must act on (HR: all others'; manager: current step theirs; else null).
- `leaveInCompany(orgId, id)` (404 `Leave request not found.`), `leaveRequestOwnerId(orgId, id)`, `countLeaveTypeUses(typeId)`.

## leave-balance-service.ts (LeaveBalanceService)

- `getLeaveBalances(userId, year)`, `findBalance(userId, typeId, year)`, `periodOf(orgId, year)` — leave_balance rows (`LeaveBalanceRow`).
- `leaveStatusOf(orgId, {id, loginId}, year, {excludeId?, db?})` → `{<type>_entitlement, <type>_taken, <type>_available, annual_leave_attendance_deduction}` (special leave from annual first; for any employee).
- `getLeaveStatus(p, year)` — the same for the signed-in employee (SummaryService used it).
- `getLeaveBalancesByUser(p, userId)` → `{id, user, leaveType: {annual_leave_available…}, managers}`.
- `initialLeaveBalance(p, year, db?)`, `initialLeaveBalancePeriod(p, from, until)`, `updateLeaveBalanceForUser(p, userId, {typeId: days}, year?)`,
  `updateAnnualLeaveBalanceForLoginIds(p, loginIds, days)`, `removeLeaveBalance(p, year)`, `updateUserInformation(p, userId, UserUpdateInfo)`.
- `LeaveArgumentError` (Java IllegalArgumentException), `isIsoDate(s)`.

## leave-rules.ts (LeaveRules) / leave-balance-check.ts (LeaveBalanceCheck)

- `loadHolidayDates(orgId)`, `isWeekend(date)`, `validateNotWeekendOrHoliday(date, label, holidays)` (500, as Spring),
  `calculateWorkdayFraction(start, end, startShift, endShift, holidays)`, `hasOverlappingLeave(userId, start, end, startShift, endShift, excludeId?)`,
  `checkEnoughDays(employee, leaveType, year, requested, excludeId?)`, `HR_VERIFIED_LEAVE_TYPES`, `isHrVerifiedLeaveType(id)`, `MORNING`, `EVENING`.
- `requestable(type, available, waiting, advance)`, `days(d)` (message formatting).

## leave-type-service.ts (LeaveTypeService, LeaveTypeInitializer)

- `ensureLeaveTypes()` (standard types exist; once per instance), `getLeaveType(orgId, id)`, `offeredLeaveType(orgId, id)`,
  `listLeaveType(p)` (company's types with its days), `createLeaveType({id, name, description})`.

## leave-ops-service.ts (LeaveOpsService)

- `period(p, year)` → `{year, started, validFrom, validUntil}` (PolicyContextService), `balances(p, year)` (leave.policy).

## company-leave-types.ts — CompanyLeaveTypeController bodies (list / update / create / delete).

## attendance-deduction.ts

- `attendanceDeduction(orgId, loginId, from, to)` — 0 unless attendance.penaltyMode is DEDUCT; calls `attendance/attendance-penalty-service` `deduction`.

## Routes

- `/api/admin/leave_balance/**` (LeaveBalanceController), `/api/admin/leave-types/**` (CompanyLeaveTypeController),
  `/api/v1/leave-ops/balances` (LeaveOpsController).
