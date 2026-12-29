# Moving the Spring backend into Next.js + Supabase

Goal: retire `HRMS-BACK-END` (Spring Boot, 41 controllers, ~290 endpoints, ~38k lines) and serve the same
API from this app's route handlers, with Supabase Postgres as the database and Supabase Storage for files.
Hosted on Vercel.

## Decisions (agreed 2026-12-28)

| Topic     | Decision                                                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth      | Port the existing auth (JWT HS512, OTP, authenticator app, Google, lockouts, platform admins). No Supabase Auth.                                                        |
| API       | Same paths and JSON shapes as Spring (`/api/v1/...`, `/api/admin/...`, `/api/team/...`). The frontend and mobile app only change `API_URL`.                             |
| Hosting   | Vercel. Scheduled jobs → Vercel Cron. ZKTeco TCP reader → small agent on the office LAN.                                                                                |
| Data      | Migrate the live Postgres data and uploaded files into Supabase.                                                                                                        |
| DB access | Server-side SQL with `postgres` (lib/server/db.ts) through the Supavisor transaction pooler. The Supabase Data API is locked (RLS on, no grants to anon/authenticated). |

## Foundation (done in this branch)

| File                          | What it replaces                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `lib/server/env.ts`           | application.properties (server-only settings)                                                                                   |
| `lib/server/db.ts`            | JPA/Hibernate. Returns bigint as number, `timestamp` as `"2026-12-28T09:30:00"`, `date` as `"2026-12-28"`, columns in camelCase |
| `lib/server/time.ts`          | `LocalDateTime.now()` / `LocalDate.now()` in `APP_TIME_ZONE` (Vercel runs in UTC)                                               |
| `lib/server/http.ts`          | ApiResponse / ApiResponseV2 / GlobalException shapes                                                                            |
| `lib/server/jwt.ts`           | JwtTokenUtils. jjwt 0.9.1 base64-decodes `jwt.secret`; this does the same, so tokens are interchangeable during the cutover     |
| `lib/server/auth.ts`          | JwtTokenFilter + LocalAuthService.loadPrincipal + RoleService.permissionsOf                                                     |
| `lib/server/access-policy.ts` | AdminAccessPolicy (allow-list for `/api/admin/**` and `/api/team/**`)                                                           |
| `lib/server/route.ts`         | Spring Security filter chain: `route(handler)` = authenticated, `route.public(handler)` = permitAll                             |
| `lib/server/storage.ts`       | FileSystemStorageService → private Supabase Storage bucket `files`, same object paths                                           |
| `middleware.ts`               | CorsFilter (`ALLOWED_ORIGINS`)                                                                                                  |
| `app/api/actuator/health`     | Actuator health                                                                                                                 |
| `supabase/migrations/`        | Flyway V1–V16 copied as-is, plus `..._lock_down_data_api.sql` (RLS on every table, bucket `files`)                              |

Every new table needs `ENABLE ROW LEVEL SECURITY` and no anon/authenticated grants, like the lockdown migration.

## Porting rules

1. One Spring controller → route files under `app/api/<same path>/route.ts`. Keep paths, query names,
   status codes, messages and JSON field names identical. Diff against the Spring response before ticking it off.
2. Every query is limited to `user.orgId` (CurrentCompany). Never trust an org id from the URL or body;
   another company's row is a 404.
3. Business logic goes in `lib/server/<module>/` (services), route files stay thin.
4. Multi-step writes use `sql.begin(async (tx) => ...)` (was `@Transactional`).
5. "Now" and "today" only through `lib/server/time.ts`.
6. Never log passwords, OTPs, tokens or JWTs (LogRedactor).
7. Vercel functions time out (300 s default with Fluid compute): long exports/imports must stream or be chunked.

## Library replacements

| Spring dependency                    | Node replacement                                       |
| ------------------------------------ | ------------------------------------------------------ |
| BCryptPasswordEncoder                | `bcryptjs` (reads existing `$2a$` hashes)              |
| jjwt                                 | `jose`                                                 |
| Apache POI (Excel)                   | `exceljs` (already installed)                          |
| spring-boot-starter-mail + Thymeleaf | SMTP via `nodemailer` (to add), templates ported to TS |
| firebase-admin (FCM)                 | `firebase-admin` (to add)                              |
| web-push (VAPID)                     | `web-push` (to add)                                    |
| OWASP HTML sanitizer (board)         | `sanitize-html` (to add), same allow-list              |
| Google ID token check                | `jose` + Google JWKS                                   |
| RestTemplate (Calendarific)          | `fetch`                                                |

## Scheduled jobs → Vercel Cron (`vercel.json`, routes under `/api/cron/*` protected by `CRON_SECRET`)

| Job                                      | Spring schedule | Note                                                               |
| ---------------------------------------- | --------------- | ------------------------------------------------------------------ |
| AttendanceScheduler.initializeAttendance | every minute    | Vercel Pro needed for per-minute cron, or move to Supabase pg_cron |
| AttendanceReminderService.run            | every 5 minutes | Pro plan, or pg_cron + `pg_net` calling the route                  |
| AuthCodes.purgeExpiredOtps               | 03:30 daily     | could be plain SQL in pg_cron                                      |
| UserService.syncUsersDaily               | every 24 h      |                                                                    |
| AssignmentService.applyDueAssignments    | 00:05 daily     |                                                                    |
| CompanyDataRetention.run                 | 04:15 daily     |                                                                    |

Cron times are UTC on Vercel; the Spring ones were in the server's zone (Asia/Phnom_Penh = UTC+7).

## ZKTeco terminals

`checkin/zk/ZkClient` opens TCP to port 4370 on the office LAN. That can't run on Vercel. Plan: a small Node
script on a machine in the office reads the terminal and posts punches to `/api/v1/checkin/machine/punch`
(already signed with the machine key, `SCAN_KEY`).

## Module checklist (endpoints per controller)

Order: foundation → auth → modules the home screen needs → the rest. Tick when the route matches Spring.

- [x] Auth: LocalAuthController `/v1` (29), CompanyController (17, sign-up/company code), PlatformAdminController (7)
- [x] Profile & me: ProfileController (7), MeOverviewController (3), BrandingController (4)
- [x] Files: FileUploadController `/files` (3)
- [x] Check-in: CheckInController `/v1/checkin` (17)
- [x] Attendance: AttendanceController (1), AdminAttendanceController (1), TeamAttendanceController (2), AttendanceExceptionController (4), HourSetController (4)
- [x] Leave: LeaveBalanceController (7), CompanyLeaveTypeController (4), LeaveOpsController (1); LeaveController and LeaveManagementController replaced by the Leave request form (docs/REQUESTS_DESIGN.md)
- [x] Overtime: OvertimeBalanceController (5), AdminMonthWorkingDaysController (4); OverTimeRequestController, OvertimeManagementController and AdminOvertimeController replaced by the Overtime request form
- [x] Requests: unified Request/Approve engine (`/v1/docs`, `/v1/requests`, `/v1/approvals`, `/v1/request-forms`) replacing RequestHubController and RequestFormController
- [x] Organization: OrgController `/admin/org` (39), DepartmentController (5), CompanyRoleController (9), JobTypeController (7)
- [x] Employees: EmployeeController (6), UserManagementController (8), ManageUserController (4)
- [x] Board: BoardController (19)
- [x] Notifications: NotificationController (9) + web push / FCM
- [x] Calendar: CalendarController (5), HolidaysController (1), PublicHolidayController (1)
- [x] Schedules & rules: WorkScheduleController (7), CompanyRuleController (3)
- [x] Summary: UserSummaryController (8)
- [x] Salary: AdminSalaryImportController (3)
- [x] Scheduled jobs (above)
- [x] ZKTeco LAN agent

All modules are written and type-check (2026-12-28). None of it has run against a real database or terminal yet: that needs `.env.local` and an end-to-end pass. Schedules are in `vercel.json` (`schedules`, path targets checked with `CRON_SECRET`, times in Asia/Phnom_Penh); `attendance-reminders` runs every 15 min so it works on the Hobby plan (every 5 min, as in Spring, needs Pro).

## Data migration (one-time, at cutover)

1. ~~Apply `supabase/migrations/*` to the Supabase project~~ Done 2026-12-28 on project `abuyjvzfyyviliosvrpa` (66 tables, RLS on all, bucket `files`).
2. Stop the Spring backend (no writes during the copy).
3. `pg_dump --data-only --no-owner --no-privileges --exclude-table=flyway_schema_history -d <old db> -f data.sql`,
   then `psql "<supabase session pooler or direct url>" -f data.sql` (dump includes the sequence `setval`s).
4. Copy files from `app.storage.root` into the `files` bucket with the same relative paths.
5. Set `API_URL=https://<site>/api` on Vercel, deploy, run the e2e suite.

Running SQL against a database, and the cutover itself, are done by a person (PROJECT.md: NEEDS HUMAN).
