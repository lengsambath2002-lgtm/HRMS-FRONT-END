# Users: API and UI/UX audit (14 Dec 2026)

Playwright and code check of everything about users: sign-in, sign-up, profile, account, Employee
Management, profile changes, and the user APIs behind them. Local servers, test company Royal Group
(HR admin only). Calls aimed at another company used KOSIGN IDs and were read-only; no data was
changed. Items marked **(code)** were found by reading the code, because the test company has no
plain-employee login to try them with.

## Status (same day): all 11 items done

**Correction to items 1–3.** They were found by reading the controllers and services. I missed the
global `AdminAccessPolicy` in `JwtTokenFilter`. It already refuses plain employees on every `/admin`
route except the org pages and reading announcements; it needs `roles.manage` to change roles and a
manager role for `/team`. So a plain employee could **not** do items 1–3.

The real gap was narrower: someone with a custom role that has `roles.manage`, but who is not HR
admin, could give themselves (or anyone) the HR admin role, or take it away. That is now closed.
The checks added in the controllers stay as a second layer behind the policy.

| #   | Done                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `RoleService.requireCanSetBaseRoles`: changing roles needs `roles.manage`, and only an HR admin can give or remove HR admin. Unit test `RoleChangeAccessTest`.                                                                                                                                                                                                               |
| 2   | Both approver routes (`POST` and `PUT assign-managers`) need `employees.manage` or `workflows.manage`.                                                                                                                                                                                                                                                                       |
| 3   | User list, roles, contracts: `employees.manage` or `users.manage`. Leave balance and approvers: yourself, or the right permission. Overtime balance and salary import: `overtime.policy`. Team attendance: `attendance.manage`.                                                                                                                                              |
| 4   | The old department route returns 404 for any company ID except your own (or `mine`). A department carries only the company's id, name and code.                                                                                                                                                                                                                              |
| 5   | Forgot password and email-code sign-in give the same reply for an unknown ID, and a code for an unknown ID is "incorrect". The masked email only goes back to that account's own signed-in user. `/v1/auth/users/{id}` needs sign-in. The sign-in page no longer calls the lookups first. `/v1/empl/account/{id}` stays open (true or false only) because older apps use it. |
| 6   | Every framework error (wrong format, missing value, unreadable body, unknown path) has the `{status, statusCode, message}` shape with a plain message.                                                                                                                                                                                                                       |
| 7   | New names next to the old ones: `/attendance/me/present`, `/admin/user_management/contracts`; the web app and demo mode use them. `assign-manger` was already removed. Not renamed: the role path and `updatedAd` (the mobile app may read them).                                                                                                                            |
| 8   | Sign In stays enabled; an empty field turns red with "Enter your ID or email." / "Enter your password.". Same on the email-code tab.                                                                                                                                                                                                                                         |
| 9   | The account button has a name ("Account menu").                                                                                                                                                                                                                                                                                                                              |
| 10  | On phones the Employee Management tabs wrap to a second line.                                                                                                                                                                                                                                                                                                                |
| 11  | Theme button and its Light / Dark / Same as device menu are translated; the Khmer spam hint uses the Khmer word with (Spam) after it.                                                                                                                                                                                                                                        |

Tests: `e2e/users.spec.ts` (13 tests). It uses a test employee `e2e.employee` whose email is on the
reserved `.invalid` domain, signs in as it, and turns it off again at the end.

Still open:

- A wrong password for a real account says how many tries are left; an unknown ID does not. So
  the sign-in reply still tells real IDs apart. Changing it means losing the warning before a lock.
- `/v1/empl/account/{id}` (see 5).
- Errors from the security filter itself (403 from `AdminAccessPolicy`, 401) still use Spring's
  own shape.

The original findings follow.

## Fix first (security)

| #   | Problem                                                                                                                                                                                                                                                                                                                                                                                                                                               | Who can do it                                                                                                | Fix                                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `PUT /admin/user_management/update/user/{loginIds}/role/{role}` has no role check **(code)**. It keeps to the caller's company, but never checks the caller is HR.                                                                                                                                                                                                                                                                                    | Any signed-in employee can make themselves `HR_ADMIN`.                                                       | Require HR (`requirePermission` for employee management) in `UserService.updateRole`. Add a test: an employee gets 403.                                                                                        |
| 2   | `PUT /admin/manage-user/{loginId}/assign-managers` has no role check **(code)**. The `POST` version has one.                                                                                                                                                                                                                                                                                                                                          | An employee can change their own approver, then get their leave and overtime approved by someone they chose. | Same check as the `POST` route, in `updateAssignManagers`.                                                                                                                                                     |
| 3   | Several `/admin` reads only check the company, not the role **(code)**: the user list with emails and phones (`/admin/user_management/users`, `get/all/user/role/{role}`), any colleague's leave balance (`/admin/leave_balance/get/leave_balance/{userId}`), everyone's overtime balance (`/admin/overtime_balance/users`), team attendance (`/team/attendance/daily`, `/ledger`), salary import (`/admin/salary-import/upload`, `export-overtime`). | Any employee can read colleagues' personal and pay-related data.                                             | One rule in `SecurityConfiguration`: `/admin/**` needs an HR or manager role, with a short allow-list for the reads employees really use (for example the org chart). Then a check per route for finer rights. |

Nothing leaked across companies: the reads that take a user, unit or company ID return 404, or
return the caller's own company's data. No password hash, code or secret is in any reply.

## Should fix (smaller)

4. **`GET /admin/department/organization/{organizationId}` ignores the ID in the URL** and always
   returns your own company. That's safe, but it misleads, and it breaks the rule "never trust a
   company ID from the URL". Remove the parameter. Each department also carries the whole company
   record (map position, Google domains, machine sync settings); send only the department fields.
5. **Anyone can find out which IDs exist.** Forgot password answers "This user is not registered
   yet."; `GET /v1/auth/users/{id}` (no sign-in needed) returns the ID and a masked email; and
   `GET /v1/empl/account/{id}` answers true or false. Fix:

   - Forgot password: always answer "If this account exists, we sent a code to its email."
   - `/v1/auth/users/{id}`: require sign-in, or remove it if the web app no longer uses it.

   Sign-in itself is fine: "Invalid ID or password."

6. **Errors come in two shapes.** The old routes return Spring's own text ("Failed to convert
   'userId' with value: 'abc'") in a different JSON shape from the newer ones (`message`). Send every
   error through one handler in the `{status, message}` shape, with a plain message.
7. **Old route names**: `assign-manger`, `AttendenceByUser`, `getAllContract`, `/update/user/{ids}/role/{role}`
   (data in the path), `updatedAd`. Move them to the `/v1/...` style when they're next touched,
   keeping the old paths until the web and mobile apps stop using them.

## UI/UX

8. **Sign In is greyed out until both fields are filled, and nothing says why.** Keep it enabled
   and show "Enter your ID or email" / "Enter your password" under the empty field.
9. **On a phone, the profile picture button at the top right has no name** for screen readers. Add
   `aria-label` ("Account menu").
10. **On a phone, the Employee Management tabs are cut off** ("Employees · Departments · Accounts &
    s…"), with no hint that they scroll. Add a fade at the edge, or use a dropdown under 640 px.
11. **English left in Khmer**: the theme button's label "Toggle theme" (every page), and "Spam" on
    the approval page (`/approval`). Add both to `messages.ts`.

## Checked and fine

- No console errors on any page; no sideways scrolling at 390 px; every input has a label.
- Password fields use `current-password` / `new-password`, so password managers work. There's a
  show-password button and a Forgot password link.
- Signed-out calls to user and admin routes get 401.
- Changing your own password needs the emailed code and only works on your own account.
- Codes: 30 seconds before a new one can be sent, and a limit on wrong tries.
- Load time after the first compile is 1.5 to 4 s on the dev server. The first visit to each page
  takes 6 to 14 s while the dev server compiles it; a production build won't have that.

## Tests to add with the fixes

- An employee account (made in the test, then turned off) calls the `/admin` routes from items 1–3
  and gets 403. The same calls as HR still work.
- Forgot password with an unknown ID gets the same answer as with a real one.
- The phone layout of Employee Management shows that the tabs scroll; the avatar has a name.
