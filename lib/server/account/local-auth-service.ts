import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import type { Role } from '../access-policy';
import {
  ApiError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized
} from '../http';
import { nowLocal } from '../time';
import { generateToken } from '../jwt';
import { roleOf } from '../core/role-service';
import { authConfig } from './config';
import { isBlank, maskEmail, nvl, org, SPECIALS } from './auth-text';
import { isAfterNow, isBeforeNow, plusMinutes } from './auth-time';
import { encode, matches } from './passwords';
import { issueCode, verifyCode } from './auth-codes';
import * as totp from './totp-service';
import * as google from './google-id-token-service';
import {
  type AuthAccountRow,
  STATUS_APPROVED,
  STATUS_PENDING,
  STATUS_REMOVED,
  findByEmailIgnoreCase,
  findByUserIdAndOrgId,
  findByUserIdIgnoreCase,
  hasAuthenticator,
  insertAccount,
  invalidateAllOtps,
  isPlatformAdminAccount,
  updateAccount
} from './auth-account-repo';

/**
 * Port of auth/service/LocalAuthService: password, email-code, authenticator and Google sign-in, account
 * locking, password reset/change windows and the session payload.
 *
 * Spring ran these with @Transactional(noRollbackFor = AuthException.class): what was saved before a
 * refusal (failed counts, locks, used codes) stays saved. Here every statement commits on its own, which
 * gives the same result.
 */

export const PURPOSE_LOGIN = 'LOGIN';
export const PURPOSE_RESET = 'RESET_PASSWORD';

type Payload = Record<string, unknown>;

/** The employee row the session and checks read (User entity fields used by LocalAuthService). */
export interface EmployeeRow {
  id: number;
  loginId: string;
  organizationId: string;
  companyRoleId: number | null;
  roles: Role[];
  fullName: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  position: string | null;
  profilePhoto: string | null;
  internalId: string | null;
  activeStatus: string | null;
  departmentCode: string | null;
  departmentName: string | null;
}

export async function findEmployee(
  loginId: string,
  orgId: string,
  db: Db = sql
): Promise<EmployeeRow | null> {
  const [u] = await db<EmployeeRow[]>`
    select u.id, u.login_id, u.organization_id, u.company_role_id, u.full_name, u.name, u.email, u.phone,
           u.position, u.profile_photo, u.internal_id, u.active_status,
           d.department_code, d.name as department_name,
           coalesce((select array_agg(r.role) from user_roles r where r.user_id = u.id and r.role is not null), '{}') as roles
    from users u left join department d on d.id = u.department_id
    where u.login_id = ${loginId} and u.organization_id = ${orgId}
    order by u.id limit 1`;
  return u ?? null;
}

// ------------------------------------------------------------------ errors

function wrongPassword(left: number) {
  return new ApiError(
    401,
    'Invalid ID or password. ' +
      left +
      ' attempt' +
      (left === 1 ? '' : 's') +
      ' left.'
  );
}

function lockedOut() {
  return new ApiError(
    423,
    'Your account is locked after ' +
      authConfig.maxFailedAttempts +
      ' failed attempts. Reset your password by email or ask HR to unlock it.'
  );
}

const wrongCode = () => badRequest('The verification code is incorrect.');

/*
 * Failed sign-ins with an ID that has no account, counted in memory so the reply is the same as for a real
 * account. Per server instance (Spring had one JVM); capped so random IDs cannot fill memory.
 */
const UNKNOWN_ID_MEMORY_MS = 24 * 3600 * 1000;
const UNKNOWN_ID_CAP = 10_000;
const unknownIdFailures = new Map<string, { count: number; since: number }>();

function unknownIdFailure(
  loginId: string,
  orgId: string | null | undefined
): ApiError {
  const now = Date.now();
  if (unknownIdFailures.size >= UNKNOWN_ID_CAP) {
    for (const [k, f] of unknownIdFailures)
      if (f.since + UNKNOWN_ID_MEMORY_MS < now) unknownIdFailures.delete(k);
    if (unknownIdFailures.size >= UNKNOWN_ID_CAP) unknownIdFailures.clear();
  }
  const key =
    loginId.trim().toLowerCase() + '|' + (orgId == null ? '' : orgId.trim());
  const old = unknownIdFailures.get(key);
  const f =
    old == null || old.since + UNKNOWN_ID_MEMORY_MS < now
      ? { count: 1, since: now }
      : { count: old.count + 1, since: old.since };
  unknownIdFailures.set(key, f);
  const max = authConfig.maxFailedAttempts;
  return f.count >= max ? lockedOut() : wrongPassword(max - f.count);
}

// ------------------------------------------------------------------ checks

/** Pending, disabled or removed accounts and inactive companies cannot sign in (Java messages). */
export async function assertApprovedAndEnabled(
  account: AuthAccountRow,
  db: Db = sql
): Promise<void> {
  if (account.requestStatus === STATUS_PENDING) {
    throw forbidden('Your sign-up request is waiting for HR approval.');
  }
  if (!account.enabled || account.requestStatus === STATUS_REMOVED) {
    throw forbidden('This account has been disabled. Contact HR.');
  }
  const [company] =
    await db`select status from organization where id = ${account.orgId}`;
  if (company) {
    switch (company.status) {
      case 'PENDING':
        throw forbidden(
          'Your company registration is waiting for approval. We will email you once it is approved.'
        );
      case 'SUSPENDED':
        throw forbidden(
          'E-HRMS access for your company is suspended. Contact support.'
        );
      case 'CLOSED':
        throw forbidden(
          "Your company's E-HRMS account is closed. Contact support."
        );
      case 'REJECTED':
        throw forbidden(
          'Your company registration was not approved. Contact support.'
        );
    }
  }
}

async function assertCanSignIn(account: AuthAccountRow): Promise<void> {
  await assertApprovedAndEnabled(account);
  if (account.locked) throw lockedOut();
}

async function requireActiveEmployee(
  account: AuthAccountRow
): Promise<EmployeeRow> {
  const user = await findEmployee(account.userId, account.orgId);
  if (!user)
    throw forbidden(
      'Your employee record has not been created yet. Contact HR.'
    );
  if ((user.activeStatus ?? '').toUpperCase() === 'N') {
    throw forbidden('Your employee record is inactive. Contact HR.');
  }
  return user;
}

/** True while a platform admin may finish signing in with the second step (password already checked). */
const inSecondStep = (a: AuthAccountRow) => isAfterNow(a.secondStepUntil);

/** The account's own signed-in user (e.g. the header's password change), not a fresh sign-in. */
const isSelf = (a: AuthAccountRow, p: Principal | null | undefined) =>
  !!p && a.userId === p.loginId && a.orgId === p.orgId;

// ------------------------------------------------------------------ resolve

function pickOne(
  matches: AuthAccountRow[],
  orgHint: string | null | undefined,
  conflictMessage: string
): AuthAccountRow | null {
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];
  const live = matches.filter((a) => a.requestStatus !== STATUS_REMOVED);
  if (live.length === 1) return live[0];
  if (!isBlank(orgHint)) {
    const inOrg = live.filter((a) => a.orgId === orgHint!.trim());
    if (inOrg.length === 1) return inOrg[0];
  }
  throw conflict(conflictMessage);
}

/**
 * Finds the account by login ID or email in any company (orgHint only breaks ties for old duplicate data).
 * Creates an account on the fly for an existing employee that has none yet.
 */
export async function resolve(
  loginId: string | null | undefined,
  orgHint: string | null | undefined,
  db: Db = sql
): Promise<AuthAccountRow | null> {
  if (isBlank(loginId)) return null;
  const id = loginId!.trim();

  const byId = pickOne(
    await findByUserIdIgnoreCase(id, db),
    orgHint,
    'Several accounts use this ID. Contact HR.'
  );
  if (byId) return byId;

  const hasAt = id.includes('@');
  if (hasAt) {
    const byEmail = (await findByEmailIgnoreCase(id, db)).filter(
      (a) => a.requestStatus !== STATUS_REMOVED
    );
    const one = pickOne(
      byEmail,
      orgHint,
      'Several accounts use this email. Sign in with your ID instead.'
    );
    if (one) return one;
  }

  const users = await db`
    select u.id, u.login_id, u.organization_id from users u
    where u.login_id is not null and btrim(u.login_id) <> ''
      and (upper(u.login_id) = upper(${id})
           or (${hasAt} and upper(u.email) = upper(${id}) and upper(u.active_status) = 'Y'))
    order by u.id limit 2`;
  if (users.length > 1)
    throw conflict('Several accounts match. Sign in with your ID instead.');
  if (users.length === 0) return null;
  const u = users[0];
  if (u.organizationId == null) return null;
  const existing = await findByUserIdAndOrgId(u.loginId, u.organizationId, db);
  return existing ?? (await provisionFromUser(u.id, db));
}

/** Creates the approved, password-less account of an existing employee (users.id). */
export async function provisionFromUser(
  userId: number,
  db: Db = sql
): Promise<AuthAccountRow> {
  const [u] = await db`
    select u.login_id, u.organization_id, u.full_name, u.email, u.phone, u.position, u.internal_id,
           u.profile_photo, u.active_status, d.department_code, d.name as department_name
    from users u left join department d on d.id = u.department_id where u.id = ${userId}`;
  return insertAccount(
    {
      userId: u.loginId,
      orgId: u.organizationId,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      phoneCountryCode: '+855',
      position: u.position,
      empNo: u.internalId,
      profilePhoto: u.profilePhoto,
      deptCode: u.departmentCode ?? null,
      deptName: u.departmentName ?? null,
      enabled: (u.activeStatus ?? '').toUpperCase() !== 'N',
      requestStatus: STATUS_APPROVED
    },
    db
  );
}

// ------------------------------------------------------------------ session

async function sessionFields(
  account: AuthAccountRow,
  user: EmployeeRow
): Promise<Payload> {
  const s: Payload = {};
  s.userId = account.userId;
  s.use_intt_id = account.orgId;
  s.useInttId = account.orgId;
  s.flnm = nvl(user.fullName, account.fullName);
  s.eml = nvl(user.email, account.email);
  s.clph_NO = nvl(user.phone, account.phone);
  s.clph_NTNL_CD = nvl(account.phoneCountryCode, '+855');
  s.jbcl_NM = nvl(user.position, account.position);
  s.prfl_PHTG = nvl(user.profilePhoto, account.profilePhoto);
  s.emp_NO = nvl(user.internalId, account.empNo);
  if (user.departmentCode != null || user.departmentName != null) {
    s.dvsn_CD = user.departmentCode;
    s.dvsn_NM = user.departmentName;
  } else {
    s.dvsn_CD = account.deptCode;
    s.dvsn_NM = account.deptName;
  }
  s.mustChangePassword = false;
  s.platformAdmin = isPlatformAdminAccount(account);
  s.authenticatorEnabled = hasAuthenticator(account);
  const role = await roleOf({
    id: user.id,
    organizationId: user.organizationId,
    companyRoleId: user.companyRoleId,
    roles: user.roles
  });
  if (role) {
    s.roleName = role.name;
    s.permissions = [...role.permissions];
  }
  const [o] =
    await sql`select name, code from organization where id = ${account.orgId}`;
  if (o) {
    s.companyName = o.name;
    s.companyCode = o.code;
  }
  return s;
}

async function buildSession(
  account: AuthAccountRow,
  user: EmployeeRow
): Promise<Payload> {
  const s = await sessionFields(account, user);
  s.token = isPlatformAdminAccount(account)
    ? await generateToken(
        account.userId,
        account.orgId,
        authConfig.platformSessionHours * 3600
      )
    : await generateToken(account.userId, account.orgId);
  return s;
}

/** GET /v1/session: the session for the current request's token. */
export async function currentSession(
  p: Principal | null,
  token: string | null
): Promise<Payload> {
  if (!p) throw unauthorized('Session expired. Please sign in again.');
  const account = await findByUserIdAndOrgId(p.loginId, p.orgId);
  if (!account) throw unauthorized('Session expired. Please sign in again.');
  const user = await requireActiveEmployee(account);
  const s = await sessionFields(account, user);
  s.token = token;
  return s;
}

// ------------------------------------------------------------------ sign-in

/** Password login. The ID may be the login ID or the employee's email. */
export async function loginWithPassword(
  loginId: string | null,
  password: string | null,
  orgId: string | null
): Promise<Payload> {
  if (isBlank(loginId) || isBlank(password))
    throw badRequest('ID and password are required.');
  const account = await resolve(loginId, orgId);
  if (!account) throw unknownIdFailure(loginId!, orgId);
  await assertCanSignIn(account);

  if (account.passwordHash == null) {
    throw badRequest(
      'No password has been set for this account yet. Use "Forgot password" to set one by email, or ask HR for a temporary password.'
    );
  }
  if (!(await matches(password, account.passwordHash))) {
    const failed = account.failedCount + 1;
    const max = authConfig.maxFailedAttempts;
    if (failed >= max) {
      await updateAccount(account.id, { failedCount: failed, locked: true });
      throw lockedOut();
    }
    await updateAccount(account.id, { failedCount: failed });
    throw wrongPassword(max - failed);
  }

  const user = await requireActiveEmployee(account);
  account.failedCount = 0;

  if (account.mustChangePassword) {
    // Temporary password: allow one password change, but do not issue a session yet.
    await updateAccount(account.id, {
      failedCount: 0,
      passwordChangeAllowedUntil: plusMinutes(
        authConfig.passwordChangeWindowMinutes
      )
    });
    return {
      mustChangePassword: true,
      userId: account.userId,
      use_intt_id: account.orgId
    };
  }

  if (isPlatformAdminAccount(account)) return startSecondStep(account);

  await updateAccount(account.id, { failedCount: 0, lastLoginAt: nowLocal() });
  return buildSession(account, user);
}

/**
 * Platform admins: a password (or Google) alone does not sign them in. With an authenticator app the app's
 * code finishes it (the emailed code stays available); otherwise an emailed code does. No session here.
 */
async function startSecondStep(account: AuthAccountRow): Promise<Payload> {
  const ttl = authConfig.otpTtlMinutes;
  if (hasAuthenticator(account)) {
    await updateAccount(account.id, {
      failedCount: account.failedCount,
      secondStepUntil: plusMinutes(ttl)
    });
    const p: Payload = {
      secondStepRequired: true,
      method: 'APP',
      methods: isBlank(account.email) ? ['APP'] : ['APP', 'EMAIL'],
      userId: account.userId,
      use_intt_id: account.orgId
    };
    if (!isBlank(account.email)) p.eml = maskEmail(account.email);
    p.expiresInSeconds = ttl * 60;
    return p;
  }
  if (isBlank(account.email)) {
    throw forbidden(
      'Platform admins need an email address for the sign-in code. Ask another platform admin to add one.'
    );
  }
  await updateAccount(account.id, {
    failedCount: account.failedCount,
    secondStepUntil: plusMinutes(ttl)
  });
  await issueCode(
    account.userId,
    account.orgId,
    PURPOSE_LOGIN,
    account.email!,
    nvl(account.fullName, account.userId)
  );
  return {
    secondStepRequired: true,
    method: 'EMAIL',
    methods: ['EMAIL'],
    userId: account.userId,
    use_intt_id: account.orgId,
    // the password was right, so showing where the code went tells a stranger nothing new
    eml: maskEmail(account.email),
    expiresInSeconds: ttl * 60
  };
}

/** "acme.com, @acme.kh" -> [acme.com, acme.kh] */
export function splitDomains(value: string | null | undefined): string[] {
  if (value == null) return [];
  const out: string[] = [];
  for (const raw of value.split(/[,\s]+/)) {
    let d = raw.trim().toLowerCase();
    if (d.startsWith('@')) d = d.substring(1);
    if (d !== '' && !out.includes(d)) out.push(d);
  }
  return out;
}

async function assertGoogleDomainAllowed(
  orgId: string,
  email: string
): Promise<void> {
  const [o] =
    await sql`select google_domains from organization where id = ${orgId}`;
  const domains = splitDomains(o?.googleDomains ?? null);
  if (domains.length === 0) return;
  const domain = email.substring(email.indexOf('@') + 1).toLowerCase();
  if (!domains.includes(domain)) {
    throw forbidden(
      'Your company only allows Google accounts from ' +
        domains.join(', ') +
        '.'
    );
  }
}

/**
 * Sign in with Google: the verified email must belong to exactly one live account (or the person picks the
 * company); the account must still be approved, enabled, unlocked and in an active company.
 */
export async function loginWithGoogle(
  idToken: string | null,
  orgHint: string | null
): Promise<Payload> {
  const g = await google.verify(idToken);
  const found = (await findByEmailIgnoreCase(g.email)).filter(
    (a) => a.requestStatus !== STATUS_REMOVED
  );
  const hinted =
    !isBlank(orgHint) && found.some((a) => a.orgId === orgHint!.trim());
  if (found.length > 1 && !hinted) {
    const names = new Map<string, string>();
    const rows = await sql`select id, name from organization where id in ${sql(
      Array.from(new Set(found.map((a) => a.orgId)))
    )}`;
    for (const r of rows) names.set(r.id, r.name);
    return {
      chooseCompany: true,
      email: g.email,
      companies: found.map((a) => ({
        orgId: a.orgId,
        companyName: names.has(a.orgId) ? names.get(a.orgId) : a.orgId,
        userId: a.userId,
        fullName: a.fullName,
        pending: a.requestStatus === STATUS_PENDING
      }))
    };
  }
  const account = pickOne(
    found,
    orgHint,
    'Several HRMS accounts use ' + g.email + '. Sign in with your ID instead.'
  );
  if (!account) {
    throw notFound(
      'No HRMS account uses ' +
        g.email +
        '. Sign in with your ID, or ask HR to register this email.'
    );
  }
  await assertCanSignIn(account);
  await assertGoogleDomainAllowed(account.orgId, g.email);
  const user = await requireActiveEmployee(account);
  if (isPlatformAdminAccount(account)) {
    console.info(
      `[auth] Google sign-in, second step: ${account.userId} (${account.orgId})`
    );
    return startSecondStep(account);
  }
  await updateAccount(account.id, { failedCount: 0, lastLoginAt: nowLocal() });
  account.failedCount = 0;
  console.info(`[auth] Google sign-in: ${account.userId} (${account.orgId})`);
  return buildSession(account, user);
}

/** The reply when no code was sent: looks like a sent one, without the masked email or company. */
function noCodeSent(loginId: string | null): Payload {
  return {
    userId: loginId == null ? '' : loginId.trim(),
    expiresInSeconds: authConfig.otpTtlMinutes * 60
  };
}

/** Sends a 6-digit code to the account's email (sign-in by code, attendance confirmation, password change/reset). */
export async function sendOtp(
  loginId: string | null,
  orgId: string | null,
  purpose: string,
  p: Principal | null
): Promise<Payload> {
  // An unknown ID gets the same calm answer as a real one, so nobody can test which IDs exist.
  const account = await resolve(loginId, orgId);
  if (!account) return noCodeSent(loginId);
  if (purpose === PURPOSE_RESET) {
    try {
      await assertApprovedAndEnabled(account); // a locked account may still reset its password by email
    } catch (e) {
      if (e instanceof ApiError) return noCodeSent(loginId);
      throw e;
    }
    if (isBlank(account.email)) return noCodeSent(loginId);
  } else {
    await assertCanSignIn(account);
    // A platform admin gets a sign-in code only after their password (or while signed in).
    if (
      purpose === PURPOSE_LOGIN &&
      isPlatformAdminAccount(account) &&
      !inSecondStep(account) &&
      !isSelf(account, p)
    ) {
      return noCodeSent(loginId);
    }
  }
  if (isBlank(account.email))
    throw badRequest(
      'No email address is registered for this account. Contact HR.'
    );

  await issueCode(
    account.userId,
    account.orgId,
    purpose,
    account.email!,
    nvl(account.fullName, account.userId)
  );

  const payload = noCodeSent(loginId);
  // The masked email and company only go back to the account's own signed-in user.
  if (isSelf(account, p)) {
    payload.use_intt_id = account.orgId;
    payload.eml = maskEmail(account.email);
  }
  return payload;
}

async function consumeOtp(
  account: AuthAccountRow,
  code: string | null
): Promise<void> {
  await verifyCode(account.userId, account.orgId, code);
  const until = plusMinutes(authConfig.passwordChangeWindowMinutes);
  await updateAccount(account.id, { passwordChangeAllowedUntil: until });
  account.passwordChangeAllowedUntil = until;
}

/** Sign in with an emailed code (the "Login ID / OTP" tab, the platform admin's second step). */
export async function loginWithOtp(
  loginId: string | null,
  orgId: string | null,
  code: string | null,
  p: Principal | null
): Promise<Payload> {
  const account = await resolve(loginId, orgId);
  if (!account) throw wrongCode();
  await assertCanSignIn(account);
  if (
    isPlatformAdminAccount(account) &&
    !inSecondStep(account) &&
    !isSelf(account, p)
  ) {
    throw forbidden(
      'Platform admins sign in with their ID and password first, then the emailed code.'
    );
  }
  await consumeOtp(account, code);
  const user = await requireActiveEmployee(account);
  await updateAccount(account.id, {
    secondStepUntil: null,
    lastLoginAt: nowLocal()
  });
  account.secondStepUntil = null;
  return buildSession(account, user);
}

/** Second sign-in step with an authenticator app code; wrong codes count toward the same lock as passwords. */
export async function loginWithTotp(
  loginId: string | null,
  orgId: string | null,
  code: string | null
): Promise<Payload> {
  const account = await resolve(loginId, orgId);
  if (!account) throw wrongCode();
  await assertCanSignIn(account);
  if (!hasAuthenticator(account) || !inSecondStep(account)) {
    throw forbidden(
      'Sign in with your ID and password (or Google) first, then the code.'
    );
  }
  const secret = totp.decrypt(account.totpSecret);
  const step = totp.verify(
    secret,
    code,
    account.totpLastStep == null ? -1 : account.totpLastStep
  );
  if (step < 0) {
    const failed = account.failedCount + 1;
    if (failed >= authConfig.maxFailedAttempts) {
      await updateAccount(account.id, {
        failedCount: failed,
        locked: true,
        secondStepUntil: null
      });
      throw lockedOut();
    }
    await updateAccount(account.id, { failedCount: failed });
    throw new ApiError(
      401,
      'The code is not correct. Check the time on your phone and try the newest code.'
    );
  }
  const user = await requireActiveEmployee(account);
  await updateAccount(account.id, {
    totpLastStep: step,
    failedCount: 0,
    secondStepUntil: null,
    lastLoginAt: nowLocal()
  });
  Object.assign(account, {
    totpLastStep: step,
    failedCount: 0,
    secondStepUntil: null
  });
  return buildSession(account, user);
}

/** Checks an emailed code (forgot password step 2, attendance, account deletion); opens the password window. */
export async function confirmOtp(
  loginId: string | null,
  orgId: string | null,
  code: string | null
): Promise<void> {
  const account = await resolve(loginId, orgId);
  if (!account) throw wrongCode();
  await assertApprovedAndEnabled(account);
  await consumeOtp(account, code);
}

// ------------------------------------------------------------------ passwords

/** Same rules as the sign-in page: 6+ chars, upper, lower, digit and one of !@#$%^&*. */
export function validatePasswordStrength(
  password: string | null | undefined
): void {
  if (password == null || password.length < 6)
    throw badRequest('Password must be at least 6 characters.');
  if (!/\p{Ll}/u.test(password))
    throw badRequest('Password must include at least one lowercase letter.');
  if (!/\p{Lu}/u.test(password))
    throw badRequest('Password must include at least one uppercase letter.');
  if (!/\p{Nd}/u.test(password))
    throw badRequest('Password must include at least one number.');
  if (![...password].some((c) => SPECIALS.includes(c))) {
    throw badRequest(
      'Password must include at least one special character (!@#$%^&*).'
    );
  }
}

async function applyNewPassword(
  account: AuthAccountRow,
  newPassword: string | null
): Promise<void> {
  const allowedUntil = account.passwordChangeAllowedUntil;
  if (allowedUntil == null || isBeforeNow(allowedUntil)) {
    throw forbidden(
      'Verify the code sent to your email before setting a new password.'
    );
  }
  validatePasswordStrength(newPassword);
  if (
    account.passwordHash != null &&
    (await matches(newPassword, account.passwordHash))
  ) {
    throw badRequest(
      'The new password must be different from the current one.'
    );
  }
  const hash = await encode(newPassword!);
  await sql.begin(async (tx) => {
    await updateAccount(
      account.id,
      {
        passwordHash: hash,
        mustChangePassword: false,
        failedCount: 0,
        locked: false,
        passwordChangeAllowedUntil: null
      },
      tx
    );
    await invalidateAllOtps(account.userId, account.orgId, tx);
  });
}

/** Forgot password step 3 and the forced change after a temporary password. */
export async function resetPassword(
  loginId: string | null,
  orgId: string | null,
  newPassword: string | null
): Promise<void> {
  const account = await resolve(loginId, orgId);
  if (!account) throw notFound('This user is not registered yet.');
  await assertApprovedAndEnabled(account);
  await applyNewPassword(account, newPassword);
}

/** Password change by the signed-in employee (after a verified code); the account comes from the session. */
export async function changeOwnPassword(
  p: Principal | null,
  newPassword: string | null
): Promise<void> {
  if (!p) throw unauthorized('Sign in first.');
  const account = await findByUserIdAndOrgId(p.loginId, org(p.orgId));
  if (!account) throw notFound('Account not found.');
  await applyNewPassword(account, newPassword);
}
