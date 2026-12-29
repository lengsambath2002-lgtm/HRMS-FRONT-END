# Porting guide: Spring controller → Next.js route handler

Read `docs/BACKEND_MIGRATION.md` first (decisions, foundation files). This file is the rulebook for every
person or agent porting a module.

**Exception: requests.** Leave, overtime and HR-form requests/approvals are NOT ported endpoint by endpoint. They are
rebuilt as one Request/Approve system: read `docs/REQUESTS_DESIGN.md`. Anything that needs leave or overtime data reads
it from `form_request` (kind LEAVE / OVERTIME), never from the old `leave` / `overtime` tables.

- Java source: `C:\Users\ksg-usr\Desktop\HRMS\HRMS-BACK-END\src\main\java\com\lsb\hrms\` (read-only)
- Schema: `supabase/migrations/*.sql` (already applied to Supabase project `abuyjvzfyyviliosvrpa`)
- Frontend callers (to see what the UI really sends and reads): `features/*/api/*.ts`, `lib/api/*.ts`, `lib/mock/handlers/*.ts`

## Layout

- Route: Spring `/api` + `@RequestMapping` + method mapping → `app/api/<same path>/route.ts`.
  `{id}` → `[id]`. Example: `@RequestMapping("/v1/leave")` + `@GetMapping("/{id}")` → `app/api/v1/leave/[id]/route.ts`.
  Next.js refuses two different dynamic names in one folder: if `[id]` already exists there, use `[id]`.
  Path variables come in `ctx.params` as strings: parse numbers yourself and answer 400 "The <name> is not valid." when not a number.
- Services: `lib/server/<module>/<name>.ts` (one TS file per Java service, same function names in camelCase).
  Route files stay thin: parse input, call the service, return `ok(...)`.
- Shared core (users, roles, company, approvers, notifications, email, files): `lib/server/core/*`. Import it, don't re-implement it.
  If core lacks something you need, add it in your own module and say so in your report.

## Handlers

```ts
import { route } from '@/lib/server/route';
import { ok, badRequest, readJson } from '@/lib/server/http';

export const GET = route(async (req, { user, params }) => {
  const page = Number(req.nextUrl.searchParams.get('page') ?? 0);
  return ok(await listLeaves(user, page));
});
export const POST = route.public(async (req) => { ... });   // only for paths permitAll in SecurityConfiguration
```

- `user` (`Principal` from `lib/server/auth.ts`): loginId, orgId, userId, roles, companyRoleId, fullName, email, platformAdmin.
- Admin/team paths are already checked by `AdminAccessPolicy` in `route()`. Method-level checks
  (`roleService.requirePermission(...)`, `@PreAuthorize`, `isHrAdmin`) must be ported inside the service.
- Errors: `throw badRequest/notFound/forbidden/conflict(msg)` or `new ApiError(status, msg)`, with the **same message text**
  as the Java exception. Never return Java's raw RuntimeException text for unexpected failures.
- Multipart uploads: `await req.formData()`; downloads: `new Response(blob, { headers: {'Content-Type', 'Content-Disposition'} })`.

## Responses must be byte-for-byte compatible in shape

- Same envelope the controller used: `ok(payload, message, statusCode)` = ApiResponse, `okPaged(...)` = ApiResponseV2.
  If a controller returns a raw object/list/`ResponseEntity.ok(x)` without an envelope, return `NextResponse.json(x)`.
  Copy the `message` strings exactly.
- JSON field names follow Jackson on the DTO/entity, NOT the column names:
  - Lombok `boolean isActive` field → getter `isActive()` → JSON `"active"`. `Boolean isActive` (boxed) → `"isActive"`. Check each boolean.
  - `@JsonProperty`, `@JsonIgnore`, `@JsonInclude(NON_NULL)` (omit nulls) apply.
  - Entities returned directly serialize nested relations (watch `@JsonIgnore`, `@JsonBackReference`, lazy collections).
  - Enums serialize as their name (`"PENDING"`), unless `@JsonValue`.
- Types (db.ts already does most): bigint → number, `timestamp` → `"2026-12-28T09:30:00"` (Jackson LocalDateTime; note
  Jackson drops trailing zero fractions, db returns what Postgres stores, fine), `date` → `"2026-12-28"`, `time` → `"09:30:00"`.
- Query results come back camelCase (`postgres.camel`). Map them into the DTO shape explicitly; don't leak extra columns
  (password_hash, totp_secret, qr_secret, key_hash, ...).

## Data rules

1. Company isolation: every query filters by `user.orgId` (directly or through a join to users.organization_id / org_id).
   An id from the URL/body that belongs to another company → 404 with the Java message. Never trust an org id from input.
2. `@Transactional` writes → `sql.begin(async (tx) => { ... })`, use `tx` inside.
3. Now/today only via `nowLocal()` / `todayLocal()` from `lib/server/time.ts` (Vercel runs in UTC).
4. Use parameterized `sql\`\``templates only. Dynamic identifiers/order-by: whitelist, then`sql(name)`.
Inserts: `sql\`insert into t ${sql(row, 'col_a', 'col_b')} returning \*\`` (keys in camelCase are converted to snake_case by the transform).
5. Spring Data derived queries (`findByXAndY`) → write the SQL. JPQL `@Query` → translate to SQL. Keep the same ordering and paging
   (Spring `page` is 0-based; `Pageable` defaults: page 0, size 20 unless the controller says otherwise).
6. Never log passwords, OTPs, temporary passwords, tokens, JWTs or TOTP secrets.
7. Scheduled `@Scheduled` jobs → `app/api/cron/<name>/route.ts`, `GET`, check `Authorization: Bearer ${process.env.CRON_SECRET}`
   (401 otherwise), work per company (never as a signed-in user). Report the schedule so it can go in `vercel.json`.

## Supabase

- Do NOT write to the Supabase database (no INSERT/UPDATE/DELETE/DDL, no apply_migration). It will receive the real data at cutover.
- You MAY run read-only `SELECT`/`EXPLAIN` through the Supabase MCP `execute_sql` (project `abuyjvzfyyviliosvrpa`) to check that
  your SQL parses and the columns exist. Tables are empty.
- If the port needs a schema change, write it as a new file in `supabase/migrations/` (`20260102<NNNNNN>_<name>.sql`, RLS enabled,
  no anon/authenticated grants) and report it; don't apply it.

## Libraries available (already installed; don't run npm install)

postgres, jose, bcryptjs, @supabase/supabase-js (Storage), nodemailer, web-push, firebase-admin, sanitize-html, exceljs, xlsx, zod, date-fns, uuid.
Node `crypto` for SHA-256, HMAC, random codes, AES. If you truly need another package, stop and report instead of installing.

## Done means

- Every endpoint of your controllers exists with the same method, path, params, status codes, messages and JSON shape.
- `npx tsc --noEmit -p .` shows no errors in your files (filter the output to your paths; the rest of the repo has old errors).
- No edits outside the files and folders you own (shared docs are updated by the coordinator from your report).
- Report: endpoints ported (method + path), anything not ported and why, new migrations, cron schedules, env vars, and
  any behaviour you could not reproduce exactly.
