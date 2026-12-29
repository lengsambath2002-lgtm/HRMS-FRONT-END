import 'server-only';
import { randomBytes } from 'crypto';
import { sql, type Db } from '../db';
import { ApiError, badRequest, conflict, notFound } from '../http';
import {
  EMAIL_PATTERN,
  USER_ID_PATTERN,
  isBlank,
  maskEmail,
  nvl,
  org,
  str,
  trim
} from './auth-text';
import { issueCode, saveProof, verifyCode } from './auth-codes';
import {
  STATUS_PENDING,
  STATUS_REMOVED,
  findByEmailIgnoreCaseAndOrgId,
  findByUserIdAndOrgId,
  findByUserIdIgnoreCase,
  insertAccount,
  updateAccount
} from './auth-account-repo';

/** Port of auth/service/SignupService: employee sign-up with a company code, and the sign-up page lookups. */

const PURPOSE_EMPLOYEE_SIGNUP = 'EMPLOYEE_SIGNUP';
const PURPOSE_EMAIL_PROOF = 'EMAIL_VERIFIED';
const EMAIL_PROOF_MINUTES = 30;

interface CompanyRow {
  id: string;
  name: string | null;
  code: string | null;
  status: string | null;
  logo: string | null;
  brandColor: string | null;
}

const isActive = (c: { status: string | null }) =>
  c.status == null || c.status === 'ACTIVE';

async function byCode(code: string, db: Db = sql): Promise<CompanyRow | null> {
  const [c] = await db<CompanyRow[]>`
    select id, name, code, status, logo, brand_color from organization where upper(code) = upper(${code}) order by id limit 1`;
  return c ?? null;
}

/** Company the employee is joining: by company code (normal case) or legacy organization ID. */
async function companyForSignUp(
  body: Record<string, unknown>
): Promise<CompanyRow> {
  const code = trim(str(body, 'companyCode'));
  let company: CompanyRow | null;
  if (!isBlank(code)) {
    company = await byCode(code!);
    if (!company) throw badRequest('Unknown company code. Ask your HR for it.');
  } else {
    const orgId = org(
      str(body, 'use_intt_id') != null
        ? str(body, 'use_intt_id')
        : str(body, 'useInttId')
    );
    if (orgId == null)
      throw badRequest('Enter your company code. Ask your HR for it.');
    const [c] = await sql<
      CompanyRow[]
    >`select id, name, code, status, logo, brand_color from organization where id = ${orgId}`;
    company = c ?? null;
    if (!company) throw badRequest('Unknown company code. Ask your HR for it.');
  }
  if (!isActive(company)) throw badRequest('This company is not active yet.');
  return company;
}

/** Codes and proofs of an employee sign-up are kept per company and email. */
function signupScope(orgId: string): string {
  const s = 'EMP_SIGNUP:' + orgId;
  return s.length > 50 ? s.substring(0, 50) : s;
}

function signupEmail(email: string | null): string {
  const e = trim(email);
  if (isBlank(e) || !EMAIL_PATTERN.test(e!))
    throw badRequest('A valid email is required.');
  return e!.toLowerCase();
}

async function assertSignupEmailFree(
  email: string,
  orgId: string,
  userId: string | null
): Promise<void> {
  const taken = (await findByEmailIgnoreCaseAndOrgId(email, orgId)).some(
    (a) =>
      a.requestStatus !== STATUS_REMOVED &&
      (userId == null || a.userId !== userId)
  );
  if (taken) {
    throw conflict(
      'This email is already used by an account in this company. Sign in instead, or use another email.'
    );
  }
}

/**
 * Rejects an ID used anywhere (any company), except a removed account of the same company, which may be
 * registered again.
 */
export async function assertLoginIdAvailable(
  userId: string,
  orgId: string,
  db: Db = sql
): Promise<void> {
  const [used] =
    await db`select 1 from users where upper(login_id) = upper(${userId}) limit 1`;
  if (used)
    throw conflict('This ID is already taken. Choose another ID, or sign in.');
  for (const a of await findByUserIdIgnoreCase(userId, db)) {
    const reusable = a.requestStatus === STATUS_REMOVED && a.orgId === orgId;
    if (reusable) continue;
    throw conflict(
      a.requestStatus === STATUS_PENDING && a.orgId === orgId
        ? 'A sign-up request for this ID is already waiting for HR approval.'
        : 'This ID is already taken. Choose another ID, or sign in.'
    );
  }
}

/** Employee self sign-up: a request HR approves in UMS. */
export async function register(body: Record<string, unknown>) {
  const userId = trim(str(body, 'userId'));
  const fullName = trim(str(body, 'flnm'));
  const email = trim(str(body, 'eml'));
  const phone = trim(str(body, 'clph_NO'));
  const deptCode = trim(str(body, 'dvsn_CD'));
  const position = trim(str(body, 'jbcl_NM'));
  const empNo = trim(str(body, 'emp_NO'));

  if (isBlank(userId) || !USER_ID_PATTERN.test(userId!))
    throw badRequest('ID must be 3-100 characters: letters, numbers, . _ - @');
  if (isBlank(fullName)) throw badRequest('Full name is required.');
  if (isBlank(email) || !EMAIL_PATTERN.test(email!))
    throw badRequest('A valid email is required.');
  if (isBlank(deptCode)) throw badRequest('Department is required.');

  const company = await companyForSignUp(body);
  const orgId = company.id;
  const [department] = await sql`
    select department_code, name from department
    where department_code = ${deptCode} and organization_id = ${orgId} order by id limit 1`;
  if (!department) throw badRequest('Unknown department.');

  await assertLoginIdAvailable(userId!, orgId);
  const existing = await findByUserIdAndOrgId(userId!, orgId);
  await assertSignupEmailFree(email!, orgId, userId);
  // Checked last so a mistake elsewhere does not use up the proof.
  if (isBlank(str(body, 'emailToken')))
    throw badRequest('Verify your email first.');
  try {
    await verifyCode(
      email!.toLowerCase(),
      signupScope(orgId),
      str(body, 'emailToken')
    );
  } catch (e) {
    if (e instanceof ApiError)
      throw badRequest(
        'Your email verification has expired. Verify your email again.'
      );
    throw e;
  }

  const fields = {
    userId: userId!,
    orgId,
    fullName,
    email,
    phone,
    phoneCountryCode: '+855',
    deptCode: department.departmentCode,
    deptName: department.name,
    position: isBlank(position) ? 'Staff' : position,
    empNo,
    passwordHash: null,
    mustChangePassword: false,
    failedCount: 0,
    locked: false,
    enabled: true,
    requestStatus: STATUS_PENDING
  };
  if (existing) await updateAccount(existing.id, fields);
  else await insertAccount(fields);

  return {
    userId,
    eml: maskEmail(email),
    isUsed: STATUS_PENDING,
    companyName: company.name
  };
}

/** Sign-up form: is this ID free? Answers instead of throwing, so the form can show it inline. */
export async function checkSignupId(
  userId: string | null,
  companyCode: string | null
) {
  const id = trim(nvl(userId, '')) ?? '';
  if (!USER_ID_PATTERN.test(id))
    return {
      available: false,
      message: 'Use 3-100 characters: letters, numbers, . _ - @'
    };
  const orgId = isBlank(companyCode)
    ? ''
    : (await byCode(companyCode!.trim()))?.id ?? '';
  try {
    await assertLoginIdAvailable(id, orgId);
    return { available: true };
  } catch (e) {
    if (e instanceof ApiError) return { available: false, message: e.message };
    throw e;
  }
}

/** Sign-up form: email a code proving the email belongs to the person joining the company. */
export async function sendSignupEmailCode(
  companyCode: string | null,
  email: string | null,
  name: string | null
) {
  const company = await companyForSignUp({
    companyCode: nvl(trim(companyCode), '')
  });
  const e = signupEmail(email);
  await assertSignupEmailFree(e, company.id, null);
  await issueCode(
    e,
    signupScope(company.id),
    PURPOSE_EMPLOYEE_SIGNUP,
    e,
    isBlank(name) ? e : name!.trim()
  );
  return { eml: maskEmail(e) };
}

/** Sign-up form: checks the emailed code and returns a proof good for 30 minutes (sent with /auth/register). */
export async function verifySignupEmail(
  companyCode: string | null,
  email: string | null,
  code: string | null
) {
  const company = await companyForSignUp({
    companyCode: nvl(trim(companyCode), '')
  });
  const e = signupEmail(email);
  const scope = signupScope(company.id);
  await verifyCode(e, scope, code);
  const proof = randomBytes(24).toString('hex');
  await saveProof(e, scope, PURPOSE_EMAIL_PROOF, proof, EMAIL_PROOF_MINUTES);
  return { emailToken: proof, eml: e };
}

/** Departments of one company with a code, by name. */
export async function departments(orgId: string | null) {
  const o = org(orgId);
  if (o == null) return [];
  const rows = await sql`
    select department_code, name from department
    where organization_id = ${o} and department_code is not null and btrim(department_code) <> ''`;
  return rows
    .map((d) => ({
      code: d.departmentCode as string,
      name: d.name as string | null
    }))
    .sort((a, b) => {
      const x = a.name ?? '';
      const y = b.name ?? '';
      return x < y ? -1 : x > y ? 1 : 0;
    });
}

/** Company name and departments for the employee sign-up form, by company code (public). */
export async function companyByCode(code: string | null) {
  const company = await byCode(trim(nvl(code, '')) ?? '');
  if (!company || !isActive(company))
    throw notFound('Unknown company code. Ask your HR for it.');
  return {
    code: company.code,
    name: company.name,
    logo: company.logo,
    brandColor: company.brandColor,
    departments: await departments(company.id)
  };
}
