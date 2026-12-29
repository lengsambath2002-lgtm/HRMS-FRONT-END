# lib/server/overtime — overtime settings and lookups (port of Java `overtime/`)

Overtime requests are `form_request` rows with `form_kind = 'OVERTIME'` (see docs/REQUESTS_DESIGN.md):
`start_date` (= end_date) is the overtime date, plus `start_time`, `end_time`, `minutes`, `overtime_type`.
The request rules live in `lib/server/requests/kinds/overtime.ts` (`overtimeKind`). Never query `legacy.*`.
DB functions take an optional `db: Db = sql` (pass your `tx`).

## overtime-query-service.ts (OverTimeRequestRepository / OvertimeQueryService reads)

- `approvedOvertimeMinutes(userId, from, to, db?, excludeId?)` → total minutes of APPROVED overtime dated in [from, to] (countOTApprovedDuration).
- `approvedOvertimeCount(userId, from, to, db?)` → number of APPROVED overtime requests (countOTApprovedStatus).
- `approvedOvertimeTotalsByUser(orgId, from, to, db?)` → `Map<userId, {minutes, sessions}>` in one query.
- `overtimeInRange(orgId, from, to, {statuses?, userIds?}, db?)` → `OvertimeRecord[]` (id, userId, status, overtimeDate, startTime, endTime, minutes, overtimeType, reason, submittedAt, decidedAt), newest date first.
- `userOvertimeInRange(orgId, userId, from, to, db?)` → one person's overtime, any status.
- `pendingApprovalCount(p, from, to, db?)` → open overtime the user has to act on (MeOverviewService). HR: all open of the company except own; others: requests whose current step is theirs (no delegations; use the engine's counts for badges).

## overtime-balance-service.ts (OvertimeBalanceService)

- `getOvertimeBalanceByMonthYear(p, month, year)` → `OvertimeBalanceResponseDto | null` for the signed-in user (GET /summary/overtime_balance, me overview).
- `getOvertimeBalanceForUser({id, loginId, fullName}, month, year, db?)` → same for any user.
- `findByUserAndYearAndMonth(userId, year, month, db?)` → `OvertimeBalanceRow | null`.
- `addApprovedOvertime(user, overtimeDate, db?)` → creates the month's record when missing (called by `overtimeKind.onApproved`).
- `addToStartedMonths(user, db?)` → for EmployeeService on create: joins months of this year already started.
- Admin: `getAllUsersOvertimeBalanceByMonthYear`, `initializeOvertimeBalance`, `updateOvertimeBalance`, `missing`, `deleteMonth`.
- Helpers: `firstDayOf(y, m)`, `lastDayOf(y, m)`.

## job-type-service.ts (JobTypeService)

- `types(orgId, db?)` (seeds SW / NON_SW on first use), `pick(list, code)`, `resolve(orgId, code, db?)`,
  `jobTypeOf({organizationId, jobType}, db?)` (JobTypeService.of), `defaultCode(orgId, db?)` (EmployeeService on create), `PERM`.
- Controller: `list`, `save`, `setDefault`, `deleteJobType`, `assign`, `people`.

## overtime-rules.ts (OvertimeRules)

- `isWeekend(date)`, `dayOfWeek(date)`, `loadHolidayDates(orgId, db?)`, `loadHolidays(orgId, db?)` (date → name), `isHoliday`,
  `deriveOvertimeType(date, holidays)`, `requireTypeFitsDate`, `calculateDuration(startMin, endMin)` ("2h 30m"),
  `requireMinimum`, `requireWeekdayLength`, `requireInsidePeriod`, `overtimeBalanceLimit`, `fmtHours`, `LEGAL_MAX_DAY_HOURS`.

## input.ts — route parsing helpers (pathInt, queryInt, intOrNull, doubleOrNull, dateOrNull, parseSmartDate, wrapped).

## Routes

- `/api/admin/overtime_balance`: GET `missing?year&month`, DELETE `{year}/{month}`, POST `initialize`, PUT `user/{loginId}`, GET `users?month&year`.
- `/api/v1/job-types`: GET, POST, PUT `{id}`, DELETE `{id}`, PUT `{id}/default`, GET `people`, PUT `assign`.
- Salary (lib/server/salary): `/api/admin/salary-import` GET `download-template`, POST `upload`, POST `export-overtime`.
