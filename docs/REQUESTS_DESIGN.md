# Requests & Approvals: one system for every document

Decided 2026-12-28: there is only **Request** (what I send) and **Approve** (what I decide). Every document is a
form HR builds in Settings, including **Leave** and **Overtime**. This replaces the separate leave, overtime and
form-request APIs of the Spring backend (they are not ported). Old leave/overtime rows are converted at cutover.

## Data (migration `20260102000001_unified_requests.sql`)

| Table                                               | Role                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `request_form`                                      | A form HR made. `kind`: LEAVE, OVERTIME, ATTENDANCE_CORRECTION (built-in, `is_system`, one per company), CUSTOM. `fields_json` = FormField[]. `workflow_type` picks the org approval workflow.                                                                                                                                     |
| `form_request`                                      | One submission. `values_json` keeps everything sent; typed columns (`leave_type_id, start_date, end_date, start_shift, end_shift, days, start_time, end_time, minutes, overtime_type, file`) are what balances, attendance, calendars and reports query. `cc_user_ids` = referrers. `legacy_source/legacy_id` = converted old row. |
| `form_request_step`                                 | Approvers in order (level 1 first). `decision` null until decided; `acted_by_id` when a delegate decided.                                                                                                                                                                                                                          |
| `form_request_event`                                | History: SUBMITTED, APPROVED, REJECTED, CANCELLED, EDITED, REOPENED (replaces leave_history/overtime_history).                                                                                                                                                                                                                     |
| `leave_type`, `company_leave_type`, `leave_balance` | unchanged: leave types and entitlements. Used days = approved LEAVE requests (`days`).                                                                                                                                                                                                                                             |
| `overtime_balance`, `company_job_type`              | unchanged: monthly limits. Used minutes = approved OVERTIME requests (`minutes`).                                                                                                                                                                                                                                                  |
| `legacy.leave`, `legacy.overtime`, …                | the 8 old leave/overtime tables, moved out of public; filled once at cutover, converted, then the schema is dropped. `company_policy` was dropped (feature removed).                                                                                                                                                               |

Status: `PENDING` (nobody decided) → `IN_APPROVAL` (some levels approved) → `APPROVED` | `REJECTED`; the sender can
`CANCELLED` before the final approval. Leave and overtime balance checks count PENDING + IN_APPROVAL + APPROVED,
like the Spring rules did (check `LeaveRules` / `OvertimeRules` for the exact set).

## Kinds (`lib/server/requests/kinds.ts`)

Each built-in kind implements `RequestKind`: its locked system fields (with company options, e.g. leave types),
`validate` (the Spring rules and messages: overlap, balance, shifts, weekend/holiday, monthly limits, …) returning the
typed columns, `onApproved`/`onWithdrawn` hooks run inside the engine's transaction, and `summary`.

| Kind                  | File                                                | Owner (port of)                                                                       |
| --------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| LEAVE                 | `lib/server/requests/kinds/leave.ts`                | leave agent (LeaveService, LeaveRules, LeaveBalanceCheck, LeaveApprovalService rules) |
| OVERTIME              | `lib/server/requests/kinds/overtime.ts`             | overtime agent (OverTimeRequestService, OvertimeRules, OvertimeApprovalService rules) |
| ATTENDANCE_CORRECTION | `lib/server/requests/kinds/attendanceCorrection.ts` | engine agent (FormRequestService's attendance correction)                             |
| CUSTOM                | `lib/server/requests/kinds/custom.ts`               | engine agent (FormRequestService field validation)                                    |

Registry: `lib/server/requests/registry.ts` (engine agent) maps kind → RequestKind.

System fields (keys are what the frontend sends in `values`):

- LEAVE: `leaveTypeId` (select of the company's enabled leave types), `startDate`, `endDate` (date), `startShift`,
  `endShift` (select MORNING/AFTERNOON = 0/1, as WorkShift), `reason` (textarea), `file` (file, optional).
- OVERTIME: `overtimeDate` (date), `startTime`, `endTime` (time "HH:mm"; also accept `{hour, minute}` objects),
  `overTimeType` (select WEEK_DAY/WEEKEND/HOLIDAY, optional: derived from the date when missing, as Spring did), `reason`.
- Both: optional `approverLoginId` (string[]) and `referrerLoginIds` (comma-separated) as the old bodies, used only
  where the Spring logic used them (company setting / no workflow). Normally approvers come from the org workflow.

## Approvers

`workflow_type` → core approver resolution (`lib/server/core`, port of FindLevelManager + ApprovalWorkflowService +
delegations). Steps are created at submit. A level decides → next level; last level approves → APPROVED (hooks run);
any REJECTED → REJECTED. HR admins may decide any request of their company. Delegates decide for their delegator.

## API (all under /api, JSON envelope `{status, statusCode, message, payload, date}`)

Forms (HR builds them; employees read the active ones):

- `GET /v1/request-forms` active forms (with system fields merged in, options filled) · `GET /v1/request-forms/all` (HR)
- `POST /v1/request-forms` · `PUT /v1/request-forms/{id}` · `DELETE /v1/request-forms/{id}` (not built-in ones) · `PUT /v1/request-forms/order`
  Built-in forms: HR may rename, recolor, reorder, turn off, relabel system fields and add extra fields; not delete them or remove/retype system fields.
  Built-in forms are created on first use per company (`ensureBuiltInForms`).

Request (what I send):

- `GET /v1/docs` → `[{docId: "form:<id>", formId, kind, name, form}]` (active forms I can send). `docId` aliases `leave`
  and `overtime` resolve to the company's LEAVE / OVERTIME form everywhere a docId is accepted.
- `POST /v1/requests` `{docId | formId, values}` → the created request
- `GET /v1/requests/mine` `?docId&status&startDate&endDate&page=0&size=20&sortDirection=DESC` → paged list + `counts` per status
- `GET /v1/requests/{id}` → detail with steps, events, form fields (sender, an approver, a cc, or HR)
- `POST /v1/requests/{id}/cancel`
- `GET /v1/requests/calendar` `?from&to&scope=team|company` → approved (and pending) LEAVE requests for calendars

Approve (what I decide):

- `GET /v1/approvals` `?docId&status=OPEN|DONE|APPROVED|REJECTED|CANCELLED|ALL&scope=mine|company&startDate&endDate&dvsn_CD&page&size`
  (scope=company: HR, or a role with leave.manage / overtime.manage / requests.manage for those kinds) → paged + counts
- `GET /v1/approvals/counts` → `{open, byKind: {LEAVE: n, ...}}` for badges
- `POST /v1/approvals/{id}/decide` `{decision: APPROVED|REJECTED, comment}`
- `POST /v1/approvals/decide` `{ids, decision, comment}` → `{ok: [ids], failed: [{id, message}]}`
- `PUT /v1/approvals/{id}` (HR) `{values, reason}` → edit a request (re-validated, EDITED event; approved → hooks re-run)
- `POST /v1/approvals/{id}/reopen` (HR) → back to PENDING with fresh steps (REOPENED event)

List item shape (mine and approvals): `{id, docId, formId, kind, formName, formColor, status, submittedAt, decidedAt,
employee: {id, loginId, fullName, position, department, profilePhoto}, summary, typed values…, currentLevel, steps:
[{level, approver:{id, fullName}, decision, comment, decidedAt}], myStep?: {level, canDecide}}`.

Removed (not ported): `/leave/**`, `/overtime/**`, `/admin/leave-requests/**`, `/team/leave-requests/**`,
`/admin/overtime-requests/**`, `/team/overtime-requests/**`, `/admin/overtime/{id}`, `/v1/form-requests/**`.
Kept as settings (not requests): leave types, leave balances/entitlements, overtime balances/limits, job types.

## Cutover conversion (`supabase/cutover/convert_leave_overtime.sql`, engine agent; run by a person after the data import)

- Per company: create the built-in forms (same fields as `ensureBuiltInForms`).
- `leave` → form_request (kind LEAVE, legacy_source LEAVE): status REQUEST→PENDING, PENDING→IN_APPROVAL, ACCEPTED→APPROVED,
  REJECTED, CANCELLED; typed columns from the row; values_json rebuilt from them; submitted_at = created_at or applied_date.
  leave_manager_approvals + leave_approvers → steps (status ordinal → decision); leave_history → events.
- `overtime` → form_request (kind OVERTIME): status ordinal 0 PENDING→IN_APPROVAL, 1 ACCEPTED→APPROVED, 2 REJECTED,
  3 REQUEST→PENDING, 4 CANCELLED; minutes from start/end time; overtime_manager_approvals + ot_approvers → steps;
  overtime_history → events.
- user_notification.request_id for leave/overtime notifications → the new form_request id (via legacy columns).
- Idempotent (skip rows already converted), one transaction, prints counts.
- The old tables live in the `legacy` schema (migration `20260102000002_remove_unused_tables.sql`): the data import
  loads the old leave/overtime rows into `legacy.*` (rename `public.` → `legacy.` for those 8 tables in the dump),
  the script reads `legacy.*`, and its last step is `DROP SCHEMA legacy CASCADE`.

## Everyone else

Attendance, calendar, summary/me, salary export, notifications and reports read leave and overtime **only** from
`form_request` (kind LEAVE/OVERTIME, typed columns, status APPROVED unless the Spring logic also counted pending).
Never from the old `leave` / `overtime` tables.

## Engine response shapes

Written by the engine (lib/server/requests/{engine,queries,forms}.ts). Every response uses the envelope
`{status, statusCode, message: "OK", payload, date}`; the two paged lists use `{status, message, payload, pagination:
{page, size, totalElements, totalPages}, date}`. Errors: `{status: false, statusCode, message, date}` with the Java texts.
Dates are `"yyyy-MM-dd"`, timestamps `"yyyy-MM-ddTHH:mm:ss[.ffffff]"`, times `"HH:mm:ss"`.

### Form (`GET /v1/request-forms`, `/all`, `POST`, `PUT /{id}`, `PUT /order`, and `form` in `/v1/docs`)

```jsonc
{
  "id": 12,
  "docId": "form:12",
  "name": "Leave",
  "description": null,
  "icon": "calendar",
  "color": "#2563EB",
  "kind": "LEAVE", // LEAVE | OVERTIME | ATTENDANCE_CORRECTION | CUSTOM
  "isSystem": true, // built-in: cannot be deleted, system fields cannot be removed/retyped
  "workflowType": "LEAVE", // LEAVE | OVERTIME | ATTENDANCE | HR_REQUEST (HR may change it in PUT)
  "active": true,
  "sortOrder": 0,
  "updatedAt": "2026-12-28T09:30:00",
  "fields": [
    // system field of a built-in kind: type/required/options come from the kind; HR may change label/help/order
    {
      "key": "leaveTypeId",
      "label": "Leave type",
      "type": "SELECT",
      "required": true,
      "system": true,
      "fixed": true,
      "options": [{ "value": "ANNUAL_LEAVE", "label": "Annual leave" }]
    },
    // HR's own field (CUSTOM forms: all fields are like this)
    {
      "key": "f1",
      "label": "Amount",
      "type": "AMOUNT",
      "required": false,
      "currency": "USD",
      "help": "…"
    },
    {
      "key": "f2",
      "label": "Place",
      "type": "SELECT",
      "required": true,
      "options": ["Office", "Site"]
    }
  ]
}
```

- Field `type` is always Java's upper-case name: TEXT, TEXTAREA, NUMBER, AMOUNT, DATE, DATE_RANGE, TIME, SELECT,
  YES_NO, FILE (inputs may also use the lower-case names of kinds.ts). **SELECT options:** HR fields have plain strings;
  system fields have `{value, label}` objects (send `value`).
- `POST`/`PUT` body: `{name, description, icon, color, active, workflowType, fields}`; only the keys sent change. For a
  built-in form, `fields` may list the system fields (`{key, label, help}`; other keys ignored) in any order plus extra
  fields; system fields left out come back first. `POST` always creates a CUSTOM form (a built-in kind → 409).
- `DELETE /{id}` of a built-in form → 400 "A built-in form cannot be deleted. Turn it off instead."
- `GET /v1/docs` → `[{docId: "form:12", formId: 12, kind, name, alias: "leave" | "overtime" | null, form}]`.

### Values sent (`POST /v1/requests {docId | formId, values}`)

`docId`: `form:<id>`, or the aliases `leave` / `overtime` (the company's built-in form); or `formId`. `values` is
`{fieldKey: value}`: system fields as the kind documents (LEAVE: leaveTypeId, startDate, endDate, startShift, endShift
(0/1), reason, file; OVERTIME: overtimeDate, startTime, endTime ("HH:mm" or {hour, minute}), overTimeType?, reason;
ATTENDANCE_CORRECTION: date, checkIn?, checkOut? ("HH:mm")), extra fields by type (DATE_RANGE `{from, to}`, YES_NO
boolean, FILE = the uploaded file's URL/path, AMOUNT/NUMBER number or string). Also:

- `referrerLoginIds` (comma-separated or list): people in copy. **Required for LEAVE** (400 "Referrer can not be null
  or blank"); OVERTIME without it copies the company's HR admin.
- `approverLoginId` (list, LEAVE/OVERTIME only): pick some of the resolved approvers (else all of them).
  Answer: the created request in the **detail** shape.

### List item (`GET /v1/requests/mine`, `GET /v1/approvals` → `payload.items[]`)

```jsonc
{
  "id": 501,
  "docId": "form:12",
  "formId": 12,
  "kind": "LEAVE",
  "formKind": "LEAVE", // same value (formKind = old FormRequest key)
  "formName": "Leave",
  "formColor": "#2563EB",
  "workflowType": "LEAVE",
  "status": "IN_APPROVAL", // PENDING | IN_APPROVAL | APPROVED | REJECTED | CANCELLED
  "submittedAt": "2026-12-28T09:30:00",
  "decidedAt": null,
  "decidedBy": null,
  "decisionNote": null, // name of who made the final decision, its comment
  "appliedNote": null, // attendance correction: what approving changed
  "employee": {
    "id": 7,
    "loginId": "dara",
    "fullName": "Dara Sok",
    "position": "Dev",
    "department": "IT",
    "profilePhoto": "…"
  },
  "user": {
    "id": 7,
    "fullName": "Dara Sok",
    "loginId": "dara",
    "department": "IT",
    "position": "Dev"
  }, // old key
  "summary": "Annual leave · 2026-12-28 – 2026-12-29 (2 days)",
  // typed values (null when the kind has none)
  "leaveTypeId": "ANNUAL_LEAVE",
  "leaveTypeName": "Annual leave",
  "startDate": "2026-12-28",
  "endDate": "2026-12-29",
  "startShift": 0,
  "endShift": 1,
  "days": 2,
  "startTime": null,
  "endTime": null,
  "minutes": null,
  "overtimeType": null,
  "file": null,
  "values": { "leaveTypeId": "ANNUAL_LEAVE", "reason": "…" }, // everything stored for the request
  "fields": [
    /* the form's fields as they were when it was sent */
  ],
  "currentLevel": 2, // level whose turn it is (null when not open / waiting for HR)
  "waitingForHr": false, // open, and only an HR admin can move it (no approvers, or
  // sick/special/maternity leave after the last manager)
  "steps": [
    {
      "level": 1,
      "approver": {
        "id": 3,
        "fullName": "Manager A",
        "loginId": "ma",
        "profilePhoto": null
      },
      "name": "Manager A",
      "loginId": "ma", // old keys
      "decision": "APPROVED",
      "comment": "ok",
      "decidedAt": "2026-12-28T10:00:00",
      "actedBy": null
    }, // {id, fullName} when a delegate decided
    {
      "level": 2,
      "approver": {
        "id": 4,
        "fullName": "Manager B",
        "loginId": "mb",
        "profilePhoto": null
      },
      "name": "Manager B",
      "loginId": "mb",
      "decision": null,
      "comment": null,
      "decidedAt": null,
      "actedBy": null
    }
  ],
  "myStep": { "level": 2, "canDecide": true }, // my (or my delegator's) step, null if none
  "mine": false, // I sent it
  "canDecide": true, // I may approve/reject now (my turn, or HR admin)
  "canCancel": false // I sent it and it is still open
}
```

`payload` of both lists: `{items, counts}` with `counts = {PENDING, IN_APPROVAL, APPROVED, REJECTED, CANCELLED, OPEN,
DONE, ALL}` over the same filters (any status). Query: `docId` (leave | overtime | forms = every non-leave/overtime
form | form:<id>; or `formId`), `status` (OPEN | DONE | ALL | one status; default ALL for mine, OPEN for approvals),
`startDate`/`endDate` (overlap with the request's days; requests without dates use the day sent), `page` (0-based),
`size` (default 20, max 500), `sortDirection` (DESC), approvals only: `scope` (mine | company), `dvsn_CD` (department
code contains). Approvals are ordered open first (PENDING, IN_APPROVAL, REJECTED, APPROVED, CANCELLED), then by date.

### Detail (`GET /v1/requests/{id}`, `GET /v1/approvals/{id}`, and the answer of submit, cancel, decide, edit, reopen)

The list item plus:

```jsonc
{
  "cc": [
    {
      "id": 9,
      "loginId": "hr",
      "fullName": "HR Admin",
      "position": null,
      "profilePhoto": null
    }
  ],
  "events": [
    {
      "id": 1,
      "at": "2026-12-28T09:30:00",
      "action": "SUBMITTED", // SUBMITTED | APPROVED | REJECTED | CANCELLED | EDITED | REOPENED
      "actor": { "id": 7, "fullName": "Dara Sok" },
      "previousStatus": null,
      "currentStatus": "PENDING",
      "previousValues": null,
      "currentValues": { "startDate": "2026-12-28", "…": "…" }, // typed values (EDITED/REOPENED: before/after)
      "reason": null
    }
  ],
  "canEdit": false, // HR admin and not cancelled → PUT /v1/approvals/{id}
  "canReopen": false, // HR admin and APPROVED/REJECTED → POST /v1/approvals/{id}/reopen
  "legacySource": null,
  "legacyId": null // LEAVE / OVERTIME + old id for converted rows
}
```

### Other answers

- `GET /v1/approvals/counts` → `{open: 3, byKind: {LEAVE: 1, OVERTIME: 0, ATTENDANCE_CORRECTION: 1, CUSTOM: 1}}`
  (open requests whose current step is mine or my delegator's; HR admins also those waiting for HR).
- `POST /v1/approvals/decide {ids, decision, comment}` → `{ok: [501, 502], okCount: 2, failed: [{id: 503, message, error}]}`
  (each request in its own transaction; `error` = `message`, the old key). `decision` APPROVED | REJECTED (ACCEPTED accepted).
- `PUT /v1/approvals/{id} {values, reason}` (HR): `values` are merged over the stored ones and re-validated.
- `POST /v1/approvals/{id}/reopen {reason?}` (HR): APPROVED/REJECTED → PENDING with fresh steps.
- `DELETE /v1/approvals/{id}` (HR): deletes the request with its steps and events; message "Leave request deleted." /
  "Overtime request deleted." / "Request deleted.".
- `GET /v1/requests/calendar ?from&to&scope=team|company&includePending=true` → `[{id, status, employee, leaveTypeId,
leaveTypeName, startDate, endDate, startShift, endShift, days, formColor, summary}]` (LEAVE, APPROVED + open unless
  includePending=false; default period: this month; team = my department + my part of the org; company = HR or leave.manage).
