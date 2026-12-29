import 'server-only';
import { randomInt } from 'crypto';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized
} from '../http';
import { nowLocal } from '../time';
import { hrOrgId, isHrAdmin, requireHrAdmin } from '../core/auth-current-user';
import { sendEmailAfterCommit } from '../core/email-service';
import * as activity from '../platform/platform-activity-service';
import { SPECIALS, isBlank, maskEmail, nvl, org, trim } from './auth-text';
import { encode } from './passwords';
import {
  assertApprovedAndEnabled,
  confirmOtp,
  resolve
} from './local-auth-service';
import {
  type AuthAccountRow,
  STATUS_APPROVED,
  STATUS_PENDING,
  STATUS_REMOVED,
  companyNames,
  deleteAccount,
  findByOrgId,
  findByUserIdAndOrgId,
  findByUserIdIgnoreCase,
  insertAccount,
  invalidateAllOtps,
  updateAccount
} from './auth-account-repo';

/**
 * Port of auth/service/AccountAdminService: HR and platform admins managing sign-in accounts — approve,
 * reset, unlock, remove and create logins. Every method takes the signed-in Principal `p` first where Java
 * read the security context. See README.md in this folder for the list.
 */

type View = Record<string, unknown>;

/** The employee fields copied onto the login account (works with core's UserRow). */
export interface EmployeeProfile {
  loginId: string;
  organizationId: string | null;
  fullName: string | null;
  name?: string | null;
  email: string | null;
  phone: string | null;
  position: string | null;
  internalId: string | null;
  activeStatus: string | null;
  department?: { departmentCode: string | null; name: string | null } | null;
}

function toAccountView(a: AuthAccountRow, companyName: string | null): View {
  return {
    id: a.userId,
    userId: a.userId,
    use_INTT_ID: a.orgId,
    companyName,
    flnm: a.fullName,
    eml: a.email,
    clph_NO: a.phone,
    clph_NTNL_CD: a.phoneCountryCode,
    dvsn_CD: a.deptCode,
    dvsn_NM: a.deptName,
    jbcl_NM: a.position,
    emp_NO: a.empNo,
    prfl_PHTG: a.profilePhoto,
    isUsed: a.requestStatus,
    enabled: a.enabled,
    locked: a.locked,
    hasPassword: a.passwordHash != null,
    mustChangePassword: a.mustChangePassword,
    createdAt: a.createdAt,
    lastLoginAt: a.lastLoginAt
  };
}

async function viewOf(a: AuthAccountRow): Promise<View> {
  return toAccountView(a, (await companyNames([a.orgId])).get(a.orgId) ?? null);
}

/** Account with this login ID in the signed-in HR admin's company. */
async function accountInHrCompany(
  p: Principal,
  userId: string | null
): Promise<AuthAccountRow | null> {
  const hrOrg = hrOrgId(p);
  const direct = (
    await findByUserIdIgnoreCase(trim(nvl(userId, '')) ?? '')
  ).find((a) => a.orgId === hrOrg);
  if (direct) return direct;
  const r = await resolve(userId, hrOrg);
  return r && r.orgId === hrOrg ? r : null;
}

// ------------------------------------------------------------------ HR

/** Accounts of the company: UMS shows the ones with isUsed = N as sign-up requests. */
export async function listAccounts(p: Principal): Promise<View[]> {
  await requireHrAdmin(p);
  const orgId = hrOrgId(p);
  const rows = await sql<
    AuthAccountRow[]
  >`select * from auth_account where org_id = ${orgId} order by created_at desc`;
  const name = (await companyNames([orgId])).get(orgId) ?? null;
  return rows.map((a) => toAccountView(a, name));
}

/** Fails (401/403) unless the signed-in user is an HR admin; batch endpoints check this once up front. */
export async function assertHrAdmin(p: Principal | null): Promise<void> {
  await requireHrAdmin(p);
}

/** Sidebar badge numbers for HR: sign-up requests waiting and locked accounts. */
export async function accountCounts(
  p: Principal
): Promise<{ pendingSignups: number; lockedAccounts: number }> {
  await requireHrAdmin(p);
  const orgId = hrOrgId(p);
  const [r] = await sql`
    select count(*) filter (where request_status = ${STATUS_PENDING})::int as pending,
           count(*) filter (where locked)::int as locked
    from auth_account where org_id = ${orgId}`;
  return { pendingSignups: r.pending, lockedAccounts: r.locked };
}

export async function lockedAccounts(p: Principal): Promise<View[]> {
  await requireHrAdmin(p);
  const rows =
    await sql`select user_id, failed_count from auth_account where org_id = ${hrOrgId(
      p
    )} and locked = true order by id`;
  return rows.map((a) => ({
    userId: a.userId,
    count: Math.max(a.failedCount, 1),
    locked: true
  }));
}

/** Masked view for anyone signed in; the full view for HR of the account's company. */
export async function accountDetail(
  p: Principal,
  loginId: string,
  orgId: string | null
): Promise<View> {
  const account = await resolve(loginId, orgId);
  if (!account) throw notFound('User is not found.');
  if ((await isHrAdmin(p)) && account.orgId === hrOrgId(p))
    return viewOf(account);
  return { userId: account.userId, eml: maskEmail(account.email) };
}

/**
 * Whether an ID can sign in. Answers for your own account, or for HR about their own company; anything else
 * is false, so the endpoint cannot be used to find out which IDs exist.
 */
export async function isActiveAccount(
  p: Principal | null,
  loginId: string,
  _orgId: string | null
): Promise<boolean> {
  if (!p) throw unauthorized('Sign in first.');
  const myOrg = org(p.orgId);
  const a = await resolve(loginId, myOrg);
  if (!a || a.orgId !== myOrg) return false;
  if (
    a.userId.toLowerCase() !== p.loginId.toLowerCase() &&
    !(await isHrAdmin(p))
  )
    return false;
  return a.requestStatus === STATUS_APPROVED && a.enabled;
}

interface TempPassword {
  result: { userId: string; emailSent: boolean; temporaryPassword?: string };
  /** sends the email; call after the transaction commits */
  mail: () => Promise<void>;
}

async function issueTemporaryPassword(
  account: AuthAccountRow,
  subject: string,
  db: Db
): Promise<TempPassword> {
  const temp = generateTemporaryPassword();
  await updateAccount(
    account.id,
    {
      passwordHash: await encode(temp),
      mustChangePassword: true,
      failedCount: 0,
      locked: false,
      passwordChangeAllowedUntil: null
    },
    db
  );
  await invalidateAllOtps(account.userId, account.orgId, db);
  // Sent after the change commits; emailSent means the email was queued (failures are logged).
  const emailSent = !isBlank(account.email);
  const text =
    'Hello ' +
    nvl(account.fullName, account.userId) +
    ',\n\n' +
    'ID: ' +
    account.userId +
    '\n' +
    'Temporary password: ' +
    temp +
    '\n\n' +
    'You will be asked to choose a new password when you sign in.\n';
  return {
    result: { userId: account.userId, emailSent, temporaryPassword: temp },
    mail: async () => {
      if (emailSent) await sendEmailAfterCommit(account.email, subject, text);
    }
  };
}

/** HR approves a sign-up request (after the employee record is created). Issues a temporary password. */
export async function approve(
  p: Principal,
  userId: string
): Promise<Record<string, unknown>> {
  await requireHrAdmin(p);
  const account = await accountInHrCompany(p, userId);
  if (!account) throw notFound('Sign-up request not found.');
  if (account.passwordHash != null && !account.mustChangePassword) {
    await updateAccount(account.id, {
      requestStatus: STATUS_APPROVED,
      enabled: true
    });
    return { userId: account.userId, emailSent: false };
  }
  const t = await sql.begin(async (tx) => {
    await updateAccount(
      account.id,
      { requestStatus: STATUS_APPROVED, enabled: true },
      tx
    );
    return issueTemporaryPassword(
      account,
      'Your E-HRMS account has been approved',
      tx
    );
  });
  await t.mail();
  return t.result;
}

/**
 * 404 when the HR admin's company has no sign-up request with this ID, 409 when it is no longer pending (so
 * approving twice creates no employee record).
 */
export async function requirePendingRequest(
  p: Principal,
  userId: string
): Promise<void> {
  await requireHrAdmin(p);
  const account = await accountInHrCompany(p, userId);
  if (!account) throw notFound('Sign-up request not found.');
  if (account.requestStatus !== STATUS_PENDING)
    throw conflict('This sign-up request is no longer pending.');
}

/** HR sets a new temporary password (also unlocks the account). */
export async function adminResetPassword(
  p: Principal,
  userId: string
): Promise<Record<string, unknown>> {
  await requireHrAdmin(p);
  const account = await accountInHrCompany(p, userId);
  if (!account) throw notFound('Account not found.');
  await assertApprovedAndEnabled(account);
  const t = await sql.begin((tx) =>
    issueTemporaryPassword(account, 'Your E-HRMS password has been reset', tx)
  );
  await t.mail();
  return t.result;
}

function profileFields(user: EmployeeProfile) {
  const f: Record<string, unknown> = {
    fullName: nvl(user.fullName, user.name ?? null),
    email: user.email,
    phone: user.phone,
    position: user.position,
    empNo: user.internalId
  };
  if (user.department) {
    f.deptCode = user.department.departmentCode;
    f.deptName = user.department.name;
  }
  return f;
}

/**
 * Creates (or re-enables) the login account of an employee HR added directly and emails a temporary
 * password. Returns {userId, emailSent, temporaryPassword}. With `db` (a transaction) the email is sent
 * only when you call the returned `mail` after commit; without it, it is sent before returning.
 */
export async function createLoginForEmployee(
  user: EmployeeProfile,
  db?: Db
): Promise<Record<string, unknown> & { mail?: () => Promise<void> }> {
  const orgId = user.organizationId!;
  const run = async (tx: Db) => {
    let account = await findByUserIdAndOrgId(user.loginId, orgId, tx);
    const fields = {
      ...profileFields(user),
      userId: user.loginId,
      orgId,
      enabled: true,
      requestStatus: STATUS_APPROVED
    };
    if (account) {
      await updateAccount(account.id, fields, tx);
      account = { ...account, ...(fields as Partial<AuthAccountRow>) };
    } else {
      account = await insertAccount(fields as never, tx);
    }
    return issueTemporaryPassword(account, 'Your E-HRMS account is ready', tx);
  };
  if (db) {
    const t = await run(db);
    return { ...t.result, mail: t.mail };
  }
  const t = await sql.begin(run);
  await t.mail();
  return t.result;
}

/** Keeps the login account in step with the employee record (name, email, department, active). */
export async function syncAccountProfile(
  user: EmployeeProfile,
  previousUserId: string | null,
  db: Db = sql
): Promise<void> {
  if (user.organizationId == null) return;
  const account = await findByUserIdAndOrgId(
    nvl(previousUserId, user.loginId),
    user.organizationId,
    db
  );
  if (!account) return;
  const fields: Record<string, unknown> = {
    userId: user.loginId,
    ...profileFields(user)
  };
  if (account.requestStatus !== STATUS_PENDING)
    fields.enabled = (user.activeStatus ?? '').toUpperCase() === 'Y';
  await updateAccount(account.id, fields, db);
}

/** Login status by lower-case login ID: PENDING, DISABLED, LOCKED, NO_PASSWORD, MUST_CHANGE_PASSWORD, ACTIVE. */
export async function loginStatuses(
  orgId: string,
  db: Db = sql
): Promise<Record<string, string>> {
  const m: Record<string, string> = {};
  for (const a of await findByOrgId(orgId, db)) {
    let st: string;
    if (a.requestStatus === STATUS_PENDING) st = 'PENDING';
    else if (a.requestStatus === STATUS_REMOVED || !a.enabled) st = 'DISABLED';
    else if (a.locked) st = 'LOCKED';
    else if (a.passwordHash == null) st = 'NO_PASSWORD';
    else if (a.mustChangePassword) st = 'MUST_CHANGE_PASSWORD';
    else st = 'ACTIVE';
    m[a.userId.toLowerCase()] = st;
  }
  return m;
}

/** Platform admin: emails a temporary password to any company's user (it never goes to the platform admin). */
export async function platformResetPassword(
  p: Principal,
  orgId: string,
  userId: string,
  reason: string | null
) {
  if (!p.platformAdmin) throw forbidden('Only platform admins can do this.');
  const account = await findByUserIdAndOrgId(
    trim(nvl(userId, '')),
    trim(nvl(orgId, ''))
  );
  if (!account) throw notFound('Account not found.');
  await assertApprovedAndEnabled(account);
  if (isBlank(reason))
    throw badRequest('Give a reason. It is kept in the record.');
  if (isBlank(account.email)) {
    throw badRequest(
      'This user has no email address, so a temporary password cannot be sent. Ask the company to add one.'
    );
  }
  const t = await sql.begin(async (tx) => {
    const r = await issueTemporaryPassword(
      account,
      'Your E-HRMS password has been reset',
      tx
    );
    await activity.record(
      p,
      account.orgId,
      activity.RESET_PASSWORD,
      account.userId,
      reason,
      null,
      tx
    );
    return r;
  });
  await t.mail();
  const { temporaryPassword: _hidden, ...m } = t.result;
  return m;
}

/** HR rejects a pending request, or removes an approved account's access. Idempotent. */
export async function removeRequest(
  p: Principal,
  userId: string
): Promise<void> {
  await requireHrAdmin(p);
  const a = await findByUserIdAndOrgId(userId, hrOrgId(p));
  if (!a) return;
  if (a.requestStatus === STATUS_PENDING) await deleteAccount(a.id);
  else
    await updateAccount(a.id, {
      requestStatus: STATUS_REMOVED,
      enabled: false
    });
}

async function disableAccount(
  userId: string,
  orgId: string | null,
  db: Db = sql
): Promise<void> {
  const a = await findByUserIdAndOrgId(userId, org(orgId), db);
  if (!a) return;
  await updateAccount(
    a.id,
    {
      enabled: false,
      requestStatus: STATUS_REMOVED,
      passwordHash: null,
      mustChangePassword: false
    },
    db
  );
  await invalidateAllOtps(a.userId, a.orgId, db);
}

/** Disables sign-in and clears the password. Idempotent. */
export async function removeAuth(p: Principal, userId: string): Promise<void> {
  await requireHrAdmin(p);
  await sql.begin((tx) => disableAccount(userId, hrOrgId(p), tx));
}

/** An employee deletes their own login after confirming an emailed code (HR may do it for anyone in the company). */
export async function deleteOwnAuth(
  p: Principal | null,
  userId: string,
  orgId: string | null,
  code: string | null
): Promise<void> {
  if (!p) throw unauthorized('Sign in first.');
  if (p.loginId !== userId && !(await isHrAdmin(p)))
    throw forbidden('You can only delete your own account.');
  await confirmOtp(userId, orgId, code);
  await disableAccount(userId, p.orgId);
}

export async function resetLock(p: Principal, userId: string): Promise<void> {
  await requireHrAdmin(p);
  const account = await accountInHrCompany(p, userId);
  if (!account) throw notFound('Account not found.');
  await updateAccount(account.id, { locked: false, failedCount: 0 });
}

async function provisionMissing(orgId: string | null): Promise<number> {
  // provisionFromUser for every employee without an account, in one statement
  const now = nowLocal();
  const r = await sql`
    insert into auth_account (user_id, org_id, full_name, email, phone, phone_country_code, position, emp_no,
                              profile_photo, dept_code, dept_name, enabled, request_status, must_change_password,
                              failed_count, locked, platform_admin, created_at, updated_at)
    select distinct on (u.login_id, u.organization_id)
           u.login_id, u.organization_id, u.full_name, u.email, u.phone, '+855', u.position, u.internal_id,
           u.profile_photo, d.department_code, d.name, upper(coalesce(u.active_status, '')) <> 'N', ${STATUS_APPROVED},
           false, 0, false, false, ${now}, ${now}
    from users u left join department d on d.id = u.department_id
    where u.login_id is not null and btrim(u.login_id) <> '' and u.organization_id is not null
      ${orgId != null ? sql`and u.organization_id = ${orgId}` : sql``}
      and not exists (select 1 from auth_account a where a.user_id = u.login_id and a.org_id = u.organization_id)
    order by u.login_id, u.organization_id, u.id
    on conflict (user_id, org_id) do nothing`;
  return r.count;
}

/** Creates accounts (approved, no password) for every employee of every company that has none (was startup). */
export const provisionMissingAccounts = (): Promise<number> =>
  provisionMissing(null);

/** Same, limited to the signed-in HR admin's company (UMS "Update" button). */
export async function provisionMissingAccountsForMyCompany(
  p: Principal
): Promise<number> {
  await requireHrAdmin(p);
  return provisionMissing(hrOrgId(p));
}

/** 10 characters with at least one upper, lower, digit and special; no look-alike letters. */
export function generateTemporaryPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits + SPECIALS;
  const pick = (s: string) => s[randomInt(s.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(SPECIALS)];
  for (let i = 0; i < 6; i++) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
