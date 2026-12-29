# E-HRMS UI/UX review and redesign brief

Stage 1 of 3, written 2026-12-28 by the `ui-ux-designer` agent. This review comes from reading the code on branch
`feat/nextjs-backend`; the app was not run. **This file is the only brief for stages 2 and 3.** Read all of
§3 (design system) and the section of §5 for your package before you change anything.

Hard rules for every later stage:

- No behaviour or API changes. Keep every feature, permission and route.
- No new npm packages. Use only libraries already installed.
- Every visible string goes in `lib/i18n/messages.ts`, in both English and Khmer (`km: Messages` makes tsc enforce the same keys).
- The app must work on phones (BottomNav, 390px wide, nothing scrolls sideways) and on computers (sidebar).
- Read `.team/PROJECT.md` first. Commit or push only when your task says so.

Contents: 1 Inventory · 2 Findings · 3 Design system · 4 Page layout patterns · 5 Implementation plan ·
6 Assumptions

---

## 1. Inventory

Who can open what:

- **Roles** (see `lib/server/access-policy.ts`): `HR_ADMIN`, `MANAGER_ADMIN`, `CEO`, `USER`.
- **Company-role permissions** (`*.manage`, `*.policy`, `settings.manage`, `roles.manage`) map to menu labels in
  `PERMISSION_NAV` (`features/employees/api/management.ts:462`).
- **Platform admin** (`platformAdmin` in the profile) adds the `companies` menu.
- **Route guards:** `components/layout/RouteAccessGuard.tsx` guards `/admin/**` and `/platform/**` by menu label.
- **Device rules** (`lib/device.ts`):
  - `snp` (Settings) is desktop only.
  - `/checkin` is phone only.
  - The sidebar hides `checkin` on desktop.
- **Menu labels and routes** are defined in `constants/data.ts`.
- **Sidebar sections** are defined in `components/dashboard-nav.tsx:288`:
  - Workspace
  - Approvals
  - People
  - Company
  - Platform
- **Phone tab bar** (`components/layout/BottomNav.tsx`), left to right:
  1. Summary
  2. Attendance
  3. Scan
  4. Request
  5. Approve, or My profile for people who don't approve anything

### 1.1 Auth and public (no app shell; `features/auth/components/AuthShell.tsx`)

| Route                  | File                                    | Who                                                        | Purpose                                                      |
| ---------------------- | --------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ |
| `/signin`              | `app/(auth)/signin/page.tsx`            | Public                                                     | Password / email-code / Google sign-in, 2FA, forgot password |
| `/signin/google-app`   | `app/(auth)/signin/google-app/page.tsx` | Public (mobile app hand-off)                               | Google sign-in that returns the token to the app             |
| `/signup`              | `app/(auth)/signup/page.tsx`            | Public                                                     | Choose company vs employee sign-up                           |
| `/signup/company`      | `app/(auth)/signup/company/page.tsx`    | Public                                                     | 3-step company registration                                  |
| `/signup/employee`     | `app/(auth)/signup/employee/page.tsx`   | Public                                                     | Join with company code, email OTP, department                |
| `/setup`               | `app/(auth)/setup/page.tsx`             | Public, only while setup is required                       | First-run company + platform admin                           |
| `/approval`            | `app/(auth)/approval/page.tsx`          | Public                                                     | "Waiting for HR approval"                                    |
| `/checkin-display?l=`  | `app/checkin-display/page.tsx`          | HR opens it from `LocationsPanel.tsx:165` (no route guard) | Full-screen rotating QR for a kiosk                          |
| `/offline`             | `app/offline/page.tsx`                  | Anyone                                                     | Server unreachable (good pattern, keep)                      |
| 404                    | `app/not-found.tsx`                     | Anyone                                                     | Not found                                                    |
| `/term_and_conditions` | `app/term_and_conditions/page.tsx`      | Public                                                     | Terms (English only, differs from `TermsModal`)              |

### 1.2 Employee workspace (everyone signed in)

| Route                 | File                                                                                                                                                                                                                                                     | Who                                                                             | Purpose                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `/`                   | `app/(summary)/page.tsx` (+ `features/attendance/components/TodayCheckIn.tsx`, `AttendanceCard.tsx`, `features/calendar/components/CalendarListComponent.tsx`, `features/board/components/BoardPreview.tsx`)                                             | All                                                                             | Dashboard: today, leave balances carousel, overtime, team leave, latest posts     |
| `/summary/attendance` | `app/(summary)/summary/attendance/page.tsx`                                                                                                                                                                                                              | All                                                                             | My attendance per month                                                           |
| `/checkin`            | `app/(summary)/checkin/page.tsx`                                                                                                                                                                                                                         | All, phone only                                                                 | Clock, next action, today's punches, allowed places                               |
| `/calendar`           | `app/(summary)/calendar/page.tsx`, `features/calendar/components/EventDialog.tsx`                                                                                                                                                                        | All; `directory.canManage` adds holiday sync and Event/Holiday types            | Month calendar with layers, upcoming list                                         |
| `/board`              | `app/(summary)/board/page.tsx`, `features/board/components/*`                                                                                                                                                                                            | All; `canManage` / `canPost` / per-post `canEdit` from the server               | Company news (rules in `docs/ui-ux/README.md`)                                    |
| `/requests`           | `app/(summary)/requests/page.tsx` → `features/requests/components/MyRequestsHub.tsx` → `MyRequests.tsx` (+ `forms/NewFormRequest.tsx`, `forms/FormFiller.tsx`, `features/leave/components/addLeave.tsx`, `features/overtime/components/addOverTime.tsx`) | All                                                                             | My leave / overtime / HR-form requests, and "New request"                         |
| `/profile`            | `app/(summary)/profile/page.tsx` → `features/profile/components/MyProfile.tsx`                                                                                                                                                                           | All                                                                             | Own profile; personal fields go to HR as a change request                         |
| `/account`            | `app/(summary)/account/page.tsx`                                                                                                                                                                                                                         | All (phone version of the avatar menu)                                          | Settings list: account, preferences, more, log out                                |
| `/admin/organization` | `app/(summary)/admin/organization/page.tsx` (+ `features/org/components/OrgOverview, OrgChart, OrgTable, ReportingView`)                                                                                                                                 | All (forced visible); editing follows `departments.manage` / `employees.manage` | Overview / chart / table / reporting tabs                                         |
| Header (all pages)    | `components/layout/header.tsx`, `features/notifications/components/NotificationPanel.tsx`                                                                                                                                                                | All                                                                             | Top bar, notifications, account menu with password / 2FA / remove-account dialogs |

### 1.3 Approvals (managers, HR)

| Route                    | File                                                                                                                                                               | Who                                                                                    | Purpose                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------- |
| `/approvals`             | `app/(summary)/approvals/page.tsx`                                                                                                                                 | Redirects to the first allowed Approve tab (`firstApprovalPath`)                       | Entry point                                   |
| `/admin/requests`        | `app/(summary)/admin/requests/page.tsx` → `ApprovalsHub kind="requests"` → `ApprovalsInbox.tsx`, `RequestDialog.tsx`                                               | `leavems` or `otms`; company scope needs HR or those menus; delete/edit/reopen HR only | Inbox: single and bulk decide, export, detail |
| `/admin/profile-changes` | `app/(summary)/admin/profile-changes/page.tsx` → `ApprovalsHub kind="profile"` → `features/profile/components/ProfileChangesReview.tsx`                            | `profilechanges` (HR)                                                                  | Approve / reject personal-data changes        |
| `/admin/signups`         | `app/(summary)/admin/signups/page.tsx` → `ApprovalsHub kind="signup"` → `SignupRequests.tsx`                                                                       | `employees`                                                                            | Approve / reject people who signed up         |
| `/admin/attms`           | `app/(summary)/admin/attms/page.tsx` → `features/attendance/components/TeamAttendance.tsx`                                                                         | `attms` (`attendance.manage`)                                                          | Team attendance totals, export, machine sync  |
| `/admin/attms/[empl_id]` | `app/(summary)/admin/attms/[empl_id]/page.tsx` → `features/attendance/components/attendanceDetail.tsx` (+ `features/schedule/components/UpdateWorkHoursModal.tsx`) | `attms`; edit HR only                                                                  | One employee's attendance                     |

### 1.4 People and company setup (HR / permission holders)

| Route              | File                                                                                                                                                              | Who                                                                                                                                                | Purpose                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `/admin/employees` | `app/(summary)/admin/employees/page.tsx` (Accounts tab: `features/employees/components/UserAccountsPanel.tsx` → `features/summary/components/details/client.tsx`) | `employees`; Employees and Departments tabs need `employees.manage`; Accounts needs `users.manage`. Tabs a user can't use are disabled, not hidden | Employee records, legacy departments, join code, accounts |
| `/admin/ums/[id]`  | `app/(summary)/admin/ums/[id]/page.tsx` → `features/employees/components/userManagementDetail.tsx` (+ `update-user-info.tsx`)                                     | Reached from Accounts (`users.manage`)                                                                                                             | One account: approve, update, reset password              |
| `/admin/snp`       | `app/(summary)/admin/snp/page.tsx`, `features/operations/components/OpsShell.tsx` and children                                                                    | `snp`; each section needs its own permission (company, work, org, forms, roles, leave, overtime, attendance)                                       | Settings and HR operations (desktop only)                 |
| `/admin/company`   | `app/(summary)/admin/company/page.tsx` → `features/settings/components/CompanyInfo.tsx`                                                                           | Linked from `/account` when `snp` is allowed                                                                                                       | Company info on a phone                                   |

The Settings sections and the components they render:

| Section        | Rendered by                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Company        | `CompanyInfo`, `CompanyBranding`                                                                                                                                                                                               |
| Work           | `features/policies/components/CompanyPolicies.tsx` (Google domains)                                                                                                                                                            |
| Org            | `OrgStructure`, `JobCatalog`, `WorkflowsView`, `ApproveLineManager`, `UnitDialog`, `AssignmentDialog`, `PeopleDialogs`, `ManagerModal`                                                                                         |
| Forms          | `features/requests/components/forms/RequestFormsManager.tsx`, `FormEditor.tsx`                                                                                                                                                 |
| Roles          | `RolesSettings`, `CompanyAdmins`                                                                                                                                                                                               |
| Leave ops      | `LeaveOperations` → `features/leave/components/LeaveBalancesTable.tsx`, `features/settings/components/CompanyLeaveTypes.tsx`, `RulePolicy`                                                                                     |
| Overtime ops   | `OvertimeOperations` → `features/overtime/components/OvertimeBalancesView.tsx`, `JobTypesPanel.tsx`, `features/schedule/components/MonthWorkingDaysView.tsx`, `features/salary/components/OvertimePayroll.tsx`                 |
| Attendance ops | `AttendanceOperations` → `features/attendance/components/ExceptionsPanel.tsx`, `features/checkin/components/MethodsPanel.tsx`, `LocationsPanel.tsx`, `MachineScan.tsx`, `features/schedule/components/ScheduleKindsDialog.tsx` |

### 1.5 Platform (platform super admin)

| Route                      | File                                                                                                                          | Purpose                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `/platform/companies`      | `app/(summary)/platform/companies/page.tsx` (+ `features/platform/components/PlatformActivityList.tsx`, `PlatformAdmins.tsx`) | Status counts, sign-ups chart, company table and phone cards, actions, activity, admins |
| `/platform/companies/[id]` | `app/(summary)/platform/companies/[id]/page.tsx`                                                                              | One company: plan, figures, HR admins, org tree, history, export, close                 |

### 1.6 Codebase facts the plan depends on

All counts are over `app/**` (excluding `app/api`), `components/**` and `features/**`.

| Fact                                               | Count                                                                                                                                                                                   |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Files importing **NextUI** (`@nextui-org/react`)   | **74**. The real primitive kit: Button 60, Input 42, Modal 39, Select 23, Textarea 14, Switch 14, Table 10, Checkbox 10, Chip 8, Tabs 5.                                                |
| Files importing **shadcn/Radix** `components/ui/*` | `skeletons` 53, `confirm` 33, `button` 15, `dialog` 9, `input`/`select`/`tabs`/`card` 2 each, `table`/`sheet` 1 each. `alert-dialog` 0.                                                 |
| Files importing **Chakra**                         | 2: `app/(auth)/signin/page.tsx` (PinInput) and `components/layout/header.tsx` (PinInput)                                                                                                |
| Files importing **MUI**                            | 0 (installed, unused)                                                                                                                                                                   |
| Icon libraries                                     | iconsax-react 72 files, lucide-react 28, plus Radix icons and inline SVGs                                                                                                               |
| Raw hex literals in TSX                            | **384**. Top: `#596AF4` ×93, `#9CA3AF` ×31, `#4F46E5` ×18, `#E4E4E7` ×17. `features/summary/components/details/client.tsx` alone has 38, `features/org/components/OrgStructure.tsx` 33. |
| `text-gray-400`                                    | 212 uses. Below WCAG AA on white (2.5:1).                                                                                                                                               |
| `text-[10px]` / `text-[11px]`                      | 96 uses                                                                                                                                                                                 |
| `truncate` / `whitespace-nowrap`                   | 118 / 41 uses                                                                                                                                                                           |
| Radius classes                                     | `rounded-lg` 191, `rounded-full` 173, `rounded-xl` 162, `rounded-2xl` 104, `rounded-md` 50, `rounded-[…]` 34                                                                            |
| Shadow classes                                     | `shadow-sm` 78, `shadow` 35, `shadow-lg` 31, `shadow-md` 14, `shadow-xl` 12                                                                                                             |
| Translation systems                                | 3: `t()` from `messages.ts` (correct), plus `tx()` from `lib/i18n/tableKm.ts` and `tl()` in `details/client.tsx`                                                                        |
| Dark mode                                          | Exists: `next-themes`, `ThemeToggle` in the header dropdown, `ThemeSwitcher` on `/account`, 1153 `dark:` classes. Many gaps are listed in §2.                                           |

---

## 2. Findings

- P1 = broken, confusing or inaccessible (WCAG 2.1 AA fail, untranslated text, unusable on phone).
- P2 = inconsistent.
- P3 = polish.

The "WP" column says which stage-3 work package (§5) owns the fix; F = stage 2 (foundation).

### 2.1 Cross-cutting (foundation, stage 2)

| #   | P   | Where                                                                                                                                                                                                                                                               | Problem                                                                                                                                                                                                                                                                                                                                                                                                           | Fix                                                                                                                                                                                                                                                                                                           | WP  |
| --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| F1  | P1  | `app/globals.css:1130-1133`                                                                                                                                                                                                                                         | `input:focus { outline: none !important; box-shadow: none !important }` hides keyboard focus on every input app-wide, NextUI included (WCAG 2.4.7)                                                                                                                                                                                                                                                                | Delete it. Add a global `:focus-visible { outline: 2px solid #6366F1; outline-offset: 2px }` in `@layer base`; components may replace it with their own ring.                                                                                                                                                 | F   |
| F2  | P1  | `app/globals.css:478-482`                                                                                                                                                                                                                                           | `html *, html *::before, html *::after { border-color: hsl(var(--border)) !important }` overrides **every** coloured border utility: error borders, `focus:border-indigo-*`, selected cards, board colours. Focus and error states silently turn grey.                                                                                                                                                            | Delete it. `@layer base { * { @apply border-border } }` (globals.css:462) already sets the default. Re-check the dark pagination rule (484-488) afterwards.                                                                                                                                                   | F   |
| F3  | P1  | `app/globals.css:396-458`, `tailwind.config.js:93`                                                                                                                                                                                                                  | `--primary` is shadcn near-black (`240 5.9% 10%`); `nextui()` has no theme, so NextUI `color="primary"` is NextUI blue. Screens therefore show four different "primary" colours: `#596AF4` (93×), `bg-indigo-600`, `bg-blue-500`, and near-black / NextUI blue. `#596AF4` with white text is **4.38:1** (fails AA), and it is used for buttons in `components/ui/confirm.tsx:83`, `addLeave.tsx:1157` and others. | Use the tokens in §3.1. Set `--primary` to indigo-600, theme `nextui()` with the same values, add a `brand` colour, and forbid `#596AF4` on text or button fills.                                                                                                                                             | F   |
| F4  | P1  | `components/ui/dialog.tsx:55`                                                                                                                                                                                                                                       | The close button has `focus:ring-0` (invisible focus), `opacity-50`, a 24px target and a hard-coded English sr-only "Close". It is also missing phone sheet behaviour and a scroll body.                                                                                                                                                                                                                          | Spec in §3.5 (Dialog)                                                                                                                                                                                                                                                                                         | F   |
| F5  | P1  | `components/ui/button.tsx:6,24-27`                                                                                                                                                                                                                                  | The focus ring is `ring-1 ring-ring` (near-black, 1px). Radius is mixed (`rounded-full` default, `rounded-md` for sm/lg). Size `icon` is empty (no size). The default variant is near-black.                                                                                                                                                                                                                      | Spec in §3.5 (Button)                                                                                                                                                                                                                                                                                         | F   |
| F6  | P1  | `app/globals.css:1`                                                                                                                                                                                                                                                 | Inter and Kantumruy Pro load through a render-blocking Google Fonts `@import` (no offline support in the Capacitor app). `.montserrat-head` (1115) asks for Outfit, which is never loaded.                                                                                                                                                                                                                        | Use `next/font/google` (§3.2). Delete the `@import` and `.montserrat-head`.                                                                                                                                                                                                                                   | F   |
| F7  | P1  | `components/dashboard-nav.tsx:196`                                                                                                                                                                                                                                  | Sidebar section labels are `text-[11px] text-gray-400 uppercase` (2.5:1; uppercase does nothing for Khmer)                                                                                                                                                                                                                                                                                                        | `text-xs font-semibold text-gray-500`, uppercase only for `:lang(en)`                                                                                                                                                                                                                                         | F   |
| F8  | P1  | `components/dashboard-nav.tsx:245`; `BottomNav.tsx:102,120`                                                                                                                                                                                                         | Menu labels `truncate` Khmer text. Bottom-tab labels are 11px with `truncate`.                                                                                                                                                                                                                                                                                                                                    | Sidebar: `line-clamp-2 leading-tight`, with row `min-h-10 py-2`. BottomNav: 12px, `line-clamp-1`, and short Khmer labels (`nav.short.*` keys) if a label doesn't fit 72px.                                                                                                                                    | F   |
| F9  | P1  | `components/layout/sidebar.tsx:293-295`                                                                                                                                                                                                                             | The collapse toggle is 24px with a hard-coded English aria-label "Expand menu" / "Collapse menu"                                                                                                                                                                                                                                                                                                                  | `t('nav.expand')` / `t('nav.collapse')`; enlarge the hit area to 40px (`after:-inset-2`)                                                                                                                                                                                                                      | F   |
| F10 | P1  | `components/layout/header.tsx:1180-1186`                                                                                                                                                                                                                            | The leave-tips popover opens on mouse hover over an `<h2>` only. It can't be reached by keyboard or touch, and is announced as a heading.                                                                                                                                                                                                                                                                         | Use a `<button aria-label={t('leaveTip.title')}>` `IconButton` that opens on click; keep hover as an extra.                                                                                                                                                                                                   | F   |
| F11 | P1  | `components/layout/header.tsx:1449-1460` and the profile modal; `header.tsx:410`                                                                                                                                                                                    | Hard-coded English ("Department", `'ID (userId) is required.'`, …) and raw hex `text-[#666666]`, `text-[#000000]`                                                                                                                                                                                                                                                                                                 | Add `t()` keys and use tokens                                                                                                                                                                                                                                                                                 | F   |
| F12 | P2  | `components/layout/header.tsx` (1801 lines)                                                                                                                                                                                                                         | One file holds the top bar plus profile, password, OTP and remove-account dialogs. It uses Chakra `PinInput` (27), a NextUI Modal, and Radix dropdown/popover.                                                                                                                                                                                                                                                    | Split the dialogs into `components/layout/account/*.tsx` (same behaviour). Replace PinInput with the one-field OTP input (§3.5 Input).                                                                                                                                                                        | F   |
| F13 | P2  | `components/dashboard-nav.tsx:303`                                                                                                                                                                                                                                  | IA: "Manage Attendance" (`attms`) sits in the **Approvals** section, but it is a team report, not an approval. "Profile changes" merges into Approve, so the section mostly holds one item.                                                                                                                                                                                                                       | Sections: **Workspace** (Summary, Calendar, Board, Attendance, Check in, Request, Organization), **Approve** (Approve), **Team** (Team attendance `attms`, Employees `employees`), **Company** (Settings), **Platform**. Rename `nav.attms` to "Team attendance". Labels and order only; gating is unchanged. | F   |
| F14 | P2  | `components/ui/card.tsx:9`                                                                                                                                                                                                                                          | `Card` has no styles (`cn('', className)`), so every screen invents its own: `shadow-md` without a border on the dashboard, `border-gray-100/200` elsewhere, `rounded-xl` vs `rounded-2xl`.                                                                                                                                                                                                                       | Spec in §3.5 (Card)                                                                                                                                                                                                                                                                                           | F   |
| F15 | P2  | `components/management/PageHeader.tsx:44`                                                                                                                                                                                                                           | The icon tile uses raw `bg-[#E5F2FF]`; callers pass icons in `#596AF4`, `#4F46E5`, or none (account uses an unstyled lucide icon). There is no back link, breadcrumb or meta slot.                                                                                                                                                                                                                                | Spec in §3.5 (Page header)                                                                                                                                                                                                                                                                                    | F   |
| F16 | P2  | `PageHeader.tsx:59-105` `StatusPill`; `components/lists/ListControls.tsx:98-120` `RequestStatus`; `NotificationPanel.tsx:82-96`; `RequestDialog.tsx:44-51, 336-342`; `summary/attendance/page.tsx:345-375`; `ExceptionsPanel.tsx:82-87`; `TodayCheckIn.tsx:140-153` | At least 7 status-colour maps. **The same status gets different colours**: APPROVED is green+ring in lists and emerald in notifications; REJECTED is red vs rose; PENDING is amber vs sky.                                                                                                                                                                                                                        | One `lib/ui/status.ts` `statusTone()` plus `components/ui/badge.tsx` (§3.5 Badge). `StatusPill` and `RequestStatus` become thin wrappers.                                                                                                                                                                     | F   |
| F17 | P2  | `components/lists/ResponsiveList.tsx:421-443, 395-399, 207`; `ListControls.tsx:73`                                                                                                                                                                                  | Row action buttons and the "⋯" menu are about 28px tall; filter chips about 32px. On phones these are the main Approve/Reject and filter controls. The card `<dt>` labels are gray-400.                                                                                                                                                                                                                           | On phones (`<md`): actions and chips `min-h-10 px-4 text-sm`; labels gray-500                                                                                                                                                                                                                                 | F   |
| F18 | P1  | `components/pagination/Pagination.tsx:178-187, 207-219, 298-308, 333-343, 366-398, 166`                                                                                                                                                                             | Page numbers, the "…" jump and the rows-per-page menu are `<div>`/`<span>`/`<li onClick>`. Prev/next are `<a href="#">` "disabled" by `pointer-events-none`. The aria-label is hard-coded English. The file has 19 raw hex values and `tx()`.                                                                                                                                                                     | Rebuild on `<button>` (`aria-current="page"`, `disabled`) and a native `<select>`, with the same props                                                                                                                                                                                                        | F   |
| F19 | P2  | `components/lists/RequestFilters.tsx:12 selectCls`, `RequestTabs` 223-271                                                                                                                                                                                           | `RequestTabs` shows a red count badge beside `FilterChips`' neutral counts. `role="tablist"` / `radiogroup` have no arrow-key handling.                                                                                                                                                                                                                                                                           | Use Tabs and FilterChips from §3.5. Red only means "needs action".                                                                                                                                                                                                                                            | F   |
| F20 | P2  | `app/layout.tsx:45`                                                                                                                                                                                                                                                 | `<Toaster position="top-right" />` has no options. On phones it covers the top bar; toast styles are the library defaults.                                                                                                                                                                                                                                                                                        | Spec in §3.5 (Toast)                                                                                                                                                                                                                                                                                          | F   |
| F21 | P2  | `app/globals.css` (1138 lines)                                                                                                                                                                                                                                      | Dead or duplicate CSS: `.aaa` ripple ×2 (553-610, 779-840), `.containerss` / `.item-*` animations (992-1113), `.text` gradient, `.custom-scroll` ×2, the hard-coded `#f9fafb`/white sticky columns (98-130), the FullCalendar `--fc-today-bg-color: #d4d5f4`                                                                                                                                                      | Grep each class. Delete the unused ones; move the used ones to tokens.                                                                                                                                                                                                                                        | F   |
| F22 | P2  | Page wrappers (11 pages)                                                                                                                                                                                                                                            | Five different shells: `px-5 py-5` (employees:448, organization:88, snp:165, board:282, calendar:260), `px-4 py-5 sm:px-5` (company:14, platform), `ScrollArea p-4 pt-6 md:p-8` (ums/[id]:15), `ScrollArea max-w-xl` (account:46), `bg-gray-50` only on home (page.tsx:227)                                                                                                                                       | `components/layout/PageShell.tsx` (§3.5)                                                                                                                                                                                                                                                                      | F   |
| F23 | P2  | `components/ui/skeletons.tsx:21`; `features/org/components/common.tsx:270`; `ResponsiveList.tsx:352`                                                                                                                                                                | Good pieces live in the wrong places: `EmptyState` (org only, no dark text) and `ListError` (lists only). Empty and error states elsewhere are ad hoc (`no_data.svg`, a plain `<p>`, toast only).                                                                                                                                                                                                                 | Promote them to `components/ui/empty-state.tsx` and `components/ui/error-state.tsx` (§3.5)                                                                                                                                                                                                                    | F   |
| F24 | P2  | `components/ui/message-dialog.tsx`; `components/modal/ErrorModal.tsx`, `LoadingModal.tsx`                                                                                                                                                                           | Result popups compete with toasts. MessageDialog is used only by addLeave and addOverTime.                                                                                                                                                                                                                                                                                                                        | Keep the files but deprecate them in JSDoc; stage 3 switches callers to toast                                                                                                                                                                                                                                 | F   |
| F25 | P2  | `components/datecustom/*` (react-datepicker); `components/ui/time-picker*.tsx`                                                                                                                                                                                      | A second date-picker system next to NextUI `DatePicker` (which already follows the language through `NextUIProvider locale`). The time-picker triggers are `<div onClick>`.                                                                                                                                                                                                                                       | Use NextUI DatePicker/DateRangePicker. The time-picker trigger becomes a `<button>` (§3.5). Leave `datecustom` in place until stage 3 removes its last callers.                                                                                                                                               | F   |
| F26 | P1  | `app/(summary)/checkin/page.tsx:104`                                                                                                                                                                                                                                | The page root `mx-auto max-w-3xl p-4` has no scroll container, but `(summary)/layout.tsx` `main` is `overflow-hidden`. Content taller than the screen (places list) is cut off.                                                                                                                                                                                                                                   | Wrap it in `PageShell` (WP-B; the shell comes from F22)                                                                                                                                                                                                                                                       | B   |
| F27 | P3  | `components/tables/table/*.tsx`                                                                                                                                                                                                                                     | 4 inline-SVG icons duplicate iconsax                                                                                                                                                                                                                                                                                                                                                                              | WP-D removes the last import (`update-user-info.tsx:11`), then deletes the folder                                                                                                                                                                                                                             | D   |

### 2.2 Auth, account, public (WP-A)

| #   | P   | Where                                                                                                                                                     | Problem → fix                                                                                                                                                                                                                                         |
| --- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | P1  | `app/(auth)/signin/page.tsx:1028-1050`                                                                                                                    | "Resend code" is a `<div onClick>` inside a `<p>`, then a `<span onClick>`. → Make it one `<button type="button" disabled={mloading}>`.                                                                                                               |
| A2  | P1  | `signin/page.tsx:969-974, 1062-1067`                                                                                                                      | The 2FA and Forgot-password modals use `hideCloseButton` and have no Cancel button. → Show the close button and add "Back to sign in".                                                                                                                |
| A3  | P1  | `signin/page.tsx:991-1006` (Chakra PinInput)                                                                                                              | The 6 boxes have no label, an inline `#ccc` border and no focus style, and are about 300px wide. → Use one NextUI `Input` with `autoComplete="one-time-code" inputMode="numeric"`, as in `signup/company/page.tsx:325-338`. Removes Chakra from auth. |
| A4  | P1  | `app/(auth)/setup/page.tsx:59-198`                                                                                                                        | The whole page is English. The password toggle label is always "Show password". `PasswordRules` is not used. → Add `setup.*` keys, toggle the label, add `<PasswordRules>`.                                                                           |
| A5  | P1  | `features/auth/components/TermsModal.tsx:32-40`                                                                                                           | In dark mode the title is gray-800 on gray-800. → Use `text-foreground`.                                                                                                                                                                              |
| A6  | P1  | `app/term_and_conditions/page.tsx:9, 19-86`                                                                                                               | English only, different text from TermsModal, typo "Terms Privacy Policy", `Button` unused. → Make one `TermsContent` from the `termsModal.*` keys.                                                                                                   |
| A7  | P1  | `app/not-found.tsx:11-27`                                                                                                                                 | English only; `absolute` centring overlaps the shell. → Add `notFound.*` keys and copy the layout of `app/offline/page.tsx:22`.                                                                                                                       |
| A8  | P1  | `app/checkin-display/page.tsx:64, 105-111, 140, 143`                                                                                                      | With no `?l=`, the skeleton shows forever. The progress bar assumes 30 s. The countdown is `text-slate-400` 12px at kiosk distance. → Show an error state; use `left/period`; use slate-600 at text-base.                                             |
| A9  | P2  | `signin/page.tsx:1091-1107, 1017-1042`                                                                                                                    | The forgot modal skips `authPrimaryButton` / `authInputClassNames` and uses a hand-made spinner. Links use `text-primary` (near-black) and `text-blue-600`. → Use the presets; links `text-indigo-600`.                                               |
| A10 | P2  | `signup/employee/page.tsx:399-438`                                                                                                                        | Send-code and Verify buttons are hand-styled. "Resend in N s" squeezes the email field in Khmer. → Export `authSecondaryButton`; stack below `sm`.                                                                                                    |
| A11 | P2  | `approval/page.tsx:35,41`; `setup/page.tsx:95,176,178`; `signup/company/page.tsx:265,267,370`; `signup/employee/page.tsx:264,266,378`; `AuthShell.tsx:81` | Raw hex icon colours. → `color="currentColor"` plus a text class.                                                                                                                                                                                     |
| A12 | P2  | `signin:765,1169`; `signup/company:255`; `setup:170`                                                                                                      | The password eye toggle is copied 4×. → Make one `PasswordField` in `features/auth/components/`.                                                                                                                                                      |
| A13 | P3  | `AuthShell.tsx:273-295`                                                                                                                                   | `text-gray-400 uppercase tracking-wider` headings. → gray-500; no uppercase for Khmer.                                                                                                                                                                |
| A14 | P1  | `features/profile/components/MyProfile.tsx:483-563`                                                                                                       | The request-change sheet is a hand-built `role="dialog"`: no focus trap, Escape or backdrop close. → Use `components/ui/dialog` (sheet on phone).                                                                                                     |
| A15 | P1  | `MyProfile.tsx:62-63, 229-233, 299-303, 325`                                                                                                              | Inputs show focus by border colour only. Text-link buttons have no padding (<40px). → Use the shared Input and Button.                                                                                                                                |
| A16 | P2  | `MyProfile.tsx:195-555`; `account/page.tsx:49, 144-151, 157-209`                                                                                          | Hand-styled buttons and inputs. Account has its own `Section`/`Row`, MyProfile another `Section`. The account page icon is an unstyled lucide icon. → Use `SettingsSection` (§4.5) and the shared Button.                                             |

### 2.3 Home, attendance, check-in, calendar (WP-B)

| #   | P   | Where                                                                                                                                                                                         | Problem → fix                                                                                                                                                                                                                                                                                      |
| --- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | P1  | `app/(summary)/page.tsx:302-303`                                                                                                                                                              | Carousel arrows are 32px and cover the card edges. Sick and special leave hide behind slides even on desktop. → `lg:grid-cols-3` with no carousel on desktop; phone: swipe, 40px arrows and dots.                                                                                                  |
| B2  | P1  | `features/attendance/components/AttendanceCard.tsx:121-124, 233`                                                                                                                              | The whole card is an `onClick` div containing buttons. → Make the title a `<Link>` with a stretched `after:` overlay; keep the steppers outside it.                                                                                                                                                |
| B3  | P1  | `AttendanceCard.tsx:139, 249, 267`; `TodayCheckIn.tsx:165`                                                                                                                                    | Fixed `w-24` month label, `whitespace-nowrap uppercase tracking-widest`, tile labels `truncate text-[11px]`: Khmer overflows or is cut off. → `min-w-24`, wrap, `line-clamp-2`, 12px.                                                                                                              |
| B4  | P1  | `AttendanceCard.tsx:155,165,277`; `TodayCheckIn.tsx:132`; `checkin/page.tsx:182,214,246,264,282`; `calendar/page.tsx:325,339`                                                                 | `text-gray-400` for meaningful text. → gray-500 or 600.                                                                                                                                                                                                                                            |
| B5  | P1  | `features/calendar/components/CalendarListComponent.tsx:57, 283, 324-355, 396`                                                                                                                | The error is never rendered, so a failed load shows "No leave". The period Select has no label. The DateRangePicker is squeezed to `w-[20px]` (a mystery icon). "Select period" and "No Record" are English. → `ErrorState`, labels, a "Custom range" button.                                      |
| B6  | P1  | `app/(summary)/calendar/page.tsx:475-481`                                                                                                                                                     | The per-day "add" button is about 18px and `opacity-0` until hover, so touch users can't see it. → On phone, tap the day to add; elsewhere show it on focus or hover with a ≥40px target.                                                                                                          |
| B7  | P1  | `calendar/page.tsx:290, 432-530`                                                                                                                                                              | No phone layout. The 7-column grid has `text-[11px] truncate` bars in cells about 45px wide. → On phones, default to the agenda list; layers move to a sheet.                                                                                                                                      |
| B8  | P1  | `calendar/page.tsx:496-509, 683-691`                                                                                                                                                          | Read-only leave and holiday bars are focusable buttons that do nothing. → Make them `<div>`s, or open a read-only popover.                                                                                                                                                                         |
| B9  | P1  | `EventDialog.tsx:179, 230-244, 675-681`                                                                                                                                                       | English aria-label "Remove {name}" and fallback text. The type selector has no `aria-checked`. The remove icon is 14px. → `t()` keys, `role="radio"` / segmented Tabs, `IconButton`.                                                                                                               |
| B10 | P1  | `features/schedule/components/UpdateWorkHoursModal.tsx:168-727`                                                                                                                               | `<div onClick>` time triggers, labels without `htmlFor`, and about 15 English strings. → `TimePicker` button trigger, `FormField`, `t()`.                                                                                                                                                          |
| B11 | P1  | `features/attendance/components/attendanceDetail.tsx:575-595, 598, 686-707, 862-874`                                                                                                          | The DateRangePicker has no label and its error is force-hidden. Phones get no filter (`hidden sm:flex`). The lateness filter uses 11px buttons in an `h-7` box, shown by colour only. The edit icon button has no aria-label ("Update attendance" is English). → FilterChips, `IconButton`, `t()`. |
| B12 | P1  | `app/(summary)/checkin/page.tsx:149-169`                                                                                                                                                      | Check-in results have no `aria-live`. → `<div aria-live="polite">`.                                                                                                                                                                                                                                |
| B13 | P1  | `features/attendance/components/TeamAttendance.tsx:303`                                                                                                                                       | The Excel header gets a hard-coded " min". → `t('team.minutes')`.                                                                                                                                                                                                                                  |
| B14 | P2  | `TeamAttendance.tsx:316, 331-335, 346-417`; `MachineSyncButton.tsx:61-97`                                                                                                                     | Raw inputs with a local `ctl` class. The outline button is copied class for class. → Shared Input/Select and `Button variant="secondary"`.                                                                                                                                                         |
| B15 | P2  | `attendanceDetail.tsx:640-682` (and `details/client.tsx:1575-1620`)                                                                                                                           | A 40-line Excel SVG with 11 hex fills, icon-only. → `ExportButton` (iconsax `DocumentDownload` + `t('review.export')`).                                                                                                                                                                            |
| B16 | P2  | `#596AF4` in AttendanceCard:159,170,271,283; TeamAttendance:324; checkin:106; calendar:262; summary/attendance:288; attendanceDetail:605,702; `UpdateWorkHoursModal:626 (bg-blue-500) vs 724` | Brand drift. → Tokens.                                                                                                                                                                                                                                                                             |
| B17 | P2  | `page.tsx:229-236, 309`; `TodayCheckIn.tsx:128`; `CalendarListComponent.tsx:368`                                                                                                              | A dead `Tabs` wrapper, `gap-6` on a block element, `shadow-md` cards without border, a stray `cursor-pointer`. → The Card spec and the Dashboard pattern (§4.4).                                                                                                                                   |
| B18 | P2  | `summary/attendance/page.tsx:294, 345-375`; `TodayCheckIn.tsx:140-153`; `checkin/page.tsx:131-147`                                                                                            | An empty `<span/>` layout hack. Hand-made day-result chips without dark variants. → Badge with `statusTone`.                                                                                                                                                                                       |
| B19 | P2  | `app/(summary)/page.tsx:110,124,137`; `TeamAttendance.tsx:136,162`; `summary/attendance:162`                                                                                                  | Load errors end in `console.error`, a swallowed error or a toast, so the screen shows 0 or empty. → Inline `ErrorState` with Retry.                                                                                                                                                                |
| B20 | P3  | `checkin/page.tsx:228, 275`                                                                                                                                                                   | Rose for check-out and the location pin reads as an error. → Neutral or amber for check-out, indigo for places.                                                                                                                                                                                    |

### 2.4 Request and Approve (WP-C)

| #   | P   | Where                                                                                                             | Problem → fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | --- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | P1  | `features/leave/components/addLeave.tsx:959-964`; `addOverTime.tsx:791-796`                                       | An empty `<button>` in each approver chip: a focus stop with no name that does nothing. → Delete it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| C2  | P1  | `addLeave.tsx:167, 202, 637, 732, 735, 921-922, 971, 1087`; `addOverTime.tsx:803`                                 | English: "Used:", "Remaining:", "day(s) off", "Choose File", "No approver", toasts. → `rf.*` keys with plural-aware text.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| C3  | P1  | `addLeave.tsx:691-1063` (labels), `1069-1088` (file picker), `1116-1123` (remove file); `addOverTime.tsx:527-821` | Labels have no `htmlFor`. The attachment `<label>` can't be reached by keyboard. The remove-file icon has no label and is 26px. → `FormField`, a real button (as `FormFiller.tsx:313`), `IconButton`.                                                                                                                                                                                                                                                                                                                                                                              |
| C4  | P1  | `addLeave.tsx:709, 897, 905`; `addOverTime.tsx:708`                                                               | `w-[170px]` / `w-[120px] truncate` cut off Khmer leave-type names and durations. → `min-w-[170px] w-auto`, no truncate.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| C5  | P1  | `addLeave.tsx:1142-1173`; `addOverTime.tsx:872-903`                                                               | Footer buttons are h-8. While loading, the label is replaced by a `border-blue-600` spinner on `#596AF4` (invisible, and no accessible name). → `Button loading` (§3.5).                                                                                                                                                                                                                                                                                                                                                                                                           |
| C6  | P1  | `addOverTime.tsx:492-498, 513-518`                                                                                | The info button is 24px, gray-400 and opens on mouse hover only. In dark mode the popover is white text on a white background. → `IconButton` that opens on click; `dark:bg-gray-900`.                                                                                                                                                                                                                                                                                                                                                                                             |
| C7  | P1  | `features/notifications/components/NotificationPanel.tsx:58-75, 200, 542, 730, 766, 971-977, 1031`                | "No date", "Just now", `formatDistanceToNowStrict` with no locale, English month names, aria-label "Notifications", gray-400 timestamps. → `t()`, the `lib/listFormat` helpers with `lang`, gray-500.                                                                                                                                                                                                                                                                                                                                                                              |
| C8  | P1  | `NotificationPanel.tsx:732, 765`                                                                                  | The bell is 36px. The panel is `role="dialog"` without `aria-modal` or a focus trap. → `IconButton`; build the panel on `components/ui/sheet` (right on desktop, full screen on phone).                                                                                                                                                                                                                                                                                                                                                                                            |
| C9  | P1  | `features/requests/components/ApprovalsInbox.tsx:565-572`                                                         | The phone bulk bar is `fixed bottom-0` with no safe-area padding and covers the last card. → `pb-[calc(1rem+env(safe-area-inset-bottom))]`; list `pb-24` while a selection exists. Also note the bar must sit above BottomNav (`bottom-[calc(4rem+env(safe-area-inset-bottom))]`).                                                                                                                                                                                                                                                                                                 |
| C10 | P1  | `ApprovalsInbox.tsx:438-459, 481`                                                                                 | Phones stack 4 filter rows before the first result. Dept and period `<select>`s share `grid-cols-2 truncate`. The hint is gray-400. → A "Filters" sheet on phone (§4.1); gray-500.                                                                                                                                                                                                                                                                                                                                                                                                 |
| C11 | P1  | `forms/FormFiller.tsx:235-248, 308-329, 351-356, 178-181, 206-213`                                                | A required YES_NO field never shows its error, so Send silently does nothing. FILE labels are not linked. DATE_RANGE has no fieldset. → Render the error, `aria-describedby`, `<fieldset><legend>`.                                                                                                                                                                                                                                                                                                                                                                                |
| C12 | P1  | `forms/FormEditor.tsx:202, 218, 368-376`                                                                          | The icon and colour pickers announce internal keys and hex codes. The help input is transparent with invisible focus. → `forms.icon.*` / `forms.color.*` names; focus ring.                                                                                                                                                                                                                                                                                                                                                                                                        |
| C13 | P1  | `forms/RequestFormsManager.tsx:151, 294-305`                                                                      | Inactive forms are shown by gray-400 only. Icon buttons are 32px. → An "Off" Badge; `IconButton`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| C14 | P1  | `forms/NewFormRequest.tsx:149, 193`                                                                               | A load failure shows "No forms". The back button is 28px. → `ErrorState`; `IconButton`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| C15 | P1  | `features/profile/components/ProfileChangesReview.tsx:229-268`                                                    | A hand-built reject sheet without focus trap or Escape. The textarea has no label. → `Dialog` + `FormField`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| C16 | P2  | `addLeave.tsx`, `addOverTime.tsx` (whole)                                                                         | Still used, but only from `MyRequests.tsx:30-33, 307-322`. They are a second design language inside the unified flow: shadcn Dialog, Radix Select, react-datepicker, MessageDialog, `#596AF4`, h-8. They also carry large commented-out JSX blocks and copy-pasted approver, footer and duration blocks. → Reskin to the `RequestDialog` / `NewFormRequest` look: same Dialog spec, `FormField`, NextUI DatePicker, toast instead of MessageDialog. Extract a shared `ApproverList` and `RequestFooter` into `features/requests/components/`. **Keep the submit logic untouched.** |
| C17 | P2  | `MyRequests.tsx:220-237`; `ApprovalsInbox.tsx:370-407`; `RequestFormsManager.tsx:122-129`                         | The same hand-styled indigo button class appears 5+ times. → `Button`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| C18 | P2  | `MyRequests.tsx:199` vs `ApprovalsInbox.tsx:346`                                                                  | The "All" status filter is first in one screen and last in the other. → Default first, "All" last, in both.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| C19 | P2  | `SignupRequests.tsx:121, 139-148, 199-211, 227-242`                                                               | A duplicate search box (h-11, `outline-none`). `show: () => !busy` hides every row's actions, so the layout jumps. The reject confirm lacks `danger`. "Open accounts" is repeated on every row. → `SearchBox`, disable instead of hide, `danger: true`, a page action.                                                                                                                                                                                                                                                                                                             |
| C20 | P2  | `RequestDialog.tsx:265, 321, 402, 428`; `NewFormRequest.tsx:199`                                                  | The title truncates long Khmer form names. Section heads are `uppercase text-gray-400`. → `line-clamp-2`; gray-500, no uppercase.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| C21 | P2  | `NotificationPanel.tsx:299-328, 826-889`                                                                          | `getBgColor` matches English labels with raw hex. Its own tabs, pills and search. → A kind→tone map shared with `forms/formLook.tsx` `FORM_COLORS`; shared Tabs, FilterChips, SearchBox.                                                                                                                                                                                                                                                                                                                                                                                           |
| C22 | P3  | `MyRequests.tsx:274-280`; `ApprovalsInbox.tsx:538-554`                                                            | The first-time empty state has no call to action. "Reject" opens a dialog while "Approve" acts at once. → An EmptyState with a "New request" action; label it "Reject…".                                                                                                                                                                                                                                                                                                                                                                                                           |

### 2.5 People, organization, accounts (WP-D)

| #   | P   | Where                                                                                                                                                                                            | Problem → fix                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | P1  | `features/employees/components/update-user-info.tsx` (whole, 2007 lines)                                                                                                                         | **No i18n at all**: title 1325, labels 1333-1711, placeholders, Cancel/Save 1986-1997, toasts. → `emp.edit.*` keys.                                                                                                                                                                                                                                                                                           |
| D2  | P1  | `update-user-info.tsx:1394-1404, 1503-1711, 1748-1774, 1844-1898, 1951-1963, 1312, 1988-1998`                                                                                                    | Labels point at NextUI fields with no id. `<div onClick>` time triggers. Unlabelled date and reason fields. Icon-only add/remove buttons without names. Exceptions hide in a fixed-height ScrollArea with no scrollbar. `hideCloseButton`. Save can be pressed twice; `hover:bg-blue-dark` doesn't exist. → NextUI `label=`, `TimePicker`, `IconButton`, a list that grows, a close button, `Button loading`. |
| D3  | P1  | `userManagementDetail.tsx:401-765, 423, 587, 697, 792`                                                                                                                                           | English toasts and labels ("First Manager", "Second Manager" built in English). `max-w-[250px] truncate` without title. Cards `w-[60%]` (about 234px on a phone). A `whitespace-nowrap text-2xl` heading. → `t()`, `break-words`, `w-full max-w-4xl`, `flex-col sm:flex-row`.                                                                                                                                 |
| D4  | P1  | `app/(summary)/admin/employees/page.tsx:524-531`; `OrgStructure.tsx:435, 792`; `ReportingView.tsx:97`; `PeopleDialogs.tsx:177, 439`                                                              | Search inputs have only a placeholder. → `aria-label`.                                                                                                                                                                                                                                                                                                                                                        |
| D5  | P1  | `admin/employees/page.tsx:615-668, 690-737`                                                                                                                                                      | The 7-column desktop table has no overflow handling between 768 and 1000px. The Departments tab is a table on phones too. → `ResponsiveList` for both.                                                                                                                                                                                                                                                        |
| D6  | P1  | `features/org/components/ManagerModal.tsx:157-163`; `features/employees/components/UpdateEmplModal.tsx:144-150`                                                                                  | 5-column tables inside a `5xl` modal with no phone layout. Untranslated `NAME` / `DEPARTMENT`, `tx('SELECT')`. → One `PersonPicker` list (see D16).                                                                                                                                                                                                                                                           |
| D7  | P1  | `OrgStructure.tsx:1021-1028`; `ReportingView.tsx:264-271`                                                                                                                                        | Tree rows are `<div onClick>`. Only `PointerSensor` is set up, so Enter and Space do nothing. → An inner `<button>` for selection, plus `KeyboardSensor`.                                                                                                                                                                                                                                                     |
| D8  | P1  | `OrgStructure.tsx:427,546,555,733,746,762,855,866,1058`; `OrgChart.tsx:377-398`; `ReportingView.tsx:286`; `WorkflowsView.tsx:195-576`; `JobCatalog.tsx:197-456`                                  | English `aria-label`s on icon buttons; the tooltips beside them are already translated. → Use the existing `t()` keys.                                                                                                                                                                                                                                                                                        |
| D9  | P1  | `JobCatalog.tsx:116, 630`; `OrgStructure.tsx:291, 320`; `UnitDialog.tsx:141, 145`; `WorkflowsView.tsx:454, 677`; `ApproveLineManager.tsx:187, 202, 261`; `UserAccountsPanel.tsx:71, 113`         | English toasts, including bad grammar at ApproveLineManager:202. A missing position shows the English word "Staff". → `t()`; show "—".                                                                                                                                                                                                                                                                        |
| D10 | P1  | `JobCatalog.tsx:543`; `OrgStructure.tsx:1055`; `ReportingView.tsx:275`; `OrgChart.tsx:661`                                                                                                       | Touch targets of 20-28px. → `IconButton`.                                                                                                                                                                                                                                                                                                                                                                     |
| D11 | P1  | 10-11px text in `OrgChart.tsx:566, 608`; `common.tsx:131, 177, 322`; `OrgStructure.tsx:414, 445`; `PeopleDialogs.tsx:256-272, 266` (`max-w-[160px] truncate`)                                    | Too small for Khmer, often gray-400 as well. → 12px minimum, gray-500, wrap.                                                                                                                                                                                                                                                                                                                                  |
| D12 | P1  | `features/summary/components/details/client.tsx:462-2128`                                                                                                                                        | About 22 English toasts and labels ("Set Annual Leave", "Assign Role", …). `tl()` and an inline km/en ternary (2040). A `<div>`/`<li onClick>` rows-per-page control (2045-2071). A local pagination block (1839-2080). 38 hex values. → `t()`, the shared `Pagination` (rebuilt in F18).                                                                                                                     |
| D13 | P1  | `features/leave/components/SetAnnualLeaveModal.tsx:96-223`                                                                                                                                       | English text, `tx()`, ± buttons without names (32px), native `disabled` on NextUI, a possible double submit. → `t()`, `IconButton`, `isDisabled`, `isLoading`.                                                                                                                                                                                                                                                |
| D14 | P2  | `admin/employees/page.tsx:514-517, 677-737`                                                                                                                                                      | Tabs the user can't open are shown disabled with "(0)". The Departments tab says "moved to Organization" yet still offers edit and delete. → Hide unusable tabs (presentation only). Departments: keep the actions but show the "moved" notice as an info banner at the top.                                                                                                                                  |
| D15 | P2  | `ums/[id]/page.tsx`; `userManagementDetail.tsx:532-542`                                                                                                                                          | A gradient-text breadcrumb instead of `PageHeader`, plus commented-out code (546-606). → `PageHeader` with `back`.                                                                                                                                                                                                                                                                                            |
| D16 | P2  | `ManagerModal.tsx` ≈ `UpdateEmplModal.tsx` (247/227 lines)                                                                                                                                       | Near-copies of each other; `PeopleDialogs.tsx` has a better picker. → Make `features/org/components/PersonPicker.tsx` and use it from both, keeping their props and behaviour.                                                                                                                                                                                                                                |
| D17 | P2  | `OrgStructure.tsx:407-1046`; `ReportingView.tsx:138-304`; `WorkflowsView.tsx:219, 517`; `AssignmentDialog.tsx:395`; `admin/employees/page.tsx:397-730, 478, 677`                                 | `#596AF4`, `#E5F2FF`, `#3B4BD8`, `#F5F9FF` used for selection. → `primary` / `primary-soft` tokens.                                                                                                                                                                                                                                                                                                           |
| D18 | P2  | `OrgTable.tsx:330-350, 413`                                                                                                                                                                      | Its own segmented control. The A4 page is `min-w-[760px]`, so phones scroll sideways. → Segmented Tabs; on phones a stacked list, with the A4 page kept for print/export.                                                                                                                                                                                                                                     |
| D19 | P2  | `lib/i18n/tableKm.ts` `tx()` in `userManagementDetail`, `ManagerModal`, `UpdateEmplModal`, `ApproveLineManager`, `SetAnnualLeaveModal`, `attendanceDetail`, `UpdateWorkHoursModal`, `Pagination` | A second translation system. → Move these UI strings to `messages.ts`. Leave `tableKm.ts` itself until its last caller is gone; each package migrates its own callers.                                                                                                                                                                                                                                        |
| D20 | P3  | `UserAccountsPanel.tsx:134`                                                                                                                                                                      | `dispatch(setUsers(...))` runs during render. **Out of redesign scope** (behaviour); report it to `frontend-dev`.                                                                                                                                                                                                                                                                                             |

### 2.6 Settings and HR operations (WP-E)

| #   | P   | Where                                                                                                                                                                                                                                                    | Problem → fix                                                                                                                                                                                                                                                  |
| --- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | P1  | `app/(summary)/admin/snp/page.tsx:93-97` + `features/operations/components/OpsShell.tsx:87-92`                                                                                                                                                           | The Attendance section appears for `settings.manage`, but every sub-tab needs `attendance.policy`, so those users get "no access". → **Presentation only:** hide a section whose sub-tabs are all hidden. Do not change who has which permission.              |
| E2  | P1  | `features/policies/components/CompanyPolicies.tsx:47-106`                                                                                                                                                                                                | The whole Google sign-in panel is English. → `policies.google.*` keys.                                                                                                                                                                                         |
| E3  | P1  | `features/operations/components/AttendanceOperations.tsx:629-720`                                                                                                                                                                                        | The people/schedule table only scrolls sideways. → `ResponsiveList` with the schedule Select inside each card. (Settings is desktop only, but the section must still work at 1024px with the sidebar open.)                                                    |
| E4  | P1  | `features/overtime/components/OvertimeBalancesView.tsx:38-40, 198-348, 409-609, 441, 463`                                                                                                                                                                | English column headers, dialogs and toasts. `key={Math.random()}`. A 28px edit button. A 7-column NextUI table. → `t()`, a stable key (`row.id`), `ResponsiveList`, `IconButton`.                                                                              |
| E5  | P1  | `features/leave/components/LeaveBalancesTable.tsx:97-101, 291, 340, 345, 371`                                                                                                                                                                            | A load error leaves an infinite skeleton. `text-slate-400` text and 11px rose text. → `ErrorState`, gray-500, red-700 at 12px.                                                                                                                                 |
| E6  | P1  | `features/schedule/components/MonthWorkingDaysView.tsx:133-471`                                                                                                                                                                                          | About 13 English strings. → `t()`.                                                                                                                                                                                                                             |
| E7  | P1  | `features/checkin/components/MachineScan.tsx:406-413`                                                                                                                                                                                                    | A bare "×" remove control about 10px wide. → `IconButton`.                                                                                                                                                                                                     |
| E8  | P1  | `snp/page.tsx:208, 221, 243, 303, 310`; `CompanyAdmins.tsx:136, 224`                                                                                                                                                                                     | 11px gray-400 hints, `whitespace-nowrap` section buttons, `truncate` hints, 24px chips, border-only focus. → Wrap, 12px, gray-500, focus ring.                                                                                                                 |
| E9  | P2  | `snp/page.tsx:193-253`; `OpsShell.tsx:95-129, 169-205`                                                                                                                                                                                                   | A custom section rail, a custom underline tablist and card buttons: three nested navigation levels with three looks. → `SectionNav` (§4.5) for level 1, underline `Tabs` for level 2, segmented Tabs for level 3.                                              |
| E10 | P2  | `RolesSettings.tsx:170-196, 243-265`; `CompanyAdmins.tsx:117-208`; `CompanyBranding.tsx:177`                                                                                                                                                             | The header switches between PageHeader and a bare button when embedded. Hand-styled buttons. Hex icon colours. Swatches announce hex codes with no `aria-pressed`. A lock explained only by `title`. → `Button`, `currentColor`, named swatches, sr-only text. |
| E11 | P2  | Raw `<table>`s with three header styles in `AttendanceOperations.tsx:632`, `JobCatalog.tsx:291` (WP-D owns that file), `OvertimePayroll.tsx:319`, `LeaveBalancesTable.tsx:268`, `JobTypesPanel.tsx:388`, `ExceptionsPanel.tsx:95`, `MachineScan.tsx:142` | → `ResponsiveList`, or the Table spec in §3.5 for dense grids.                                                                                                                                                                                                 |
| E12 | P2  | `slate-*` palette in `LeaveBalancesTable`, `JobTypesPanel`, `ExceptionsPanel`, `LocationsPanel`, `MachineScan`, `MethodsPanel`, `ScheduleKindsDialog`                                                                                                    | A second neutral scale. → `gray-*` / tokens.                                                                                                                                                                                                                   |
| E13 | P2  | `LeaveBalancesTable.tsx:240-265` ≈ `OvertimeBalancesView.tsx:379-402`                                                                                                                                                                                    | A duplicated "missing people" banner; the overtime copy has no dark mode. → Use the `Banner` from §3.5.                                                                                                                                                        |

### 2.7 Board and platform (WP-F)

| #   | P   | Where                                                                                                                                                                                                                                                                                   | Problem → fix                                                                                                                                                                                                                                 |
| --- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | P1  | `app/(summary)/board/page.tsx:521-533`                                                                                                                                                                                                                                                  | The post card is `<article role="button">` containing real buttons, and Space does nothing. → Plain `<article>` whose title button has a stretched overlay.                                                                                   |
| G2  | P1  | `board/page.tsx:650`; `PostDialog.tsx:373`                                                                                                                                                                                                                                              | Edit, delete and comment-delete are `opacity-0` until hover, so they are invisible but still tappable on touch screens. → `opacity-100 xl:opacity-0 xl:group-hover:opacity-100 xl:focus-within:opacity-100`.                                  |
| G3  | P1  | `board/page.tsx:326, 376, 658, 667`; `BoardSettings.tsx:155, 164`; `ReactionBar.tsx:248, 266`; `PostFormDialog.tsx:599`; `InvitePicker.tsx:96-115`                                                                                                                                      | 18-28px targets. → `IconButton`.                                                                                                                                                                                                              |
| G4  | P1  | gray-400 at `board/page.tsx:275, 397`; `PostDialog.tsx:348, 364, 505, 508`; `BoardPreview.tsx:155`; `companies/page.tsx:430`; `InvitePicker.tsx:180, 195`. 10-11px at `BoardChip.tsx:15`, `board/page.tsx:317, 345, 360`, `companies/page.tsx:416, 430`, `PlatformActivityList.tsx:367` | Contrast and Khmer legibility. → gray-500+, 12px minimum.                                                                                                                                                                                     |
| G5  | P1  | `BoardSettings.tsx:420`                                                                                                                                                                                                                                                                 | Swatches announce hex codes. → `boardSet.colorName.*` keys.                                                                                                                                                                                   |
| G6  | P1  | `PostDialog.tsx:444-468`                                                                                                                                                                                                                                                                | The Comments / Seen-by switcher has no tab roles. → `components/ui/tabs`.                                                                                                                                                                     |
| G7  | P1  | `board/page.tsx:288-304`                                                                                                                                                                                                                                                                | Header actions can't wrap; the Khmer "Mark all as read" overflows 390px. → `flex-wrap`; on phones, an icon button or a ⋯ menu.                                                                                                                |
| G8  | P1  | `companies/page.tsx:349-354, 404-410`; `board/page.tsx:628, 640`                                                                                                                                                                                                                        | Information only in `title` (reasons, chart data, what a count means). → Tooltip that works on tap and focus, an sr-only data table, sr-only labels.                                                                                          |
| G9  | P1  | `companies/page.tsx:514`; `PlatformAdmins.tsx:227`                                                                                                                                                                                                                                      | The actions column header is a blank `" "`. → An sr-only `t('plat.col.actions')`.                                                                                                                                                             |
| G10 | P2  | `board/page.tsx:12, 298, 511`; `PostDialog.tsx:303, 415, 539-547`; `PostFormDialog.tsx:301, 571`; `BoardSettings.tsx:128, 531, 624`; `PlatformAdmins.tsx:189`                                                                                                                           | Indigo and red buttons forced by className, a NextUI Button on a shadcn page, `bg-[#596AF4]`. → Shared `Button` variants, including `must` (rose) for confirm-read.                                                                           |
| G11 | P2  | `board/page.tsx:411`; `PostFormDialog.tsx:223, 368, 400`; `BoardSettings.tsx:607`; `InvitePicker.tsx:162, 176`                                                                                                                                                                          | Three hand-styled `<select>`s with different heights, plus native checkboxes. → `NativeSelect` and `Checkbox`.                                                                                                                                |
| G12 | P2  | Badges: `board/page.tsx:548-575`; `PostDialog.tsx:191, 201`; `PostFormDialog.tsx:329`; NextUI `Chip` at `companies/page.tsx:334` and `[id]/page.tsx:206, 211, 299, 429`                                                                                                                 | Three badge systems. → `Badge`.                                                                                                                                                                                                               |
| G13 | P2  | `companies/page.tsx:228-231, 371-389, 439-449, 465-468, 554-567`; `[id]/page.tsx:153, 413, 450`; `PlatformActivityList.tsx:335, 338`                                                                                                                                                    | Status cards and status tabs do the same thing. One very long page. Bare-text empty and error states. → Cards as the filter (`aria-pressed`) and drop the duplicate tabs; page Tabs (Companies, Activity, Admins); EmptyState and ErrorState. |
| G14 | P2  | `board/page.tsx:333-420`                                                                                                                                                                                                                                                                | Pin and Edit board exist only in the xl sidebar; phones get only a `<select>`. → A ⋯ menu next to the select.                                                                                                                                 |
| G15 | P2  | `PostFormDialog.tsx:168-171, 267-306`; `BoardSettings.tsx:330-335, 433-491`                                                                                                                                                                                                             | Toast-only validation. A discard overlay without a focus trap. Two copies of the radio-card markup. → Inline `FormField` errors, nested `AlertDialog`, one `RadioCards`.                                                                      |
| G16 | P3  | `PostDialog.tsx:498`; `board/page.tsx:349-576` (📌 🔒 ✓); `RichEditor.tsx:317-338`                                                                                                                                                                                                      | Emoji and glyphs used as icons. → iconsax with `aria-hidden`. Keep 📌 in the text only where `docs/ui-ux/README.md` asks for it.                                                                                                              |

**Functional bugs found during the review.** These are out of scope for the redesign: no behaviour changes, so report
them to `frontend-dev` and do not fix them in stages 2-3.

- `features/platform/components/PlatformAdmins.tsx:124`: the company picker is empty on first load, because it only
  gets the current tab's ACTIVE rows.
- `platform/companies/[id]/page.tsx:492-527`: "Trial ends" is required but never checked, and the employee limit
  accepts 0 or less.
- `features/requests/components/forms/FormFiller.tsx:37-38`: an untouched YES_NO field blocks Send. Making its error
  _visible_ is in scope (C11); changing the rule is not.
- `UserAccountsPanel.tsx:134`: a dispatch runs during render.

---

## 3. Design direction (the design system)

**Principle: one look, two kits, one set of tokens.** NextUI is the real primitive kit (74 files). Shadcn/Radix
`components/ui/*` holds the shared app components. Neither can be removed in this redesign, because removing one
means rewriting behaviour. So:

1. **Tokens live once**, as CSS variables in `app/globals.css`. They feed both the shadcn Tailwind colours
   (`tailwind.config.js` `theme.extend.colors`) and the `nextui({ themes, layout })` plugin config, using the same
   hex values.
2. **New and redesigned code uses `components/ui/*`** wherever a component exists there: Button, IconButton, Card,
   Badge, Tabs, Dialog, Sheet, EmptyState, ErrorState, FormField, PageShell, PageHeader.
3. **NextUI form controls may stay** (Input, Select, DatePicker, Switch, Checkbox, Autocomplete). They pick up the
   theme automatically. Use them with `variant="bordered"`, `labelPlacement="outside"`, and no colour or size
   overrides in `className`.
4. **A NextUI `Modal` may stay** where it already works. Follow the Dialog spec (§3.5): `placement="auto"`,
   `scrollBehavior="inside"`, never `hideCloseButton`, and a footer that uses `Button`.
5. **Chakra:** stop importing it (OTP fields become one Input). MUI stays unused. Do **not** edit `package.json`.
6. **Icons:** iconsax-react, always with `color="currentColor"` plus a Tailwind `text-*` class. lucide is allowed
   only inside `components/ui/*`.

### 3.1 Colour tokens

Contrast ratios are against the background they are listed with (WCAG 2.1). The rules:

- **Body text:** 4.5:1 or more.
- **Large text (≥18.66px bold or ≥24px), icons and UI boundaries:** 3:1 or more.

| Token (CSS var → Tailwind)                     | Light                                  | Dark                               | Use                                                                          | Contrast notes                                                                          |
| ---------------------------------------------- | -------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `--background` → `bg-background`               | `#FFFFFF`                              | `#111827` (gray-900)               | Surfaces: cards, dialogs, header, sidebar                                    |                                                                                         |
| `--canvas` → `bg-canvas` (new)                 | `#F9FAFB` (gray-50)                    | `#0B1120`                          | Page background behind cards (every page; today only home)                   |                                                                                         |
| `--foreground` → `text-foreground`             | `#111827` (gray-900)                   | `#F9FAFB`                          | Headings, body                                                               | 17.7:1 / 17.7:1                                                                         |
| `--text-secondary` → `text-secondary-fg` (new) | `#4B5563` (gray-600)                   | `#D1D5DB`                          | Secondary text, table cells, labels                                          | 7.6:1 / 12:1                                                                            |
| `--muted-foreground` → `text-muted-foreground` | `#6B7280` (gray-500)                   | `#9CA3AF`                          | **The lightest colour allowed for meaningful text**: meta, timestamps, hints | 4.8:1 on white, 4.6:1 on canvas / 6.9:1 on gray-900                                     |
| `gray-400` `#9CA3AF`                           | n/a                                    | n/a                                | **Decoration only**: placeholder icons, dividers. Never text.                | 2.5:1, fails AA                                                                         |
| `--border` → `border-border`                   | `#E5E7EB` (gray-200)                   | `#374151`                          | Card and divider borders                                                     | Decorative                                                                              |
| `--input` → `border-input`                     | `#D1D5DB` (gray-300)                   | `#4B5563`                          | Input borders (always with a visible label, see ASSUMPTION)                  |                                                                                         |
| `--primary` → `bg-primary`                     | `#4F46E5` (indigo-600) = `243 75% 59%` | `#4F46E5`                          | Primary buttons, selected tab, active nav, links                             | White on it: 6.3:1. As text on white: 6.3:1.                                            |
| `--primary-hover`                              | `#4338CA` (indigo-700)                 | `#6366F1`                          | Hover / pressed                                                              |                                                                                         |
| `--primary-soft` → `bg-primary-soft` (new)     | `#EEF2FF` (indigo-50)                  | `rgba(99,102,241,.15)`             | Selected row, active nav background, icon tiles                              | `indigo-700 #4338CA` text on it: 7.0:1                                                  |
| `--primary-text` (new)                         | `#4338CA`                              | `#A5B4FC` (indigo-300)             | Text and links on soft or dark backgrounds                                   | 9.5:1 on gray-900                                                                       |
| `--ring` → `ring-ring`                         | `#6366F1` (indigo-500)                 | `#818CF8`                          | Focus ring: 2px, offset 2px                                                  | 4.5:1 vs white (≥3:1 required)                                                          |
| `brand` (new Tailwind colour, no var)          | `#596AF4`                              | `#7B8CF7`                          | **Decoration only**: logo mark, top loader, illustration accents             | White text on it is 4.4:1 (fails), so never use it as a button fill or for text         |
| `--destructive` → `bg-destructive`             | `#DC2626` (red-600) = `0 72% 51%`      | `#DC2626`                          | Danger buttons, count badges                                                 | White on it: 4.8:1                                                                      |
| `danger-soft` / `danger-text`                  | `#FEF2F2` / `#B91C1C`                  | `rgba(220,38,38,.15)` / `#FCA5A5`  | Error banners, rejected chip, field errors                                   | 6.0:1                                                                                   |
| `success-soft` / `success-text`                | `#ECFDF5` / `#047857`                  | `rgba(16,185,129,.15)` / `#6EE7B7` | Approved, checked in                                                         | 5.5:1. Solid success buttons use `#047857` (5.5:1 with white), not emerald-600 (3.8:1). |
| `warning-soft` / `warning-text`                | `#FFFBEB` / `#B45309`                  | `rgba(245,158,11,.15)` / `#FCD34D` | Waiting, draft, late                                                         | 4.9:1. Never amber-500 or 600 as text.                                                  |
| `info-soft` / `info-text`                      | `#F0F9FF` / `#0369A1`                  | `rgba(14,165,233,.15)` / `#7DD3FC` | In approval, info banners                                                    | 5.9:1                                                                                   |
| `neutral-soft` / `neutral-text`                | `#F3F4F6` / `#374151`                  | `#1F2937` / `#D1D5DB`              | Cancelled, disabled, hidden, off                                             | 9.0:1                                                                                   |
| `must-soft` / `must-text`                      | `#FFF1F2` / `#BE123C`                  | `rgba(244,63,94,.15)` / `#FDA4AF`  | Board "must read" (per `docs/ui-ux/README.md`)                               | 5.9:1                                                                                   |

Rules:

- **No raw hex in TSX.** The only exceptions are data palettes, which must live in one file each: board colours
  (`BOARD_COLORS`), form colours (`forms/formLook.tsx` `FORM_COLORS`), branding presets, the Google logo SVG, and
  chart series.
- **Neutral scale is `gray-*`.** `slate-*` and `zinc-*` are forbidden.
- **Red means action needed** (count badges, errors, delete). An indigo dot means "new / unread". See
  `docs/ui-ux/README.md` §Colours, which stays valid. Its "indigo-600 for actions, `#596AF4` for page icons" rule
  becomes: page icons are `text-primary` on a `bg-primary-soft` tile.
- **Status is never shown by colour alone.** Every chip has a text label, and selected states also use weight, an
  icon, or `aria-pressed` / `aria-selected`.

**NextUI theme**, in `tailwind.config.js`:

```js
nextui({
  themes: {
    light: {
      colors: {
        primary: { DEFAULT: '#4F46E5', foreground: '#FFFFFF' },
        focus: '#6366F1',
        danger: { DEFAULT: '#DC2626', foreground: '#FFFFFF' },
        success: { DEFAULT: '#047857', foreground: '#FFFFFF' },
        warning: { DEFAULT: '#B45309', foreground: '#FFFFFF' }
      }
    },
    dark: {
      colors: {
        primary: { DEFAULT: '#4F46E5', foreground: '#FFFFFF' },
        focus: '#818CF8',
        danger: { DEFAULT: '#DC2626', foreground: '#FFFFFF' },
        background: '#111827'
      }
    }
  },
  layout: {
    radius: { small: '6px', medium: '10px', large: '16px' },
    disabledOpacity: '0.5'
  }
});
```

Stage 2 must check that `bg-primary` (the shadcn variable) and NextUI `color="primary"` both render `#4F46E5`, in
light and dark.

### 3.2 Typography

**Fonts.** Load them in `app/layout.tsx` with `next/font/google`. This needs no new package and the fonts are
self-hosted at build time, so they also work offline in the app.

```ts
import { Inter, Kantumruy_Pro } from 'next/font/google';
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap'
});
const khmer = Kantumruy_Pro({
  subsets: ['khmer', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-khmer',
  display: 'swap'
});
// <html className={`${inter.variable} ${khmer.variable}`}>
```

- **Font stack.** In `tailwind.config.js`, `fontFamily.sans` is
  `['var(--font-inter)', 'var(--font-khmer)', 'Noto Sans Khmer', 'system-ui', 'sans-serif']`. Inter has no Khmer
  glyphs, so the browser falls back to Kantumruy Pro per glyph.
- **Delete** the `@import` and the `body { font-family }` rule (globals.css:873-877).

**Khmer rules.** Add them to globals.css in `@layer base`:

```css
:lang(km) body {
  line-height: 1.65;
}
:lang(km) .uppercase {
  text-transform: none;
  letter-spacing: normal;
}
```

- No `leading-none` or `leading-tight` on translatable text, because stacked Khmer subscripts get clipped.
- No `tracking-wider` or `tracking-widest` on translatable text.
- No fixed widths on labels. Use `min-w-*`.

**Scale.** Use only these steps; no `text-[Npx]` arbitrary sizes.

| Step           | Size / line height | Weight  | Use                                                                                                                           |
| -------------- | ------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `text-xs`      | 12 / 16            | 500     | **Minimum for any text.** Chips, meta, table headers, helper text, count badges. Count badges may use 11px for numerals only. |
| `text-sm`      | 14 / 20            | 400/500 | Default UI text: table cells, inputs on desktop, buttons, nav                                                                 |
| `text-base`    | 16 / 24            | 400     | Body on phones; **inputs on phones**, so iOS doesn't zoom in                                                                  |
| `text-lg`      | 18 / 28            | 600     | Dialog titles, card titles                                                                                                    |
| `text-xl`      | 20 / 28            | 700     | Page title (desktop `PageHeader`), phone top-bar title                                                                        |
| `text-2xl`     | 24 / 32            | 700     | KPI numbers on cards                                                                                                          |
| `text-3xl`     | 30 / 36            | 700     | Check-in clock, hero numbers                                                                                                  |
| `tabular-nums` | n/a                | n/a     | All times, durations, counts in tables                                                                                        |

### 3.3 Spacing, radius and elevation

**Spacing** follows Tailwind's 4px grid. Use only these values:

| Context                 | Phone                                         | Desktop (`sm:` and up)                                                       |
| ----------------------- | --------------------------------------------- | ---------------------------------------------------------------------------- |
| Page padding            | `px-4 py-4`                                   | `px-6 py-6`, and `lg:px-8`                                                   |
| Gap between sections    | `space-y-4`                                   | `space-y-6`                                                                  |
| Card padding            | `p-4`                                         | `p-5`                                                                        |
| Card header to body     | `mb-3`                                        | `mb-4`                                                                       |
| Form field vertical gap | `space-y-4`                                   | `space-y-4` (2-column forms: `sm:grid sm:grid-cols-2 sm:gap-x-4 sm:gap-y-4`) |
| Inline gaps             | `gap-2` for controls, `gap-3` for icon + text | same                                                                         |
| Dialog body             | `px-4 py-4`                                   | `px-6 py-5`                                                                  |

**Radius.** Set `--radius: 0.625rem`, which gives `rounded-lg` = 10px, `md` = 8px and `sm` = 6px. Only these are
allowed:

- `rounded-lg`: controls (button, input, select, segmented tab, menu item).
- `rounded-2xl`: surfaces (card, dialog, sheet top corners, banner, popover).
- `rounded-full`: chips, badges, avatars, count dots, FAB/Scan.
- `rounded-md` / `rounded-sm`: only inside `components/ui/*` (checkbox, inner tooltip).
- `rounded-xl` maps to `lg` for controls and `2xl` for surfaces. Also remove `rounded-[…]`.

**Elevation:**

| Level | Class                             | Use                                                                                  |
| ----- | --------------------------------- | ------------------------------------------------------------------------------------ |
| 0     | `border border-border`, no shadow | Cards and panels at rest (the default everywhere, dashboard included)                |
| 1     | `shadow-sm`                       | Hover on an interactive card, sticky table header, BottomNav / top bar (with border) |
| 2     | `shadow-lg`                       | Popover, dropdown, toast, autocomplete                                               |
| 3     | `shadow-xl`                       | Dialog, sheet                                                                        |

`shadow-md` and `shadow-2xl` are not used. In dark mode, surfaces separate by `border-border` and canvas contrast;
shadows don't show.

**Z-index scale:**

| Layer                         | z-index |
| ----------------------------- | ------- |
| Sidebar                       | 10      |
| Header and BottomNav          | 20      |
| Sticky bars (bulk action bar) | 30      |
| Dropdowns and popovers        | 50      |
| Dialog overlay                | 60      |
| Dialog                        | 70      |
| Toast                         | 80      |

These match the current dialog values.

**Touch targets:** at least **40×40px** on every control, and 44px for the main action on phones. Inline text links
inside a sentence are exempt but need `py-1`.

**Motion:** `transition-colors duration-150`. Dialogs keep the `tailwindcss-animate` defaults. Respect
`motion-reduce:` on carousels and scan pulses.

### 3.4 Focus, keyboard and ARIA rules

These apply to everyone.

- **Focus.** Every interactive element shows `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring
focus-visible:ring-offset-2 focus-visible:ring-offset-background`. The global fallback is F1.
- **Click handlers.** Only `<button>`, `<a>`/`Link`, or form controls get `onClick`. No `div`/`span`/`li` with
  `onClick`. Clickable cards use a stretched link: the title is a `<Link>` or `<button>` with
  `after:absolute after:inset-0`, and the card is `relative`. Inner buttons get `relative z-10`.
- **Icon-only buttons.** Use `IconButton`, which requires an `aria-label` prop (TypeScript-required) taken from `t()`.
- **Form fields.** Every field has a visible label, or at least an `aria-label` for search boxes. Errors are linked
  with `aria-describedby` and set `aria-invalid`.
- **Dialogs.** They trap focus, close with Escape, return focus to the trigger, have a title (`DialogTitle` or the
  NextUI `ModalHeader`) and a visible close button.
- **Tabs.** Tabs use Radix Tabs (roles and arrow keys built in). Toggle chips use `aria-pressed`.
- **Live results.** The result of check-in, submit, approve and reject is announced with toast (react-hot-toast
  sets `role="status"`) or an `aria-live="polite"` region.
- **Hover-only content** must also appear on focus and on touch. Below `xl`, row actions are always visible.

### 3.5 Shared component specs (stage 2 builds or updates these)

#### Button: `components/ui/button.tsx` (update)

- **Variants:**

  | Variant             | Look                                                                                       |
  | ------------------- | ------------------------------------------------------------------------------------------ |
  | `primary` (default) | `bg-primary text-white hover:bg-primary-hover`                                             |
  | `secondary`         | `bg-background border border-input text-foreground hover:bg-gray-50 dark:hover:bg-white/5` |
  | `ghost`             | `text-secondary-fg hover:bg-gray-100 dark:hover:bg-white/5`                                |
  | `danger`            | `bg-destructive text-white hover:bg-red-700`                                               |
  | `danger-outline`    | `border border-red-200 text-red-700 hover:bg-red-50`                                       |
  | `must`              | `bg-rose-700 text-white` (Board confirm-read)                                              |
  | `link`              | `text-primary-text underline-offset-4 hover:underline h-auto px-0`                         |

- **Sizes:**

  | Size           | Classes                                                              |
  | -------------- | -------------------------------------------------------------------- |
  | `sm`           | `h-9 px-3 text-sm`. Dense desktop toolbars only; on phones use `md`. |
  | `md` (default) | `h-10 px-4 text-sm`                                                  |
  | `lg`           | `h-12 px-5 text-base`. Auth and phone primary actions.               |
  | `icon`         | `h-10 w-10 p-0`                                                      |

- **Base classes:** `inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-normal text-center`
  (Khmer must be able to wrap), plus the focus ring from §3.4 and `disabled:opacity-50 disabled:pointer-events-none`.
- **New prop `loading`:** shows a 16px spinner in `currentColor` before the label, keeps the label, sets
  `aria-busy="true"` and disables the button.
- **Remove** `rounded-full`. Keep the `buttonVariants` export.
- **Keep the old variant names** `default` (= primary), `destructive` (= danger) and `outline` (= secondary) as
  aliases, so the current 15 callers don't break.
- **NextUI `Button` is still allowed**, but only as `color="primary" | "danger" | "default"` with `variant`
  `solid | bordered | light` and `size="md"`, and no `className` colours.

#### IconButton: `components/ui/icon-button.tsx` (new)

- Props: `label: string` (required; it becomes `aria-label` and the tooltip text), `icon`, `variant`
  (`ghost` default, or `secondary` / `danger`), `size` (`md` = 40px, the default; `sm` = 32px visual with an
  `after:-inset-1` hit area, desktop only), `pressed?` → `aria-pressed`.
- It wraps `Button size="icon"` and shows the existing `components/ui/tooltip.tsx` on hover and focus (desktop).

#### Input, Textarea, Select, DatePicker, TimePicker

- **Plain Input** (`components/ui/input.tsx`, update): `h-10 w-full rounded-lg border border-input bg-background px-3
text-base sm:text-sm placeholder:text-muted-foreground`, plus the focus classes
  `focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30` and the error classes
  `aria-[invalid=true]:border-red-600 aria-[invalid=true]:ring-red-600/20`. Textarea is the same with `min-h-24 py-2`.
- **FormField** (`components/ui/form-field.tsx`, new): `<FormField label required help error>{child}</FormField>`.
  - It generates an id with `React.useId`.
  - It renders `<label htmlFor>` as `text-sm font-medium text-secondary-fg` with the required `*` given an aria-hidden
    span plus sr-only text.
  - It clones the child with `id`, `aria-describedby` and `aria-invalid`.
  - Help text is `text-xs text-muted-foreground`; the error is `text-xs text-danger-text` with an icon.
  - Use it with plain inputs, Radix Select and native select.
- **NextUI fields** use their own `label` prop: `labelPlacement="outside"`, `variant="bordered"`, `radius="md"`, and
  `isInvalid` + `errorMessage` with `validationBehavior="aria"`. That way they already match.
- **NativeSelect** (export from `components/ui/select.tsx`): a styled `<select>` with the Input classes plus a chevron.
  It replaces `selectCls` (`components/lists/RequestFilters.tsx:12`) and the hand-styled selects in Board.
- **SearchBox** (`components/lists/RequestFilters.tsx`, update): Input with a leading icon, `type="search"`, required
  `label` (it becomes `aria-label`) and a clear button (`IconButton`). It is the only search field in the app.
- **OTP**: one NextUI Input with `autoComplete="one-time-code" inputMode="numeric" maxLength={6}`, centred
  `tracking-[0.5em] text-lg tabular-nums`. It replaces Chakra PinInput.
- **DatePicker / DateRangePicker**: NextUI, which follows the language through `NextUIProvider locale`. A label is
  required, and error messages must not be hidden. Don't use `react-datepicker` (`components/datecustom`) in new code.
- **TimePicker** (`components/ui/time-picker.tsx`, update): the trigger becomes
  `<button type="button" aria-haspopup="dialog" aria-expanded>` styled like an Input. Keep the current popup and its
  value format.

#### Card: `components/ui/card.tsx` (update)

- `Card` = `rounded-2xl border border-border bg-background text-foreground`.
- `CardHeader` = `flex items-start justify-between gap-3 p-4 sm:p-5 pb-0 sm:pb-0`.
- `CardTitle` = `text-base sm:text-lg font-semibold` (no `leading-none`).
- `CardDescription` = `text-sm text-muted-foreground`.
- `CardContent` = `p-4 sm:p-5`.
- `CardFooter` = `flex items-center gap-2 border-t border-border px-4 py-3 sm:px-5`.
- Add `interactive` (hover `shadow-sm`, `relative`, for the stretched-link pattern) and `tone`
  (`default | soft | warning | danger` for banner-like cards).

#### Table and list row: `components/lists/ResponsiveList.tsx` (update)

This is **the standard for every data list**: a table on desktop and cards on phones. It already has columns, row
actions, selection, empty and error states.

- **Desktop table:**
  - Header row `bg-gray-50 dark:bg-white/5`, cells `px-4 py-3 text-xs font-medium text-secondary-fg`, with uppercase
    only for `:lang(en)` (§3.2).
  - Body row `min-h-[52px] border-t border-border hover:bg-gray-50`, cells `px-4 py-3 text-sm`.
  - Numbers right-aligned with `tabular-nums`.
  - Selected row `bg-primary-soft`.
  - Wrapped in `overflow-x-auto` with a sticky header (`sticky top-0 z-[1]`).
- **Phone card:** a `Card` with `p-4`. The title is `text-sm font-semibold` with the status Badge on the right, then a
  `dl` grid of label (`text-xs text-muted-foreground`) and value (`text-sm`), then the actions row: buttons `md` size,
  full width when there are two or fewer.
- **Row actions:** up to 3 inline, the rest in a "⋯" menu (`IconButton` + NextUI Dropdown, as today). Icon-only
  actions need a label.
- **Dense grids** (attendance month grid, OrgTable document view, payroll) may stay as `<table>` with the same header
  and cell classes in `overflow-x-auto`. They must give phones either a list alternative or a visible scroll hint
  (fade edge plus a sticky first column).
- **Pagination** (`components/pagination/Pagination.tsx`, rebuild, same props): `<nav aria-label={t('list.pagination')}>`
  with buttons `h-10 min-w-10`, the current page `bg-primary text-white aria-current="page"`, a native select for
  rows per page, and a "1-20 of 134" summary. ResponsiveList's "Show more" stays for feeds.

#### Badge and status chip: `components/ui/badge.tsx` (new) + `lib/ui/status.ts` (new)

- `Badge`: `inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium`, with tone →
  `bg-{tone}-soft text-{tone}-text` (§3.1). Tones: `neutral | info | success | warning | danger | brand | must`.
  Optional `dot` (6px) and `icon`. Wrapping is allowed (`whitespace-normal`). Max one line on table cells; use a
  `title` only as an extra.
- `statusTone(kind, status)` is the single map:

  | Kind         | Status                       | Tone      |
  | ------------ | ---------------------------- | --------- |
  | `request`    | REQUEST/PENDING (waiting)    | `warning` |
  | `request`    | IN_APPROVAL (list "PENDING") | `info`    |
  | `request`    | ACCEPTED/APPROVED            | `success` |
  | `request`    | REJECTED                     | `danger`  |
  | `request`    | CANCELLED                    | `neutral` |
  | `login`      | ACTIVE                       | `success` |
  | `login`      | MUST_CHANGE_PASSWORD         | `warning` |
  | `login`      | PENDING                      | `info`    |
  | `login`      | LOCKED                       | `danger`  |
  | `login`      | others                       | `neutral` |
  | `company`    | ACTIVE                       | `success` |
  | `company`    | PENDING                      | `warning` |
  | `company`    | SUSPENDED                    | `danger`  |
  | `company`    | REJECTED/CLOSED              | `neutral` |
  | `attendance` | on time                      | `success` |
  | `attendance` | late / early                 | `warning` |
  | `attendance` | absent / missed              | `danger`  |
  | `attendance` | leave                        | `info`    |
  | `attendance` | holiday / weekend            | `neutral` |

  Labels keep coming from the existing keys (`list.status.*`, `emp.loginStatus.*`, `plat.status.*`).

- `StatusPill` (PageHeader.tsx) and `RequestStatus` (ListControls.tsx) keep their exports and props but render
  `Badge` + `statusTone`. Move `StatusPill` into `components/ui/badge.tsx` and re-export it from `PageHeader.tsx`.
- **Count badge** (nav, tabs, bell): `min-w-5 h-5 rounded-full bg-destructive px-1.5 text-[11px] font-semibold
text-white tabular-nums`, with an sr-only `t('nav.waiting', {n})`. **Unread dot:** `h-2 w-2 rounded-full
bg-primary` with sr-only text.

#### Tabs: `components/ui/tabs.tsx` (update)

`TabsList` takes a `variant`:

- **`underline`** (page level and dialog sections): a full-width `border-b`. Triggers are
  `h-10 px-3 text-sm font-medium text-secondary-fg data-[state=active]:text-primary-text` with a 2px
  `bg-primary` indicator. The list scrolls sideways on phones (`overflow-x-auto no-scrollbar`, keeping the
  active tab in view). It takes an optional count Badge.
- **`segmented`** (2-4 options inside a panel): `inline-flex rounded-lg bg-gray-100 dark:bg-white/5 p-1`, triggers
  `h-8 rounded-md px-3`, active `bg-background shadow-sm text-foreground`. On phones the whole control is
  `h-10`.
- Triggers wrap Khmer (`whitespace-normal`, `min-h-10`). Radix supplies the roles and arrow keys.

What uses what:

- **Replaced by Tabs:** NextUI `Tabs` (organization, employees, platform, AssignmentDialog), `RequestTabs`
  (approval kinds; keep its export, render underline Tabs), `OpsShell` tablist, `PostDialog` TabButton, the
  `OrgTable` segmented control, the `InvitePicker` segment, the NotificationPanel tabs.
- **`FilterChips`** (`components/lists/ListControls.tsx`) stays for status and kind filters: chips
  `h-9 md:h-8 rounded-full px-3 text-sm`, phones `min-h-10`, selected `bg-primary text-white`, with
  `aria-pressed`. Use `role="group"` with an `aria-label`, not radiogroup.

#### Dialog and Sheet: `components/ui/dialog.tsx`, `components/ui/sheet.tsx` (update)

**DialogContent props:**

- `size`: `sm` 400px, `md` 560px (default), `lg` 720px, `xl` 960px.
- Desktop: centred, `rounded-2xl shadow-xl`, `max-h-[85dvh]`, laid out `grid grid-rows-[auto_1fr_auto]`.
- **Phones (<640px): a bottom sheet.** `inset-x-0 bottom-0 top-auto w-full max-w-none translate-x-0 translate-y-0
rounded-t-2xl max-h-[92dvh]`, slide-in-from-bottom. The footer gets `pb-[calc(1rem+env(safe-area-inset-bottom))]`.

**Parts:**

- `DialogHeader`: `px-4 sm:px-6 pt-4 sm:pt-5 pb-2 text-left`.
- `DialogTitle`: `text-lg font-semibold pr-10`, wrapping allowed.
- `DialogDescription`: `text-sm text-muted-foreground`.
- **New `DialogBody`**: `overflow-y-auto px-4 sm:px-6 py-2`.
- `DialogFooter`: `flex flex-col-reverse gap-2 sm:flex-row sm:justify-end px-4 sm:px-6 py-3 border-t border-border`.
  Phone buttons are full width; the primary button sits on the right on desktop and on top on phones.
- **Close button**: an `IconButton` (40px) at `absolute right-2 top-2` with `label={t('common.close')}` and a visible
  focus ring.

**Other dialog components:**

- `Sheet`: the same close button. Side sheets are `w-full sm:max-w-md`. Use them for NotificationPanel, mobile filters
  and the nav drawer.
- `AlertDialog` (`components/ui/alert-dialog.tsx`, currently unused): the spec for "discard changes?" inside
  another dialog.
- `confirmAction` (`components/ui/confirm.tsx`): keep the API. Restyle it to Dialog `size="sm"`, and its confirm
  button to `Button variant={danger ? 'danger' : 'primary'}`. This removes `bg-[#596AF4]` at line 83.
- **NextUI Modal** (where it stays): `placement="auto"` (a bottom sheet on phones), `scrollBehavior="inside"`,
  `size` mapped as above (`5xl` is not allowed; use `3xl` max), `classNames={{ base: 'rounded-2xl', header: 'text-lg
font-semibold', footer: 'border-t border-border' }}`, and **never** `hideCloseButton`.

#### Page header and page shell

**`PageShell`** (`components/layout/PageShell.tsx`, new):

```tsx
<PageShell width="full|wide|form|narrow">
```

- It renders `h-full overflow-y-auto bg-canvas`, with an inner `mx-auto w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8
space-y-4 sm:space-y-6`.
- Max widths: `full` none (lists, board, calendar), `wide` `max-w-6xl` (settings, detail pages), `form` `max-w-3xl`
  (check-in, profile, forms), `narrow` `max-w-xl` (account).
- It adds `pb-24` when a sticky action bar is shown (prop `bottomBar`).

**`PageHeader`** (`components/management/PageHeader.tsx`, update; keep the props, add new ones):

- The icon tile is `h-10 w-10 rounded-lg bg-primary-soft text-primary`. The component sets the icon colour, so
  callers pass an iconsax icon with `color="currentColor"`.
- `h1` is `text-xl font-bold text-foreground`; the subtitle is `text-sm text-muted-foreground`.
- **New props:**
  - `back?: { href, label }`: a link above the title with ArrowLeft.
  - `meta?: ReactNode`: badges or reason under the title.
  - `breadcrumbs?`: reuses `components/breadcrumb.tsx`.
- Actions are `flex flex-wrap justify-end gap-2`.
- **On phones**, keep today's behaviour: the title goes to the top bar via `usePageTitle`. The page shows the subtitle,
  meta and actions. When there are more than 2 actions, the extras collapse into a ⋯ menu.

#### Empty, loading and error states

- **`EmptyState`** (`components/ui/empty-state.tsx`, new; move it from `features/org/components/common.tsx:270`, which
  re-exports it):
  - Props: `icon`, `title`, `hint?`, `action?`, `compact?`.
  - Look: centred, `rounded-2xl border border-dashed border-border py-12 px-6`, icon 40px in `text-gray-400`
    (decorative), title `text-sm font-semibold text-foreground`, hint `text-sm text-muted-foreground`, action
    `Button md`.
  - Replaces `no_data.svg` images, bare `<p>`s, and table cells with "No data".
- **`ErrorState`** (`components/ui/error-state.tsx`, new; generalise `ListError`, which re-exports it):
  - Props: `message`, `onRetry`.
  - Look: a `danger-soft` box with an icon, `role="alert"`, and a `Button variant="secondary"` that says
    `t('list.retry')`.
  - **Every data load must render it on failure.** A toast alone is not enough, and an empty state is wrong.
- **Loading:** `components/ui/skeletons.tsx` stays the standard (`ListSkeleton`, `PanelSkeleton`,
  `StatCardsSkeleton`, `CalendarSkeleton`, `FormSkeleton`, `PageSkeleton`). Update its `CARD` constant to the Card
  classes. For inline waiting use a `Spinner` (export from skeletons: `role="status"` + sr-only
  `t('list.loading')`). Don't use NextUI Spinner, lucide `Loader2` or hand-made `border-b-2` divs outside buttons.
- **`Banner`** (`components/ui/banner.tsx`, new):
  - Props: `tone` (`info | warning | danger | success | must`), `icon`, `title`, `children`, `action`.
  - Look: `rounded-2xl p-4`, in soft tones.
  - Used for "needs your confirmation" (Board), "missing people" (balances), "moved to Organization", and setup hints.

#### Toast: `app/layout.tsx` `<Toaster>` (update)

- **Position:** `top-center`, with `containerStyle={{ top: 'calc(4.5rem + env(safe-area-inset-top))' }}` so toasts
  sit below the top bar on every device.
- `toastOptions`:
  - `className: 'text-sm rounded-2xl shadow-lg border border-border bg-background text-foreground'`.
  - Duration: success 3s, error 6s.
  - Icon theme: success `#047857`, error `#DC2626`.
- Toast text is always from `t()`. Errors from the API use the existing `errorMessage` helpers.
- `showToast` (`features/leave/api/leaveManage.ts`) stays as a wrapper.
- `MessageDialog` result popups become a toast (stage 3, per caller).

#### Navigation: `components/dashboard-nav.tsx`, `components/layout/sidebar.tsx`, `BottomNav.tsx`, `header.tsx` (update)

- **Sidebar**
  - Widths: 248px open, 76px minimised.
  - Items: `min-h-10 rounded-lg px-3 py-2 text-sm`, active `bg-primary-soft text-primary-text font-semibold` with
    the 3px indicator (as today), icons 20px `currentColor`.
  - Section labels per F7. Khmer labels wrap to 2 lines.
  - Counts per the Badge spec.
  - Sections per F13.
- **Top bar**
  - `h-16` with safe-area padding (as today).
  - On phones: the page title is `text-lg font-bold`, `line-clamp-1`. If a page has `PageHeader back`, a back
    `IconButton` appears on the left.
  - The leave-tip popover follows F10.
  - Bell and avatar are 40px.
- **BottomNav**
  - Keep the 5 slots and the centre Scan button.
  - Tabs `min-h-14`, label 12px `line-clamp-1`, icon 24px.
  - Active: `text-primary-text` with a Bold icon, plus `aria-current`.
  - Badge per spec, using `ring-background` (not `ring-white`, for dark mode).
- **Mobile drawer** (Sheet): same items as the sidebar.

### 3.6 Dark mode

Keep it: `next-themes`, class strategy, toggle in the header and on `/account`. With the tokens above, most screens
work by using `bg-background`, `text-foreground`, `border-border` and the `*-soft` / `*-text` pairs instead of
`bg-white` or `text-gray-900`. Every package must open its screens in dark mode and fix:

- white-on-white text;
- `#374151` icons on a dark background;
- chips without dark variants;
- `ring-white`.

---

## 4. Page layout patterns

### 4.1 List page

**Used by:**

- `/requests`, `/admin/requests`, `/admin/signups`, `/admin/profile-changes`
- `/summary/attendance`, `/admin/attms`
- `/admin/employees` (each tab), `/platform/companies` (Companies tab)
- Board's post feed (a card variant)

**Layout**, top to bottom:

```
PageShell width="full"
  PageHeader (icon, title, subtitle, actions: primary "New …" / Export)
  [Approval-kind or page Tabs (underline)]        ← only if >1 tab
  Filter bar:  desktop: SearchBox (w-72) · NativeSelect/Period · FilterChips (status) · spacer · secondary actions
               phone:   SearchBox full width + "Filters" Button (badge = active filter count) → Sheet with the selects;
                        FilterChips (status) as a horizontally scrolling row under it
  [Banner]                                       ← action needed first
  ResponsiveList (table ≥ md, cards < md) with ListSkeleton / EmptyState / ErrorState
  Pagination or "Show more"
  [Sticky bulk bar when rows selected: above BottomNav on phone, safe-area padded]
```

Row click opens the **detail dialog** (§4.2); it doesn't navigate. The exceptions are `/admin/attms/[empl_id]`,
`/admin/ums/[id]` and `/platform/companies/[id]`, which are detail pages with `PageHeader back`.

### 4.2 Detail dialog

**Used by:** `RequestDialog`, Board `PostDialog`, `EventDialog` (view), `ProfileChangesReview` detail, the platform
reason dialogs (merge them into one `ReasonDialog` inside the platform package).

**Layout:** a Dialog `size="md"`, or `lg` for posts.

1. **Header:** kind icon tile (40px, soft tone) + title (`line-clamp-2`) + status `Badge`, with meta (who · when)
   under it.
2. **Body sections**, separated by `space-y-5`. Each section has a heading `text-sm font-semibold text-foreground`.
   - The details are a `dl` grid: `grid-cols-[minmax(7rem,auto)_1fr]` on desktop, stacked on phones.
   - Approval steps are a vertical stepper whose bubbles use `statusTone` colours.
   - History is a list with `text-muted-foreground` times.
3. **Footer:** the destructive or secondary action on the left (desktop), the primary on the right. A reason
   textarea (when rejecting) appears inside the body as a `FormField`, never as a second stacked modal.

### 4.3 Form (dialog or page)

**Used by:**

- Dialogs: new request (`NewFormRequest` → `FormFiller`, `addLeave`, `addOverTime`), `update-user-info`,
  `UpdateWorkHoursModal`, `EventDialog` (edit), `PostFormDialog`, `UnitDialog`, `FormEditor`.
- Pages: `/profile`, `/setup`, the signup steps.

**Rules:**

- One column on phones. On desktop, up to 2 columns for short paired fields (start/end date, first/last name).
- Fields use `FormField` or the NextUI `label` prop.
- Group related fields in `<fieldset>` with a `<legend className="text-sm font-semibold">`.
- Read-only computed info (balance, duration, approvers) is a `Card tone="soft"` above the footer. Approvers are a
  read-only list, with no buttons.
- **Validation:** inline on blur and on submit. On submit, focus the first invalid field. Server errors are shown in
  `ErrorState` at the top of the form, and a toast.
- **Footer:** Cancel (`secondary`) and Submit (`primary`, `loading`), sticky at the bottom of the dialog.
- Closing a form with unsaved changes asks first (the Board pattern, via `AlertDialog`). Only add this where the
  screen already tracks a dirty state; don't add new state logic.
- **Wizard steps** (signup) use `AuthSteps` from AuthShell, with the step count visible.

### 4.4 Dashboard / home

**Used by:** `/` (and the platform `/platform/companies` overview cards).

```
PageShell width="full" (bg-canvas)
  sr-only h1 (keep)
  Row 1: TodayCheckIn card (full width on phone; lg: 2/3) + quick actions card (New request, Scan — lg: 1/3)
  Row 2: Leave balances — phone: swipe carousel with dots; lg: grid-cols-3 (Annual / Sick / Special), each a Card with
         label (text-sm text-muted-foreground), KPI (text-2xl tabular-nums), sub-line "used x of y"
  Row 3: AttendanceCard (lg: 1/2) + Overtime card (lg: 1/2)
  Row 4: Team leave (CalendarListComponent) (lg: 1/2) + BoardPreview (lg: 1/2)
grid gap-4 lg:gap-6; every widget is a Card (level 0); a whole-card link uses the stretched-link pattern;
each widget has its own skeleton, EmptyState and ErrorState
```

### 4.5 Settings page

**Used by:** `/admin/snp` (desktop only), `/account` (phone), `/admin/company`, and Board settings (inside a dialog).

**Desktop (`/admin/snp`), using `PageShell width="wide"`:**

- The left side is a `SectionNav`: a vertical list, `w-60 shrink-0`, grouped "Company" / "Operations". Items are
  `min-h-10` with a label and a 1-line hint (`text-xs text-muted-foreground`, wrapping, not truncated). It has
  `aria-current`. Below `xl` it becomes a horizontal scroll row above the content.
- The content's level-2 navigation uses underline `Tabs` (the OpsShell sub-tabs). A level-3 choice uses segmented
  `Tabs`.
- Each settings group is a `Card` whose `CardHeader` has a title and description, with fields in `CardContent` and
  Save in `CardFooter`, right-aligned.
- Hide sections and sub-tabs the user can't use (E1); never show them disabled.

**Phone (`/account`), using `PageShell width="narrow"`:**

- The profile header card comes first, then `SettingsSection` groups.
- `SettingsSection` (`components/ui/settings-section.tsx`, new) is a group title `text-xs font-semibold
text-muted-foreground` plus a Card whose rows are `min-h-12`, each with an icon, label, value or chevron, and a
  `border-t` divider.
- It replaces the local `Section`/`Row` components in `account/page.tsx` and `MyProfile.tsx`.

### 4.6 Which page uses which pattern

| Pattern                 | Pages                                                                                                                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List                    | requests, admin/requests, admin/signups, admin/profile-changes, summary/attendance, admin/attms, admin/employees, platform/companies, board (card feed)                                                                                                                   |
| Detail page             | admin/attms/[empl_id], admin/ums/[id], platform/companies/[id]: `PageShell wide` + `PageHeader back meta` + Cards                                                                                                                                                         |
| Detail dialog           | RequestDialog, PostDialog, EventDialog (view), ProfileChangesReview detail, platform reason dialogs                                                                                                                                                                       |
| Form                    | NewFormRequest/FormFiller, addLeave, addOverTime, update-user-info, UpdateWorkHoursModal, EventDialog (edit), PostFormDialog, UnitDialog/AssignmentDialog/PeopleDialogs, FormEditor, profile, setup, signup                                                               |
| Dashboard               | `/`                                                                                                                                                                                                                                                                       |
| Settings                | admin/snp, account, admin/company, BoardSettings                                                                                                                                                                                                                          |
| Special (keep, restyle) | `/checkin` (`PageShell form`: big clock card, status Badge, places list), `/calendar` (month grid on desktop, agenda on phone), `/admin/organization` (tabs: overview/chart/table/reporting; the chart keeps its canvas), auth pages (AuthShell), checkin-display (kiosk) |

---

## 5. Implementation plan

### 5.0 Rules for every agent in stages 2 and 3

1. **Ownership.** Change only the files your package owns (lists below). If you need a change in someone else's file,
   write it as `NEEDS:` in your report. Don't make it yourself.
2. **`lib/i18n/messages.ts` is shared.**
   - Edit only the namespaces assigned to you (§5.3).
   - To add a namespace, use a prefix that is unique to your package (listed per package).
   - Use small `Edit` operations. Never rewrite the file. Add every key to **both** `en` (starts at line 11) and `km`
     (starts at line 2884), in the same position.
   - Re-read the file just before each edit, because another agent may have edited it in parallel.
3. **Behaviour.** No changes to behaviour, API calls, routes, permissions, state logic or props contracts of shared
   components. Restyling, re-markup for accessibility, i18n, and splitting files are allowed. Keep exports so that
   imports elsewhere still work.
4. **Packages.** No new npm packages and no `package.json` edits.
5. **Acceptance** for every package:
   - `npx tsc --noEmit` is clean and `npm run lint` shows no new errors.
   - No raw hex in the TSX you touched, except the data palettes allowed in §3.1.
   - No `text-gray-400` on text, no `text-[10px]`/`text-[11px]` (except numeral count badges), and no `slate-*`.
   - Every string you touch is in EN and KM.
   - Checked at 390px (phone) and 1280px (desktop), and in dark mode. Optionally run `npm run dev` in mock mode
     (`docs/demo-mode.md`), then stop the server.
   - Existing e2e specs touching your area (`e2e/*.spec.ts`) still describe the same flows. Don't edit e2e
     selectors unless a text change forces it; if it does, report the change.
6. **Commits.** Commit nothing unless the coordinator says so.

### 5.1 Stage 2: shared foundation (one agent, before stage 3)

**Owns:**

- `tailwind.config.js`, `app/globals.css`, `app/layout.tsx`
- `components/ui/**` (all, including the new files)
- `components/layout/**` (header, sidebar, BottomNav, ScanButton, providers, ConditionalHeader, LanguageSwitcher,
  ThemeSwitcher, ThemeToggle, MobileAppDialog, RouteAccessGuard markup only), plus the new
  `components/layout/PageShell.tsx` and `components/layout/account/*`
- `components/dashboard-nav.tsx`, `components/breadcrumb.tsx`, `components/brand/**`
- `components/management/PageHeader.tsx`, `components/lists/**`, `components/pagination/**`, `components/modal/**`,
  `components/datecustom/**`
- New: `lib/ui/status.ts`
- `constants/data.ts` (titles only)
- messages.ts namespaces `list`, `common`, `nav`, `download`, plus new `ui`

**Work, in order:**

1. **Tokens** (§3.1, §3.3): CSS variables in light and dark, the Tailwind colour additions (`canvas`, `primary-soft`,
   `primary-text`, `brand`, `*-soft` / `*-text`, `secondary-fg`), `--radius: 0.625rem`, the `nextui()` theme.
2. **globals.css:** fixes F1, F2, F6 (next/font in layout), F21 (dead CSS), and the Khmer rules (§3.2).
3. **components/ui:**
   - Update Button (+ `loading`), Input, Textarea, Select (+ NativeSelect), Tabs (variants), Dialog (sizes, phone
     sheet, DialogBody, close button), Sheet, Card, confirm, skeletons (CARD constant + Spinner), tooltip, and the
     time-picker trigger.
   - Add `icon-button`, `badge` (+ StatusPill), `form-field`, `empty-state`, `error-state`, `banner`,
     `settings-section`.
   - Deprecate `message-dialog` in JSDoc.
4. **Lists:**
   - `ResponsiveList` table and card classes, phone targets (F17).
   - `ListError` → `ErrorState` re-export.
   - `FilterChips`, `RequestStatus` → Badge, `RequestTabs` → Tabs, `SearchBox` label prop (keep the old call
     signatures working; the label is optional, falling back to the placeholder text).
   - `Pagination` rebuilt (F18).
5. **Layout:**
   - `PageShell`, `PageHeader` (new props).
   - Nav fixes F7-F10 and F13; BottomNav spec; header split (F12) and its strings (F11).
   - Toaster (F20).
6. **Re-export shims** so stage 3 imports work: `features/org/components/common.tsx` keeps exporting `EmptyState`.
   The `features/org` file belongs to WP-D, so leave a `NEEDS:` note for WP-D to switch it to a re-export. Until
   then, both copies exist.
7. **A visual check page is not allowed** (no new routes). Check the result by opening `/`, `/requests`,
   `/admin/requests` and `/admin/snp` in mock mode.

**Stage 2 acceptance** (in addition to §5.0.5):

- `bg-primary` and NextUI `color="primary"` render `#4F46E5`.
- Tab-key focus is visible on an input, a NextUI Select, a dialog close button and a nav item.
- Coloured borders work again (e.g. `border-red-600`).
- Khmer UI uses Kantumruy Pro (check computed fonts in devtools), and the Network tab shows no request to
  fonts.googleapis.com.
- All previous exports of the files it owns still exist, with the same names and compatible props.
- Write a short "How to use" note at the top of each new component file (JSDoc). Append a "Stage 2 result" section
  to this file listing the final component APIs.

### 5.2 Stage 3: area packages (run in parallel after stage 2; ownership is disjoint)

Each package owns exactly the files listed. "Fix" means the findings in §2 for that area plus applying §3 and §4.

#### WP-A: Auth, account and public pages

- **Owns:**
  - `app/(auth)/**`, `features/auth/**`
  - `app/checkin-display/**`, `app/offline/**`, `app/not-found.tsx`, `app/term_and_conditions/**`
  - `app/(summary)/account/**`, `app/(summary)/profile/**`
  - `features/profile/components/MyProfile.tsx`, `features/profile/components/AccountSkeleton.tsx`,
    `features/profile/hooks/**`, `features/profile/api/**` (read only)
- **Namespaces:** `auth`, `signin`, `signup`, `employeeSignup`, `companySignup`, `approval`, `termsModal`, `twofa`,
  `profile`, `offline`, `device`, `demo`. New ones use prefixes `setup`, `notFound`, `terms`.
- **Fix:** A1-A16.
  - Remove the Chakra import from signin (one OTP Input).
  - `PasswordField` in `features/auth/components/`.
  - `/account` and `/profile` use `SettingsSection` and `PageShell narrow/form`.
- **Accept:**
  - Sign-in, sign-up (both), setup, the 2FA modal and forgot password all work with the keyboard only.
  - No Chakra import remains in `app/(auth)`.
  - 404 and Terms are in KM.
  - checkin-display shows an error state without `?l=`.

#### WP-B: Home, my attendance, check-in, calendar, team attendance

- **Owns:**
  - `app/(summary)/page.tsx`, `app/(summary)/loading.tsx`, `app/(summary)/checkin/**`, `app/(summary)/calendar/**`,
    `app/(summary)/summary/**`, `app/(summary)/admin/attms/**`
  - `features/attendance/components/{AttendanceCard,TodayCheckIn,TeamAttendance,attendanceDetail,MachineSyncButton}.tsx`,
    `features/attendance/hooks/**`
  - `features/calendar/**`
  - `features/schedule/components/UpdateWorkHoursModal.tsx`
- **Namespaces:** `sump`, `sumc`, `today`, `cal`, `team`, `ckin`, `leaveTip`, `sync`. New ones use the prefix `home`.
- **Fix:** B1-B20 and F26.
  - Dashboard per §4.4.
  - Calendar phone agenda (B7).
  - attendanceDetail: FilterChips, ExportButton (make it local in `features/attendance/components/ExportButton.tsx`),
    `tx()` → `t()`.
- **Accept:**
  - `/checkin` scrolls on a 640px-tall phone.
  - Home shows all 3 leave cards at once at ≥1024px.
  - No `opacity-0` hover-only controls below `xl`.
  - Calendar is usable at 390px.

#### WP-C: Request and Approve

- **Owns:**
  - `app/(summary)/requests/**`, `app/(summary)/approvals/**`, `app/(summary)/admin/requests/**`,
    `app/(summary)/admin/signups/**`, `app/(summary)/admin/profile-changes/**`
  - `features/requests/**` (including `forms/*`, `approvalKinds.ts`, `hooks`)
  - `features/leave/components/addLeave.tsx`, `features/overtime/components/addOverTime.tsx`
  - `features/notifications/**`
  - `features/profile/components/ProfileChangesReview.tsx`
- **Namespaces:** `my`, `review`, `appr`, `notif`, `req`, `rf`, `forms`, `signupReq`, `pc`, `leaveAct`. New ones use
  the prefix `reqx`.
- **Fix:** C1-C22.
  - Reskin addLeave and addOverTime (C16): same Dialog, `FormField`, NextUI DatePicker, toast instead of
    MessageDialog, shared `ApproverList` and `RequestFooter` in `features/requests/components/`. **Do not change the
    submit or validation logic.**
  - NotificationPanel on Sheet.
  - Phone filter sheet on ApprovalsInbox.
- **Accept:**
  - The whole request flow works with the keyboard only, from New request through each form type, Send, open detail,
    and Approve/Reject (single and bulk).
  - Status colours are identical in the list, the dialog and notifications.
  - Notification relative times are in Khmer when KM is selected.
  - Nothing is hidden behind BottomNav or the bulk bar at 390px.

#### WP-D: People, organization, accounts

- **Owns:**
  - `app/(summary)/admin/employees/**`, `app/(summary)/admin/ums/**`, `app/(summary)/admin/organization/**`
  - `features/employees/**`, `features/org/**`
  - `features/summary/**` (`details/client.tsx`)
  - `features/leave/components/SetAnnualLeaveModal.tsx`
  - `app/mock/**`, `components/tables/**` (delete it after removing its last import)
  - `lib/i18n/tableKm.ts`: may delete it only when grep shows no callers remain anywhere. Otherwise leave it.
- **Namespaces:** `emp`, `ums`, `org`, `orgset`, `access`, `admins`. New ones use the prefix `empx`.
- **Fix:** D1-D19 and F27.
  - `PersonPicker` replaces the ManagerModal and UpdateEmplModal internals (D16).
  - `features/org/components/common.tsx` re-exports `EmptyState` from `components/ui`.
  - `update-user-info.tsx` fully translated.
  - `details/client.tsx` uses the shared Pagination.
- **Accept:**
  - `grep -n "tx(" features/employees features/org features/summary` → 0.
  - `update-user-info` has 0 hard-coded English strings.
  - Employees page usable at 390px (cards) and 1024px.
  - The org tree can be operated with the keyboard (select unit, expand/collapse).

#### WP-E: Settings and HR operations

- **Owns:**
  - `app/(summary)/admin/snp/**`, `app/(summary)/admin/company/**`
  - `features/settings/**`, `features/policies/**`, `features/operations/**`, `features/salary/**`
  - `features/leave/components/LeaveBalancesTable.tsx`
  - `features/overtime/components/{JobTypesPanel,OvertimeBalancesView}.tsx`
  - `features/schedule/components/{MonthWorkingDaysView,ScheduleKindsDialog}.tsx`
  - `features/attendance/components/ExceptionsPanel.tsx`
  - `features/checkin/**`
- **Namespaces:** `settings`, `companyInfo`, `brand`, `roles`, `pol`, `rp`, `ops`, `attops`, `otops`, `otEdit`,
  `payroll`, `exc`, `kinds`, `jtypes`, `obal`, `lbal`, `ltypes`. New ones use the prefix `setx`.
- **Fix:** E1-E13.
  - `SectionNav` (local to `app/(summary)/admin/snp/` or `features/operations/components/SectionNav.tsx`).
  - Tables → `ResponsiveList`.
  - `slate` → `gray`.
- **Accept:**
  - No settings section opens onto "no access".
  - Settings is usable at 1024px with the sidebar open (no horizontal page scroll).
  - OvertimeBalancesView and MonthWorkingDaysView are fully in KM.

#### WP-F: Board and platform

- **Owns:** `app/(summary)/board/**`, `features/board/**` (including `BoardPreview.tsx`, which the home page imports
  but does not own), `app/(summary)/platform/**`, `features/platform/**`.
- **Namespaces:** `board`, `boardSet`, `plat`. New ones use the prefix `boardx`.
- **Fix:** G1-G16.
  - Board pages use the shared Button, Badge, NativeSelect, Tabs and IconButton.
  - Platform uses page Tabs (Companies, Activity, Admins), drops the duplicate status tabs, and makes one
    `ReasonDialog`.
  - Update `docs/ui-ux/README.md` colour notes to the new tokens. WP-F owns that file.
- **Accept:**
  - Edit and delete are visible and labelled on touch.
  - The post card has valid markup (no nested interactive roles).
  - Header actions wrap at 390px in KM.
  - Platform tables have a named actions column.
  - The existing `e2e/board.spec.ts` and `e2e/org-table.spec.ts` flows are unchanged. `org-table` belongs to WP-D;
    WP-F must not touch it.

### 5.3 Namespace map (messages.ts) and conflicts

Namespaces not listed above (`list`, `common`, `nav`, `download`, `ui`) belong to stage 2. During stage 3 they are
**append-only**: you may add a key with your package prefix inside `common` (e.g. `common.boardxShare`). Prefer your
own namespace.

Two namespaces are used by more than one package:

- `confirm` belongs to stage 2; packages pass their own texts to `confirmAction`.
- `leaveTip` belongs to WP-B. The header that renders it belongs to stage 2, which reads only existing keys.

### 5.4 Order and hand-offs

1. Stage 2 runs alone. It finishes with tsc clean and the "Stage 2 result" section appended here.
2. WP-A to WP-F run in parallel.
   - Each ends with a report: findings fixed (IDs), findings skipped and why, `NEEDS:` for other owners, and screens
     checked.
   - The coordinator then runs `npx tsc --noEmit` and `npm run lint` once on the merged tree, and passes any `NEEDS:`
     to the owner in a short follow-up round.
3. Functional bugs listed at the end of §2 go to `frontend-dev`, separate from the redesign.

---

## 6. Assumptions

- ASSUMPTION: The brand action colour is **indigo-600 `#4F46E5`**, matching `docs/ui-ux/README.md` and the active nav.
  `#596AF4` stays only as a decorative brand accent, because white text on it fails AA (4.38:1).
- ASSUMPTION: Both NextUI and shadcn/Radix are kept and themed with the same tokens; replacing NextUI's 74 usages
  would risk behaviour changes. Chakra is no longer imported (its 2 uses become a plain OTP Input), but it is not
  uninstalled, because `package.json` must not change.
- ASSUMPTION: Fonts are Inter + Kantumruy Pro through `next/font/google` (no new package). It downloads at build time;
  if the build machine is offline, stage 2 should fall back to keeping the `@import` and report it.
- ASSUMPTION: Input borders use gray-300 (1.5:1) together with an always-visible label and a strong focus ring. This
  is common practice; a strict reading of WCAG 1.4.11 would need about gray-500 borders. Revisit if an audit requires
  it.
- ASSUMPTION: The app canvas becomes gray-50 with white cards on every page. Today only home does this. It is a
  visual change only.
- ASSUMPTION: The sidebar regrouping (F13: "Manage Attendance" moves to a "Team" section and is renamed "Team
  attendance") changes labels and order, not access, so it counts as presentation.
- ASSUMPTION: Hiding tabs and sections a user cannot use (D14, E1), instead of showing them disabled, is presentation;
  the permission checks stay the same.
- ASSUMPTION: Findings that need logic changes (the PlatformAdmins picker, platform form validation, the YES_NO rule,
  dispatch during render) are listed as functional bugs for `frontend-dev`, not as redesign work.
- ASSUMPTION: This review is from reading code only; the app was not run, so the screenshot-level checks are left to
  stages 2-3 (390px / 1280px / dark).
- ASSUMPTION: The line numbers come from the tree on 2026-12-28. Stage 2 edits shared files, so stage 3 agents should
  re-locate each finding by its content if a line has moved.

---

## Stage 2 — as built

Written 2026-12-28 by the stage 2 agent. **Stage 3 builds against this section.** Every file below has a
"How to use" JSDoc at the top. Every old export of the stage 2 files still exists with compatible props.
Checks: `npx tsc --noEmit -p .` is clean (0 errors). `next lint` on the changed files shows only old warnings.
The running `next dev` compiles `/`, `/requests`, `/admin/requests`, `/admin/snp`, `/admin/employees` and
`/platform/companies` without errors.

### Tokens (tailwind.config.js + app/globals.css)

The CSS variables live in `app/globals.css`: light values in `:root`, dark values in `.dark`. Triplet colours accept
opacity modifiers (`ring-ring/30`). The `*-soft` colours are full colours and do not.

| Use                     | Class                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surface / page / text   | `bg-background`, `bg-canvas`, `text-foreground`, `text-secondary-fg` (gray-600), `text-muted-foreground` (gray-500, the lightest colour for text) |
| Borders                 | `border-border` (default), `border-input` (fields)                                                                                                |
| Action colour (#4F46E5) | `bg-primary`, `text-primary-foreground`, `hover:bg-primary-hover`, `bg-primary-soft`, `text-primary-text`, `ring-ring`                            |
| Decoration only         | `bg-brand` / `text-brand` (#596AF4). Never use it for text or button fills.                                                                       |
| Danger                  | `bg-destructive`                                                                                                                                  |
| Tone pairs              | `bg-{danger,success,warning,info,neutral,must}-soft` + `text-{…}-text`                                                                            |
| Radius                  | `--radius` 0.625rem: `rounded-lg` 10px (controls), `rounded-2xl` (surfaces), `rounded-full` (chips)                                               |
| Z-index                 | `z-sidebar` 10, `z-header` 20, `z-sticky` 30, `z-dropdown` 50, `z-overlay` 60, `z-dialog` 70, **`z-popover` 75**, `z-toast` 80                    |
| Fonts                   | `font-sans` = Inter + Kantumruy Pro (next/font, self-hosted) + Noto Sans Khmer + system-ui                                                        |
| Utility                 | `no-scrollbar` (sideways scroll rows)                                                                                                             |

- **NextUI theme:** `primary` is #4F46E5, `focus` is #6366F1 / #818CF8, `danger` is #DC2626, `success` is #047857 and
  `warning` is #B45309. Dark mode sets background and `content1` to #111827. Radius is 6 / 10 / 16px. The compiled
  CSS shows `--nextui-primary` and `--primary` both at 243° 75% 59%.
- **globals.css:**
  - Removed: `input:focus { outline:none !important }`, the `html * { border-color … !important }` override, the
    Google Fonts `@import`, the `body { font-family }` rule, and the dead CSS: `.aaa` ×2, `.containerss` /
    `.item-*`, `.text`, `.montserrat-head`, `.animated-text`, the custom-checkbox block, all FullCalendar `fc-*`
    rules (FullCalendar is not imported anywhere) and `.sticky-columns-table`.
  - Added: a global `:focus-visible` outline (2px, ring colour, offset 2px), and the Khmer rules (`:lang(km)` line
    height 1.65; no uppercase and no wide tracking under `km`).
  - Kept, tokenised: `.custom-scroll` (one copy), `.sticky-header-table`, `.gradient-text` and `.custom-loader`.
- **app/layout.tsx:**
  - Fonts load with `next/font/google`. They downloaded fine: the dev server serves Kantumruy Pro and Inter from
    `/_next/static/media`, and the page HTML has no googleapis or gstatic URL.
  - `<AppToaster />` replaces the bare `<Toaster>`.
  - `NextTopLoader` keeps the brand #596AF4. It is decoration only.

### Components (import paths)

**Buttons**

- `@/components/ui/button`
  - `Button`, `buttonVariants`, `ButtonSpinner`.
  - variant: `primary` (default) | `secondary` | `ghost` | `danger` | `danger-outline` | `must` | `link`. The
    aliases `default`, `destructive` and `outline` still work.
  - size: `sm` (h-9) | `md` (default, h-10) | `lg` (h-12) | `icon` (40×40). The alias `default` still works.
  - `loading?: boolean`: adds a spinner, sets `aria-busy` and disables the button. `asChild` is kept.
  - Labels wrap.
- `@/components/ui/icon-button`
  - `IconButton`.
  - Props: `{ label: string (required → aria-label + tooltip), icon, variant?: 'ghost'|'secondary'|'danger',
size?: 'md'|'sm', pressed?, tooltip?: boolean = true, tooltipSide? }` plus the button attributes.

**Status and counts**

- `@/components/ui/badge`
  - `Badge { tone?: Tone, dot?, icon?, nowrap? }`.
  - `CountBadge { count, label?, max?=99 }`: red, numerals at 11px, with sr-only label text.
  - `UnreadDot { label? }`.
  - `StatusPill { status, kind?: 'login'|'company' }`. `components/management/PageHeader.tsx` re-exports it.
- `@/lib/ui/status`
  - `statusTone(kind: 'request'|'login'|'company'|'attendance', status) → Tone`.
  - `isKnownStatus`, `TONE_CLASSES`, `TONE_DOT`, and the type `Tone = neutral|info|success|warning|danger|brand|must`.
  - Attendance keys: ON*TIME/PRESENT/NORMAL, LATE/EARLY/EARLY_LEAVE, ABSENT/MISSED/MISSING, LEAVE,
    HOLIDAY/WEEKEND/DAY_OFF. Keys are normalised to upper case, with spaces and dashes turned into `*`.

**Form fields**

- `@/components/ui/form-field`
  - `FormField { label, children (one control), required?, help?, error?, id?, hideLabel?, className? }`. It
    clones the child with `id`, `aria-describedby`, `aria-invalid` and `aria-required`.
  - `Fieldset { legend, children, error? }`.
- `@/components/ui/input`: `Input`, `INPUT_CLASSES`.
- `@/components/ui/textarea`: `Textarea`.
- `@/components/ui/select`
  - The Radix parts are restyled.
  - New: `NativeSelect { …select attributes, wrapperClassName? }`.
- `@/components/ui/otp-input`
  - `OtpInput { value, onChange(code), onComplete?, length?=6, label?, hideLabel?, isInvalid?, errorMessage?,
description?, isDisabled?, autoFocus?, name? }`.
  - It is one NextUI Input with `one-time-code`.
- `@/components/ui/time-picker`
  - Default `TimePicker` keeps the same props.
  - New: `TimePickerTrigger { value?, open?, placeholder? }`, a button with `aria-haspopup` and
    `aria-expanded`.
  - The popup labels are translated. `time-picker-with-seconds` headers are translated too.

**Surfaces, tabs and overlays**

- `@/components/ui/card`
  - `Card { interactive?, tone?: 'default'|'soft'|'warning'|'danger' }`, plus `CardHeader` (a row; a single child
    fills it), `CardTitle`, `CardDescription`, `CardContent` and `CardFooter`.
  - `CARD_CLASSES`.
- `@/components/ui/tabs`
  - `TabsList { variant?: 'underline'|'segmented' }`. **The default is `segmented`, as before.**
  - `TabsTrigger { count?, countLabel?, countTone?: 'danger'|'neutral' }`.
- `@/components/ui/dialog`
  - `DialogContent { size?: 'sm'|'md'(default)|'lg'|'xl', closeClassName? }`. It is a bottom sheet below 640px and
    centred from `sm` up, with max height 85dvh (92dvh on phones).
  - New: `DialogBody` (the part that scrolls) and `CloseButton`. The close button is always shown: 40px, labelled
    with `common.close`.
- `@/components/ui/sheet`: the same close button. Side sheets are `w-full sm:max-w-md`. A bottom sheet has a
  rounded top and safe-area padding.
- `@/components/ui/alert-dialog`: Dialog `sm` look; a bottom sheet on phones.
- `@/components/ui/confirm`
  - `confirmAction()` keeps the same API.
  - It now renders Dialog `size="sm"` with the shared `Button`. The confirm button is `danger` or `primary`; no more
    `#596AF4`.
- `@/components/ui/toast`
  - `toast` (re-exported from react-hot-toast) and `AppToaster`: top-center below the top bar, token classes,
    success 3s, error 6s.
  - Importing `toast` from `react-hot-toast` still works.

**Page states and settings**

- `@/components/ui/empty-state`: `EmptyState { title, hint?, icon?, action?, compact?, className? }`.
- `@/components/ui/error-state`: `ErrorState { message, onRetry?, title?, compact?, className? }`, with
  `role="alert"` and a Retry button labelled `list.retry`.
- `@/components/ui/banner`: `Banner { tone?: 'info'|'warning'|'danger'|'success'|'must', icon?, title?, children?,
action? }`.
- `@/components/ui/settings-section`
  - `SettingsSection { title?, children }`.
  - `SettingsRow { label, icon?, value?, control?, description?, href? | onClick?, tone?: 'default'|'danger' }`.
- `@/components/ui/skeletons`: the existing exports, plus `Spinner { size?: 'sm'|'md'|'lg', label? }`
  (`role="status"`). `CARD` is now `CARD_CLASSES`.
- `@/components/ui/message-dialog`: `@deprecated`. Same props, now translated and tokenised. Use `toast`.
- `@/components/ui/tooltip`: gray-900 bubble at `z-popover`. Popover, dropdown-menu and Select content also sit at
  `z-popover`, so they open above a Dialog.

**Lists**

- `@/components/lists/ResponsiveList`
  - Default export and same props, plus optional `emptyHint`, `emptyIcon` and `emptyAction`.
  - The empty state uses `EmptyState`. `ListError` is now a wrapper around `ErrorState`.
  - Phone cards: actions are 40px; one or two actions fill the width.
- `@/components/lists/ListControls`
  - `PeriodStepper`: 40px buttons.
  - `FilterChips`: same props, now **`role="group"` + `aria-pressed`**; 40px on phones.
  - `RequestStatus`: renders `Badge` + `statusTone`.
- `@/components/lists/RequestFilters`
  - `SearchBox { value, onChange, placeholder, label?, className?, autoFocus? }`: `type="search"` with a clear
    `IconButton`.
  - `RequestTabs`: same props; underline tablist with arrow / Home / End keys.
  - `PeriodSelect` is now a NativeSelect.
  - `selectCls` is now the Input look.
- `@/components/pagination/Pagination`
  - `Pagination` keeps the same props; a default export was added.
  - `<nav aria-label=list.pagination>` with buttons and `aria-current`, a native rows-per-page select, and a
    "from–to of total" summary.
  - `tx()` is gone.

**Layout**

- `@/components/layout/PageShell`
  - Default export `PageShell` (also exported by name) and `PageShellContext`.
  - Props: `{ width?: 'full'|'wide'|'form'|'narrow', bottomBar?, className?, outerClassName?, as? }`.
- `@/components/management/PageHeader`
  - Default export with the same props. `icon` is now optional.
  - New optional props: `back?: { href, label }`, `meta?`, `breadcrumbs?: { title, link }[]`,
    `moreActions?: { label, onPress, danger?, disabled? }[]` and `className?`.
  - Inside a `PageShell` it drops its own bottom margin.
  - On phones, `back` becomes the top-bar back button (through `@/components/layout/pageBack` `usePageBack`).
- `@/components/breadcrumb`
  - Default export with the same props, plus `className?`.
  - It is a `<nav>` with an `<ol>`; the last item has `aria-current="page"`.
- Navigation:
  - `components/dashboard-nav.tsx` has the sections Workspace / Approve / **Team (attms, employees)** / Company /
    Platform. Labels and order only: which menus a user gets is unchanged.
  - Section labels are `text-xs text-muted-foreground`, uppercase only in English. Items are `min-h-10` with
    2-line clamping, active state `bg-primary-soft text-primary-text`, and `CountBadge` / `UnreadDot`.
  - `sidebar.tsx`: the collapse toggle is translated and its hit area is 40px.
  - `BottomNav.tsx`: `min-h-14`, 12px labels using `nav.short.*`, 24px icons, `CountBadge` with `ring-background`.
- `components/layout/header.tsx`:
  - The leave-tip trigger is a 40px `<button aria-label=leaveTip.title>` that opens on click; hover still works.
  - The profile / password / delete dialog is fully translated, uses tokens, has `placement="auto"`, a real
    password-eye button, and a label wired to the field.
  - The two Chakra `PinInput` dialogs moved to **`components/layout/account/AccountOtpDialog.tsx`**, which uses
    `OtpInput`. The verify logic is unchanged.
  - **Chakra is no longer imported in `components/`.**

### i18n keys added (EN + KM)

- `list.pagination`, `list.range`, `list.rowsPerPage`, `list.pageN`, `list.back5`, `list.forward5`.
- `nav.main`, `nav.expand`, `nav.collapse`, `nav.waiting` ("{n} waiting"), `nav.sec_team`, and
  `nav.short.{summary,attendance,myRequests,approvals,profile}`.
- `nav.sec_approvals` now reads "Approve" / "អនុម័ត".
- New namespace `ui`: `required`, `success`, `error`, `unread`, `clearSearch`, `breadcrumb`, `otpLabel`,
  `selectTime`, `hours`, `minutes`, `hour`, `minute`, `second`, and `ui.acct.*` (the account dialog and its toasts).

### Changed or deferred from the spec

- **Deferred: full header split (F12).** Only the two OTP dialogs were split out. The profile / password /
  delete-account modal is still inside `header.tsx`; it is now translated and tokenised. Splitting it means moving
  about 40 pieces of shared state, which is too risky without running the flows.
- **Changed: z-index.** Portalled popovers, menus, selects and tooltips use **`z-popover` (75)**, not 50. At 50 they
  would open behind a Dialog (70).
- **Changed: Tabs default variant.** It stays `segmented` so current callers keep their look. Pass
  `variant="underline"` for page and section tabs.
- **Changed: the Dialog parts carry the padding; `DialogContent` has none.** Old callers that pad `DialogContent`
  themselves (`board`, `BoardSettings`, `PostDialog`, `PostFormDialog`, `addLeave`, `addOverTime`) can show double
  padding with the new `DialogHeader` / `DialogFooter`. Each owning package should drop its own padding when it
  restyles.
- **Changed: Card now has a border and background.** Old callers that add `shadow-md` (`AttendanceCard`,
  `userManagementDetail`) show border + shadow until WP-B / WP-D restyle them.
- **Changed: Pagination's "…" forward jump is clamped to the last page.** Before, it could go past it.
- **Not built (not needed yet):** a mobile filter Sheet helper. Use `Sheet side="bottom"`.
- **Not touched:** `constants/data.ts` titles. `nav.attms` already says "Team attendance".

### NEEDS (for other owners)

- **WP-D:** make `features/org/components/common.tsx` `EmptyState` re-export `@/components/ui/empty-state`. The
  props are a superset.
- **WP-B and the coordinator:** `e2e/ui.spec.ts:212` looks for `getByRole('radiogroup', { name: 'Show' })`.
  `FilterChips` is now `role="group"` with `aria-pressed`, as §3.5 requires. Change the selector to
  `getByRole('group', { name: 'Show' })`.
- **WP-A:** `app/(auth)/signin/page.tsx` is the last Chakra `PinInput`. Replace it with `OtpInput`.
- **`ProtectedRoute` owner:** it still uses the deprecated `components/modal/ErrorModal` and `LoadingModal`.

## Signed-in pages — navigation and fixes (as built)

Written 2026-12-28 by the `ui-ux-designer` agent. Labels, order and fixes only; which menus a user gets
(role, company-role permissions, platform admin, phone/desktop rules) is unchanged.

### Sidebar (`components/dashboard-nav.tsx`, `NAV_SECTIONS`)

| Section (EN / KM)                      | Items (EN / KM)                                                                                                                                                                  |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform / វេទិកា                      | Companies / ក្រុមហ៊ុន                                                                                                                                                            |
| My workspace / ការងាររបស់ខ្ញុំ         | Summary / សង្ខេប · Calendar / ប្រតិទិន · Board / ក្ដារព័ត៌មាន · Attendance / វត្តមាន · Check in (phone only) / ចុះវត្តមាន · My requests / សំណើរបស់ខ្ញុំ · Organization / ស្ថាប័ន |
| Requests & review / សំណើ និងការពិនិត្យ | Approvals / ការអនុម័ត (one item for leave, overtime, profile changes and sign-ups) · Team attendance / វត្តមានក្រុម                                                              |
| People / បុគ្គលិក                      | Employee Management / គ្រប់គ្រងបុគ្គលិក                                                                                                                                          |
| Administration / ការគ្រប់គ្រងប្រព័ន្ធ  | Settings / ការកំណត់                                                                                                                                                              |

- Section keys: `nav.sec_platform`, `nav.sec_workspace`, `nav.sec_review`, `nav.sec_people`, `nav.sec_admin`
  (`sec_approvals`, `sec_team` and `sec_company` stay for old callers).
- A count is said once: the link's accessible name is `nav.itemWaiting` ("Approvals, 9 waiting"); the red
  number is `aria-hidden`. A dot-only item (Board) reads `nav.itemUnread`. The phone tab bar does the same.
- Phone tab bar labels: Summary · Attendance · Scan · Requests (`nav.short.myRequests`) · Approvals
  (`nav.short.approvals`, approvers) or My profile.

### Windows from two libraries (`lib/ui/overlay.ts`)

NextUI modals (react-aria) and Radix dialogs each trap focus. When both trap at once they loop until
"Maximum call stack size exceeded". Rules:

- Never open a Radix dialog while a NextUI modal is open or closing: `whenNoNextUiModal(() => setOpen(true))`
  (used by My requests → Send again; `NewFormRequest` has its own wait on the exit animation).
- A window on top of another uses the same library. `confirmAction()` renders a NextUI modal when a NextUI
  modal is open (`isNextUiModalOpen()`), else the Radix dialog. Same look either way.

### Other fixes

- Request Leave: the Morning / Afternoon choice is a two-option segmented radio group (arrow keys move);
  `components/ui/checkbox.tsx` now draws a real 20px box.
- Summary skeleton follows the real layout (today 2/3 + overtime, leave row, two panels) and, after 4s,
  shows "Still loading…" (`list.slow`, `SlowLoadingHint` in `components/ui/skeletons.tsx`).
- Calendar team-leave lines show the translated status ("Approved"), not "ACCEPTED".
- Team attendance: "1 issue" / "{n} issues" instead of "issue(s)". Check-in page title is "Check in".

## My requests and Approvals — redesign (as built)

Written 2026-12-29 by the `ui-ux-designer` agent. API calls and request logic are unchanged.

- **Filter hierarchy (both pages).** Status is the one strong control: `StatusTabs` (segmented; toggle
  buttons named "Open 3", "Approved 9", …, "All 16"; on phones the count sits above the word so five states
  fit 358px in Khmer too). Type (`KindSelect`: All types / Leave / Overtime / Forms, with open counts on
  Approvals), scope ("Waiting for me / Whole company"), department and period are quiet NativeSelects next to
  the search on computers and in the Filters sheet on phones. Approvals hides the period while "Open" is
  chosen (open requests ignore dates). Shared parts live in `features/requests/components/requestRows.tsx`.
- **Rows.** Who (avatar, name, department), what (form, length chip "2 days" / "2h 30m", paperclip when a
  file is attached, the reason on a second line), when (+ "Sent …"), status + `WaitingLine` ("Your turn ·
  Step 1 of 2", "Waiting for Dara Kim", "By Dara Kim"; My requests also shows `StepDots`). Phones get one
  card body (`Column.phoneOnly`).
- **Approver speed.** Reject… opens `RejectDialog` (optional reason, Ctrl+Enter sends) for one row or a
  selection; bulk reject sends the reason with `decideRequests`. A sticky selection bar sits above the table
  (desktop) or above the tab bar (phone). Desktop keyboard (`ResponsiveList onRowKey`): ↑/↓ or j/k move,
  Enter opens, A approves, R rejects, X selects; focus returns to the next row after a decision. The list
  reloads quietly (no skeleton flash). Empty queue: "Nothing is waiting for you" + "See the whole company".
- **Requester.** "New request" is in the header on computers and a floating button above the tab bar on
  phones. The detail window shows When / How long tiles, "Now waiting for … · Step N of M" above the
  approvers, and the history as an open timeline.
- **Badges.** Every decision calls `refreshApprovalCounts()` (`lib/deviceRefresh.ts`): a forced cache drop
  (`invalidateBadgeCounts(true)`), the event, and a second round 1.2s later. `useApprovalCounts` also listens
  to `cohr:hr-badges`, so the Profile changes tab count refreshes too.
- **Leave dialog.** Balance as "16 days left" + "2 used this year", a warning when the duration is more than
  what is left, date problems in warning colour, a reason counter, a full-width attachment button on phones.

## Attendance and Team attendance — redesign (as built)

Written 2026-12-29 by the `ui-ux-designer` agent. API calls and their data are unchanged; Team attendance's
one-day view also reads each person's `team/attendance/daily` for that day (an existing endpoint, six at a time).

- **Shared parts.** `features/attendance/dayStatus.ts`: one word per day (`dayKind`: on time, working, late,
  left early, no check-in, no check-out, absent, on leave, excused, holiday, weekend, not checked in), its tone
  (`statusTone`), hours worked, `canCorrect` (≤ 60 days back) and `appNow()` (the company's clock, UTC+7).
  `features/attendance/components/dayParts.tsx`: `DayBadge` / `DayTagList` (icon + word, never colour alone),
  `PunchTime` ("08:17" + "Late 2 min"), `TotalsGrid`. `StatusTabs` (requestRows) gained an optional `icon`.
- **My attendance (`/summary/attendance`, phone first).** `TodayHero`: today's state in words (Not checked in /
  Working since 08:02 / Done), a big line (clock, time worked so far, or 08:02 – 17:15), one hint (not in yet
  after the start, checked in N min late, leaving before the end counts as early) and on phones the big
  `HoldToPunch` button (press and hold; keyboard: hold Space/Enter; same `usePunch().punch()` as the Scan button).
  The month: stepper, "N days at work · Nh worked", the status tabs (All / Late / Left early / Missed / Absent /
  Leave), a red "N days have a missing check-in or check-out — Show them" line, then a `MonthCalendar` (icon per
  day + legend in words; each day button says "Tue 8 Dec: Late 14 min") or the list (Calendar | List toggle on
  phones; computers show the calendar beside the list). A day opens `DayDetail` (NextUI, bottom sheet on phones);
  on a problem day its main action is **Ask for a correction**, also a row action in the list. It opens the
  company's `ATTENDANCE_CORRECTION` form (`NewFormRequest formId`, prefilled date / times) after the day window
  has closed (`whenNoNextUiModal`).
- **Check in (`/checkin`).** The hold button sits under the clock; the live clock uses the company's time.
- **Team attendance (`/admin/attms`, desktop first).** Today by default. A heading "Today · 29 Dec 2026" with
  "Updated 13:45" and Refresh; the status tabs are the summary strip and the filter: Everyone / In / Late /
  Absent / On leave / Not checked in. Table: employee (avatar, unit · ID), check-in (+ late minutes), check-out
  (+ early minutes or "No check-out"), hours, status; problems first. Other periods (Yesterday, This week, This
  month, Last month, This year, Choose dates) show the per-person totals (Late / Left early / No check-in /
  No check-out) with Everyone / Late / Left early / Missed punch / No issues. Search, unit (the org tree, indented;
  a manager sees only units with their people) and period are quiet selects (a Filters sheet on phones). Empty
  filters say the good news ("No one is late today."). Export follows the view (one day: times and status).
- **One person (`/admin/attms/{loginId}`).** Same look: totals, status tabs, period + lateness selects, the day
  list with `DayTagList`; HR admins get "Update attendance" per row. A single day from Team attendance opens
  that day's month; the back link returns to the same dates.
- **Fixes.** Dates and clocks in the company's zone (`appNow`), not the device's; `/admin/attms/[id]` read
  `?from` as UTC (`new Date('YYYY-MM-DD')`); the old detail page and the Exceptions table used `toISOString()` for
  "today" (the day before until 07:00 in Cambodia).
- **Demo data.** Today a few people are late, absent or on leave (`lib/mock/attendance-data.ts` `TODAY_PLAN`).
- **Test.** `e2e/ui.spec.ts` "Team attendance: summary columns" now picks "This month" before checking the
  total columns (Today shows check-in / check-out / hours / status).

## Employee Management — redesign (as built)

Written 2026-12-29 by the `ui-ux-designer` agent. API calls and their logic are unchanged; the list also
reads `GET admin/user_management/users` once (everyone's approvers) and the add / edit window reads
`admin/user_management/get/all/user/role/MANAGER_ADMIN` and `admin/manage-user/{loginId}/managers`
(existing endpoints). Shared parts: `features/employees/components/employeeParts.tsx`.

- **The roll-out job first.** Above the list a card says "14 of 20 can sign in" with a progress bar and
  "6 people have no login yet. Add their email, then create a login…" + **Show who needs a login**. The
  company code / invite link sits beside it as a quiet dashed card (code, one-line hint, two ghost buttons).
- **Status is the one strong control.** `StatusTabs`: All / Can sign in / No login yet / Pending sign-up /
  Inactive, with counts that follow the search and the other filters. Unit (the org tree, indented; a
  center includes its teams), role and position are quiet NativeSelects next to the search ("Clear filters"
  when any is set); phones get a Filters sheet. `signInOf()` gives one word per person: Can sign in,
  Password sent (MUST_CHANGE_PASSWORD), Locked, No email, No login yet (NO_LOGIN / NO_PASSWORD with an
  email), Waiting approval, Inactive (badge with icon, never colour alone; next step under it).
- **Rows.** Employee (avatar, name, "No. EMP-1001"), Unit ("Web Team" over "Engineering"), Position (role
  folded under it below 1400px), Role (≥1400px), Sign-in, Approvers ("1st Dara Kim / 2nd Narith Phan").
  The row's one button is its next step: **Create login** (solid; confirm, then POST …/login, which emails a
  temporary password), **Add email** (outline; opens Add email) or Edit; ⋯ holds Details, Edit, Transfer /
  promote / history, Send new password, Reactivate, Deactivate. "No login yet" lists the people with an
  email first (one click each). A row opens the person's details; desktop rows are keyboard-focusable
  (↑/↓, Enter, E edits). Phone cards: name + position, sign-in badge, unit, approvers, and only the next
  step as a button (the rest is in the details).
- **Pending sign-up.** The sign-up requests (shared `badge:users` request) as rows with **Review**, which
  opens the Accounts tab; the tab label carries the red waiting count.
- **Details** (`EmployeeDetail`, NextUI, bottom sheet on phones): name, position · unit, role and number
  badges, "Full profile" link (`/admin/ums/{id}`); a sign-in box with the state, one sentence and the main
  action (Add email / Create login / Send new password); Work (unit · center, position, role, login ID,
  hired), Approvers (1st / 2nd, from the person's leave-balance reply), Contact, leave left this year
  (annual / sick / special). Footer: Deactivate (or Reactivate), Transfer / promote / history, Edit.
  Windows that replace it open after it has closed (`whenNoNextUiModal`).
- **Add / edit** (`EmployeeFormDialog`): sections Person, Work (unit = org tree, position with suggestions,
  role), Approvers (1st, 2nd: managers only, "Choose two different approvers"), Sign-in (email + **Create a
  login now**, disabled until there is a valid email). Without it the person is added with
  `createLogin:false` ("Add without login"); with it: "Add and email password". Editing a person without a
  login offers the same box (save, then create the login). Approvers are saved only when changed
  (`assignManagers` for a new person, `updateAssignManagers` on edit).
- **Add email** (`AddEmailDialog`): the quick step for the roll-out: email + "Create a login and send a
  temporary password" (ticked) → saves the email, then creates the login.
- **Departments tab.** The org tree (indented, └), type badge, part of, code, people; "View people" filters
  the Employees list by that unit; Edit / Delete under ⋯; a note links to Organization.
- **Accounts & sign-up requests.** The same status control (Sign-up requests / Accounts / Locked, with
  counts), a warning line "3 sign-up requests are waiting for your approval" + Review while another list is
  shown, and quiet native selects for department / role / position.
- **Fix.** Editing a person without an email always failed: the form sent `email: ""` and required an email,
  and the server rejects a blank email whenever the key is sent ("Email is required…"). The form now leaves
  the email out while it is empty and only requires it when creating a login (or when the person already had
  one).
- **Demo data.** Web Team and Payroll Team (TEAM units with parents), six people without a login (four
  without an email, one with a long name and a Khmer name, "Chheang Ratha"), level-2 approvers, and the
  mock server honours `createLogin:false` and a blank email like the real one.
