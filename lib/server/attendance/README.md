# lib/server/attendance, checkin, schedule

Port of the Spring packages `attendance/`, `checkin/` and `schedule/`. Routes are thin; everything is here.
Leave is read from `form_request` (`form_kind = 'LEAVE'`, `status = 'APPROVED'`, half days from
`start_shift` / `end_shift`), never from the `legacy` schema. "Now" and "today" come from `lib/server/time`.

## For other modules

| Function                                                                                                                           | File                                      | Use                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadDay(userId, date, db?, { lock?, orgId?, defaultWorkHourSetId? })`                                                             | attendance/attendance-service.ts          | One day's attendance with scans. `lock: true` creates a missing row (with the person's hour set) and locks it `FOR UPDATE`; use inside `sql.begin`. |
| `loadDays(userId, from, to, db?)`                                                                                                  | attendance/attendance-service.ts          | `Map<date, AttendanceDay>` for a range.                                                                                                             |
| `saveDay(day, db?)`                                                                                                                | attendance/attendance-service.ts          | Upserts the row and rewrites its scans in order.                                                                                                    |
| `attendanceEntityJson(day)`                                                                                                        | attendance/attendance-service.ts          | The Spring `Attendance` entity JSON.                                                                                                                |
| `isOff(userId, date, db?)`                                                                                                         | attendance/attendance-service.ts          | Approved leave or an attendance exception that day.                                                                                                 |
| `isHoliday(orgId, date, db?)`                                                                                                      | attendance/attendance-service.ts          | Company public holiday.                                                                                                                             |
| `initializeAttendanceForToday(today?)`, `initializeAttendanceForOrganization(orgId, date, db?)`                                    | attendance/attendance-service.ts          | Idempotent empty rows for every active employee (cron).                                                                                             |
| `mode(orgId)`, `deduction(orgId, loginId, from, to)`, `deductionsByUser(orgId, from, to)`, `forEmployee(orgId, loginId, from, to)` | attendance/attendance-penalty-service.ts  | Attendance penalty (days). `deduction*` return 0 / empty unless the company's penalty mode is DEDUCT. For payroll.                                  |
| `getAttendancePenalty(p, from, to)`                                                                                                | attendance/attendance-report-service.ts   | Penalty rows for the signed-in person.                                                                                                              |
| `getAttendanceByUserPresent(p, from, to, filter)`, `getFirstAndLastScansByUsers(p, from, to)`                                      | attendance/attendance-report-service.ts   | Daily rows (check-in/out, late, missed) of the signed-in person.                                                                                    |
| `listUserByTypeOfTotalAttendanceByOrganization(...)`, `listAttendanceLedgerByOrganization(...)`                                    | attendance/attendance-report-service.ts   | Team daily list and ledger.                                                                                                                         |
| `flaggedCte(...)`, `leaveFlagsSql(db)`                                                                                             | attendance/attendance-sql.ts              | SQL building blocks of the reports (late / missed rules).                                                                                           |
| `runAt(now?, onlyOrgId?)`                                                                                                          | attendance/attendance-reminder-service.ts | Check-in / check-out reminders (cron).                                                                                                              |
| `myStatus(p)`, `locationAt(org, lat, lng, allowance, db?)`                                                                         | checkin/check-in-service.ts               | Today's punches and allowed methods; which work location a GPS point is in.                                                                         |
| `importMachineScans(user, days, ref, db?)`                                                                                         | checkin/check-in-service.ts               | Adds machine punches to a person's days (duplicates skipped).                                                                                       |
| `getWorkingDaysForMonth(orgId, year, month, db?)`                                                                                  | schedule/month-working-days-service.ts    | Working days of a month (22 if not set). For salary / overtime.                                                                                     |
| `listAllWorkHour(p)`, `getAllHourset(p)`                                                                                           | schedule/\*.ts                            | Work types and hour sets of the company.                                                                                                            |

## Cron routes (Bearer `CRON_SECRET`)

| Route                                | Spring                                  | Suggested schedule (UTC)                                                                                                                                     |
| ------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/cron/attendance-init`      | `AttendanceScheduler` every minute      | `5 17 * * *` (00:05 Asia/Phnom_Penh). Idempotent; a punch creates a missing row itself, so once a day is enough. `5 * * * *` as a catch-up needs Vercel Pro. |
| `GET /api/cron/attendance-reminders` | `AttendanceReminderService` every 5 min | `*/5 * * * *` (Vercel Pro). On Hobby, call it from Supabase `pg_cron` + `pg_net` every 5 minutes.                                                            |

## ZKTeco terminals

Vercel cannot reach terminals on the office network. `scripts/zk-agent` runs on an office PC, reads them and
posts batches to `POST /api/v1/checkin/machine/punch` (`X-Machine-Key`). `POST /v1/checkin/machines/sync`
records a request the agent picks up (needs migration `scripts/zk-agent/20260102000301_machine_sync_request.sql`;
without it the request is answered but not stored, and the agent reads on schedule only).
`POST /v1/checkin/machines/{id}/test` checks the address and answers `reachable: false` with an explanation.
