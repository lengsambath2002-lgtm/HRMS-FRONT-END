# lib/server/core — shared backend core (port of the Spring shared services)

Import from `@/lib/server/core/<file>`. Everything is plain functions; nothing is a class. Functions that
read or write the DB take an optional last `db: Db = sql` argument: pass your `tx` from `sql.begin(async (tx) => …)`
to make them part of your transaction (Java `@Transactional`). `p` is always the `Principal` that `route()` hands you.
Errors are `ApiError`s (lib/server/http) carrying the exact Java message and status.

## Gotchas (read these)

1. **Company isolation.** Lookups by id take `orgId` (or `p`) and filter `organization_id` / `org_id`. The only
   cross-company helpers are `findUserByIdAnyCompany`, `getUserInfo`, `getUserRole` (needs orgId anyway),
   `ensureDefaultRolesForAllCompanies`, `migrateSharedSettings`: for jobs, never for routes.
2. **postgres.camel also camelCases keys inside json/jsonb values.** A `json_build_object('default_work_hour', …)`
   comes back as `defaultWorkHour`. Build snake_case Jackson field names in TS (see `userEntityJson`).
3. **Side effects after commit.** Emails and pushes are never sent inside `sql.begin`. Await them after the
   transaction resolves, wrapped in `runSafely` (they never fail the request). Vercel freezes the function after
   the response, so do not fire-and-forget.
4. **Ids without identity:** `device_tokens`, `user_notification`, `web_push_subscriptions` use Hibernate pooled
   sequences: `nextSeqId('device_tokens_seq' | 'user_notification_seq' | 'web_push_subscriptions_seq', db)` from
   lib/server/db. `leave_type.id` and `organization.id` are strings.
5. **Numbers:** Java printed doubles as `3.0`; JSON from here prints `3`. Unavoidable; the frontend uses numbers.
6. **Renamed from Java** (reserved words / clashes): `RoleService.delete` → `deleteRole`, `ApprovalWorkflowService.delete`
   → `deleteWorkflow`, `OrgSupport.require` → `requireOrgPermission`, `FileSystemStorageService.delete` → `deleteFile`.
7. **loadCurrentUser(p)** is cached per Principal object (one request). Pass `{ fresh: true }` after you changed the
   signed-in user's row, `{ db: tx }` inside a transaction. It also kicks off `ensureTenantSettings(orgId)`.
8. **roleOf** only resolves a company role of the user's own company (Java trusted `company_role_id`).
9. **ApiResult:** service methods that returned `ApiResponse` return `ApiResult`; answer with `envelope(result)`
   (lib/server/http) — HTTP 200 like the Spring controllers, even when `status` is false.
10. **Unified requests (docs/REQUESTS_DESIGN.md).** The old `leave`, `overtime`, `*_approvers`, `*_manager_approvals`,
    `*_history` tables live in schema `legacy` and `company_policy` is gone: never query them. Leave/overtime are
    `form_request` rows (`form_kind` LEAVE/OVERTIME, typed columns, status PENDING|IN_APPROVAL|APPROVED|REJECTED|CANCELLED).
    Notifications about them keep their old types/statuses (ACCEPTED/REJECTED/REQUEST… via `notificationStatusOf`) and
    carry the form_request id in `request_id`.
11. **Storage names** are ASCII only (Supabase key rule): non-ASCII letters in uploaded names become `_`.
12. Now/today only via `nowLocal()` / `todayLocal()` (lib/server/time).

## Env vars introduced (lib/server/env.ts getters)

| Var                                                                                       | Use                                                                               |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `APP_FRONTEND_URL` (default `http://localhost:3000/`)                                     | `appUrl`/`appAdminUrl` in emails                                                  |
| `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (default SMTP_USER) | nodemailer; no host → emails skipped with a warning                               |
| `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, `WEB_PUSH_VAPID_SUBJECT`       | browser push; missing → push skipped                                              |
| `FIREBASE_SERVICE_ACCOUNT_JSON`                                                           | FCM (service account JSON text); missing → pushNotification 500, pushToUsers logs |
| `CRON_SECRET`                                                                             | `Authorization: Bearer …` on /api/cron/\*                                         |
| `UPLOAD_MAX_REQUEST_BYTES` (52428800)                                                     | total upload per request (per file: existing `UPLOAD_MAX_FILE_BYTES`, 10 MB)      |
| `STORAGE_LEGACY_FILES_COMPANY`                                                            | company owning old un-prefixed files (DELETE /files)                              |

## Index

### current-company.ts (CurrentCompany)

- `id(p): string` — company id or 403. `user(p)` — loadCurrentUser.
- `organization(p, db?)` — organization row (OrganizationRow).
- `ownUser(p, userId, db?)` / `ownUserByLoginId(p, loginId)` / `ownUsers(p, ids)` — employee of my company or 404 `Not found.`.
- `owns(p, x)`, `requireOwn(p, x)` (404 `Not found.`), `requireAllOwn`, `filterOwn`, `ownsUserId(p, userId, db?)`.

### company-settings.ts (CompanySettings)

- `DEFAULT_START`/`DEFAULT_END`; `LeaveType`; `orgOf(user)`.
- `leaveTypesFor(orgId, db?)`, `defaultDays(orgId, leaveTypeId, db?)`, `leaveTypesWithCompanyDays(orgId)`, `leaveSettings(orgId)`, `saveLeaveSetting(orgId, …)`.
- `ownHourSet(orgId, hourSetId)`, `defaultHourSet(orgId)` (400 `The employee has no company.`), `createDefaultSchedule(orgId)`.
- `createLeaveType`, `updateLeaveTypeDetails`, `deleteLeaveType(orgId, id, uses)` — Java messages.

### plan-limits.ts — `countActiveByOrganization(orgId)`, `assertRoomForOneMore({id, employeeLimit}, db?)`.

### tenant-settings-bootstrap.ts — `ensureTenantSettings(orgId)` (memoized, never throws), `seedLeaveTypes(db?)`, `migrateSharedSettings()`.

### Utilities

- date-ranges.ts: `MAX_DAYS`, `daysBetween(from, to)`, `requireValid(from, to, fromName?, toName?)` (400s).
- date-utils.ts: `getCurrentYear()`.
- duration-format-utils.ts (client-safe): `formatHoursAndMinutes(total | h, m)`, `formatHoursAndMinutesCompact`, `formatDecimalHoursToHoursAndMinutes`.
- geo-utils.ts: `calculateDistanceInMeters(lat1, lng1, lat2, lng2)`, `validateCoordinate(lat, lng)`.
- dto-converter.ts: `UserDto`, `ManagerDto`, `toUserDto(user)`, `convertUserToUserDTO(user, includeManagerHierarchy?, db?)`.

### user-model.ts (User entity + joins)

- `UserRow` (users row + `department` (DepartmentJson incl. organization), `defaultWorkHour`, `contract`, `roles` sorted, `updatedByName`).
- `selectUsers(whereFragment, orderByFragment?, db?)` — fragments use alias `u`: ``selectUsers(sql`u.organization_id = ${orgId}`)``.
- `userEntityJson(u, attExceptions?)` — Jackson User entity shape; `loadAttExceptions(userIds)`.
- `isActiveUser`, `hasRole(u, role)`, `displayName(u)`, `sortRoles`, `ROLE_ORDER`, `loadOrganization`, `organizationJson`, `loadDepartmentJson(orgId, unitId)`, `departmentJsonSql`, `hourSetJsonSql`.

### user-service.ts (UserService)

- `loadCurrentUser(p, {db?, fresh?})` / `getLoggedInUser` — 404 `Logged-in user not found`.
- `myOrgId(p)`; `ownUserById(p, id)` (404 `Employee not found.`).
- `findUserByLoginId(orgId, loginId)`, `findUserById(orgId, id)`, `findUsersByIds`, `findUsersByLoginIds`, `listCompanyUsers`, `listActiveCompanyUsers`, `findUserByIdAnyCompany`, `isUserExist`, `getUserIdByLoginId`, `getUserRole(loginId, orgId)`.
- `getAllPositions(p)`, `getAllUniqueRoles(p)`, `setUserRoles(userId, roles, db)`, `updateRole(p, loginIds, roles)`.
- `toUserInfoDto`, `getAllUser(p)`, `getOwnUserInfo(p, id)`, `getUserInfo(id)` (any company), `getAllUserHasRole(p, role)`.
- `updateUser(p, id, UserUpdateInput)`, `insertUserApproved(p, KosignUserInput)`, `removeUserByUpdateActiveStatus(p, loginId)`, `updateAvailableChecking(p, id, v)`, `updateMultiDevice(p, id, 'ON'|'OFF')` (sends email), `syncUsersDaily()` (no-op like Java).

### role-service.ts (RoleService)

- Constants: `PERMISSIONS` (key/label, menu order), `PERMISSION_KEYS`, `LEGACY_PERMISSIONS`; types `CompanyRole`, `DataScope`, `RoleSubject`.
- `ensureDefaultRoles(orgId, db?)`, `ensureOrganizationRoles`, `ensureDefaultRolesForAllCompanies()`.
- `roleOf(user, db?)`, `resolver(orgId)` → sync `(user) => CompanyRole|null`, `permissionsOf(loginId, orgId)`, `effectiveScope(role)`, `baseOf(user)`, `known(perms)`.
- Checks: `requirePermission(p, perm)` → UserRow or 403 `You do not have permission to do this.`; `has`, `requireAnyPermission`, `hasAny`, `requireSelfOrAnyPermission(p, userId, …perms)`, `requireCanSetBaseRoles(p, …)`.
- CRUD (CompanyRoleController): `permissionCatalog()`, `list(p)`, `myAccess(p)`, `create(p, body)`, `update(p, id, body)`, `deleteRole(p, id)`, `assign(user, roleId, db?)`, `admins(p)`, `addAdmin(p, loginId)`, `removeAdmin(p, loginId)`, `listRoles`, `findRole`, `systemRole`, `roleView`, `permissionsToSave`.
- lib/server/auth `permissionsOf(p)` now creates default roles on first use.

### auth-current-user.ts (AuthCurrentUser)

- `currentAccount(p)` (auth_account without secrets), `hrOrgId(p)` (401), `isPlatformAdmin(p)`, `currentPrincipal(p)`, `isHrAdmin(p)`, `requireHrAdmin(p)` (401 / 403 `Only HR admins can do this.`).

### approvers.ts — for the request engine

- `resolveApprovers(orgId, employeeUserId, workflowType: 'LEAVE'|'OVERTIME'|'ATTENDANCE'|'HR_REQUEST', db?, day?)` →
  `[{level, approverId, originalApproverId, source}]` level 1 first: org workflow → assigned managers → HR-admin
  fallback; delegations in effect on `day` (default today) applied on every path; duplicates and the employee
  dropped (except a company's only HR admin, `source: 'self-top-admin'`); 404 `Employee not found.` for another company.
- `isDelegateFor(orgId, delegateUserId, delegatorUserId, workflowType, day?, db?)` — active delegation (chain ≤ 5 hops).
- `delegatorsOf(orgId, delegateUserId, workflowType, day?, db?)` → users.id[] this person decides for (for "my approvals").
- `canActFor(orgId, actorUserId, approverUserId, workflowType, day?, db?)` — approver or their delegate.
- `delegateOf(orgId, approverId, type, day, db?)` (approval-workflow-service) — follows delegations from one approver.

### Org (FindLevelManager, ApprovalWorkflowService, OrgScope, OrgSupport, OrgTreeRules)

- find-level-manager.ts: `getApprovers(user, type, day?, db?)` (workflow → managers → fallback), `fallbackApprovers(user)`, `getAllManagers(userId)`.
- approval-workflow-service.ts: `requestType(t)`, `resolve(employee, type, day?, db?)`, `preview(p, userId, type)`, `list(p)`, `save(p, id|null, body)`, `deleteWorkflow(p, id)`, `delegations(p)`, `saveDelegation(p, id|null, body)`, `deleteDelegation(p, id)`.
- org-scope.ts: `Reach`, `scopeOf(me)`, `reachOf(me)`, `mine(p)`, `everyone`, `seesUser(reach, user)`, `seesUnit(reach, unitId)`, `filter(p, users)`, `requireSees(p, userId)` (403).
- org-support.ts: `PERM_ORG|JOBS|EMPLOYEES|WORKFLOWS`, `me`, `orgId`, `requireOrgPermission(p, perm)`, `ownUser`, `ownUnit(orgId, id)` (404 `Unit not found.`), `units(orgId)`, `buildTree`, `tree(orgId)`, `log(actor, orgId, entityType, entityId, action, detail, db?)`, `text(body, key)`, `longVal(body, key)`.
- org-tree-rules.ts (pure): `ORG_UNIT_TYPES`, `isOrgUnitType`, `mayBeUnder`, `whyNotMove`, `ancestors`, `childrenOf`, `subtree`, `nearestHead`, `nearestHeadOfType`, `reorder`.

### policy — company-rule-service.ts (CompanyRuleService)

- `RULES`, `AREAS`, `PENALTY_OFF|WARN|DEDUCT`; `num(orgId, area, key, db?)`, `nums(orgId)` (all values in one query), `all(p)`, `save(p, area, body)`.

### Email — email-service.ts / email-templates.ts (EmailService + Thymeleaf)

- `sendEmail(to, subject, text)` (throws on SMTP failure), `sendEmailAfterCommit` / `sendEmailInBackground` (never throw).
- `sendHtmlEmail(to, subject, 'email/<template>', model)` — templates: device-approved-to-user, device-request-to-hr, leave-approval-to-user, multi-device-setting-changed, overtime-approval-to-user (same HTML; values escaped; `appUrl`/`appAdminUrl` default to APP_FRONTEND_URL).
- `renderEmailTemplate(name, model)`, `esc(v)`, `EMAIL_TEMPLATE_NAMES`.

### Async — service-async.ts (ServiceAsync)

- `runSafely(label, fn)`, `runAllSafely({label: fn})` — await + log, never throw.
- `sendBulkLeaveApprovalEmailAsync(orgId, formRequestIds, db?)` — decision email to each sender of LEAVE/OVERTIME requests.
- `sendBulkNotificationAsync(orgId, formRequestIds, sender{id, profilePhoto}, db?)` — saves the old-style notification (request_id = form_request id) + FCM push to the sender.
- `notificationStatusOf(requestStatus)` (APPROVED→ACCEPTED, IN_APPROVAL→PENDING, PENDING→REQUEST…), `formatDdMmmYyyy`.
- Java `saveLeaveHistoryRecordAsync` is gone: history is `form_request_event`, written by the engine.

### Notifications — notification-service.ts, web-push-service.ts, firebase-messaging.ts

- Write: `savedUserNotification(NewNotification, db?)` (+ receivers), `addNotificationReceivers`, `setReceiverStatus`.
- Push: `pushToUsers(userIds, {title, body, image?, url?})` — FCM + web push, never throws (use this). `pushNotification({title, body, image, token[]})` → ApiResult (FCM multicast, Java messages). `deviceTokensOf(userIds)`.
- Read (NotificationController): `getAllNotificationsForUser(p, page, size, sort)`, `getNotificationById(p, id)` (raw DTO), `getNotificationsByDepartment(p, page, size)`, `markAllNotificationRead(p)`, `readNotificationById(p, id)`, `getNotificationMyRequest(p, page, size)`, `getAllNotifications(p)`, `countUnread(userId)`, `countRead(userId)`.
- Web push: `registerWebPushSubscription(p, req)`, `unregisterWebPushSubscription(p, endpoint)`, `sendWebPushNotification(req)`, `getWebPushPublicKey()`; low level `subscribe`, `unsubscribe`, `findByEndpoint`, `sendNotificationToUser(s)`, `sendNotificationToOrganization(orgId, req)`, `getPublicKey()`; `fcm()` → firebase Messaging | null.

### Files — file-system-storage-service.ts, file-upload-controller.ts (routes: app/api/files/\*\*)

- `ALLOWED_EXTENSIONS`, `validate(file)`, `store(file, username, companyId)` → stored name, `isImageFile(ext)`, `getFileExtension`, `megabytes`, `companyPrefixOf`.
- `loadAsResourceFromImage|FromTemporary(name)`, `loadAsResource(name)`, `load(name)` → key|null, `getByUrl(urlOrPath)`, `deleteFile(name)` — `StoredFile {filename, key, blob}`.
- Controller helpers: `serveFile(name)`, `handleFileUpload(req, user)`, `deleteFileOfCompany(name, user)`, `validateFilename`, `needsSandbox`.
- lib/server/storage.ts gained `fileExists(key)` and `getFileOrNull(key)`.

## Routes owned here

- `GET /api/files/{filename}` (public), `DELETE /api/files/{filename}`, `POST /api/files/upload` (multipart `file` / `files`), `GET /api/files/upload` (= serve "upload").
- `GET /api/cron/sync-users` — Bearer CRON_SECRET; schedule `0 0 * * *`.
