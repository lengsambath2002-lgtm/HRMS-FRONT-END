# lib/server/account — sign-in accounts (port of Java `auth/`)

Plain functions. Methods that read the security context in Java take the signed-in `Principal` (`p`) first.
Errors are `ApiError`s with the Java message and status. Never log passwords, codes, tokens or TOTP secrets.

## account-admin-service.ts (AccountAdminService) — used by the employee module too

| Export                                            | Java                                 | Notes                                                                                                                                                                                                                                                      |
| ------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listAccounts(p)`                                 | listAccounts                         | HR only (401/403 "Only HR admins can do this.")                                                                                                                                                                                                            |
| `assertHrAdmin(p)`                                | assertHrAdmin                        |                                                                                                                                                                                                                                                            |
| `accountCounts(p)`                                | accountCounts                        | `{pendingSignups, lockedAccounts}`                                                                                                                                                                                                                         |
| `lockedAccounts(p)`                               | lockedAccounts                       |                                                                                                                                                                                                                                                            |
| `accountDetail(p, loginId, orgId)`                | accountDetail                        | full view for HR of that company, else `{userId, eml(masked)}`                                                                                                                                                                                             |
| `isActiveAccount(p, loginId, orgId)`              | isActiveAccount                      | boolean                                                                                                                                                                                                                                                    |
| `approve(p, userId)`                              | approve                              | `{userId, emailSent, temporaryPassword?}`; email sent after commit                                                                                                                                                                                         |
| `requirePendingRequest(p, userId)`                | requirePendingRequest                | 404 / 409                                                                                                                                                                                                                                                  |
| `adminResetPassword(p, userId)`                   | adminResetPassword                   |                                                                                                                                                                                                                                                            |
| `createLoginForEmployee(user, db?)`               | createLoginForEmployee               | `user`: `EmployeeProfile` (core `UserRow` fits). Without `db` it runs its own transaction and sends the email. With your `tx` it returns `{..., mail}`: **call `await result.mail()` after your transaction commits** (and strip `mail` before answering). |
| `syncAccountProfile(user, previousUserId, db?)`   | syncAccountProfile                   | keeps login ID, name, email, phone, position, emp no, dept, enabled in step                                                                                                                                                                                |
| `loginStatuses(orgId, db?)`                       | loginStatuses                        | `{ [lower-case loginId]: 'PENDING' \| 'DISABLED' \| 'LOCKED' \| 'NO_PASSWORD' \| 'MUST_CHANGE_PASSWORD' \| 'ACTIVE' }`                                                                                                                                     |
| `platformResetPassword(p, orgId, userId, reason)` | platformResetPassword                | platform admins; records RESET_PASSWORD                                                                                                                                                                                                                    |
| `removeRequest(p, userId)`                        | removeRequest                        |                                                                                                                                                                                                                                                            |
| `removeAuth(p, userId)`                           | removeAuth                           |                                                                                                                                                                                                                                                            |
| `deleteOwnAuth(p, userId, orgId, code)`           | deleteOwnAuth                        |                                                                                                                                                                                                                                                            |
| `resetLock(p, userId)`                            | resetLock                            |                                                                                                                                                                                                                                                            |
| `provisionMissingAccounts()`                      | provisionMissingAccounts             | all companies, one INSERT … SELECT                                                                                                                                                                                                                         |
| `provisionMissingAccountsForMyCompany(p)`         | provisionMissingAccountsForMyCompany | HR only                                                                                                                                                                                                                                                    |
| `generateTemporaryPassword()`                     | generateTemporaryPassword            |                                                                                                                                                                                                                                                            |
| type `EmployeeProfile`                            | User                                 | `{loginId, organizationId, fullName, name?, email, phone, position, internalId, activeStatus, department?: {departmentCode, name}}`                                                                                                                        |

## Other files

- `local-auth-service.ts` (LocalAuthService): `loginWithPassword`, `loginWithOtp`, `loginWithTotp`, `loginWithGoogle`,
  `sendOtp`, `confirmOtp`, `resetPassword`, `changeOwnPassword`, `currentSession`, `resolve`, `provisionFromUser`,
  `assertApprovedAndEnabled`, `validatePasswordStrength`, `splitDomains`, `findEmployee`, `PURPOSE_LOGIN|RESET`.
- `auth-codes.ts` (AuthCodes): `issueCode`, `verifyCode`, `saveProof`, `purgeExpiredOtps`.
- `totp-service.ts` (TotpService): AES-256-GCM with key SHA-256(`APP_AUTH_TOTP_KEY` or `JWT_SECRET`) — Spring's format.
- `authenticator-service.ts`, `google-id-token-service.ts`, `signup-service.ts`, `setup-service.ts`,
  `user-password-service.ts`, `auth-account-bootstrap.ts` (`ensureAuthBootstrap()`, once per instance).
- `auth-account-repo.ts`: `AuthAccountRow`, finders, `updateAccount`, `insertAccount`, status constants.
- `passwords.ts` (bcryptjs, `$2a$`), `auth-text.ts`, `auth-time.ts`, `config.ts` (env), `batch-results.ts`,
  `route-helpers.ts`, `optional-principal.ts`.

## Env vars

`GOOGLE_CLIENT_ID` (empty = Google sign-in off), `APP_AUTH_TOTP_KEY` (default `JWT_SECRET`, raw text),
`APP_AUTH_MAX_FAILED_ATTEMPTS` (5), `APP_AUTH_OTP_TTL_MINUTES` (5), `APP_AUTH_OTP_MAX_ATTEMPTS` (5),
`APP_AUTH_OTP_RESEND_SECONDS` (30), `APP_AUTH_PASSWORD_CHANGE_WINDOW_MINUTES` (15), `PLATFORM_SESSION_HOURS` (8),
`SETUP_CODE` (first-run setup; default derived from `JWT_SECRET`, printed in the log),
`APP_PLAN_TRIAL_DAYS` (30), `APP_PLAN_TRIAL_EMPLOYEE_LIMIT` (50), `APP_COMPANY_RETENTION_DAYS` (30).
