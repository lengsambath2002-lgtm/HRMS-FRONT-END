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
import { nowLocal, todayLocal } from '../time';
import { hrOrgId } from '../core/auth-current-user';
import { sendEmail } from '../core/email-service';
import {
  assign,
  ensureOrganizationRoles,
  systemRole
} from '../core/role-service';
import { setUserRoles } from '../core/user-service';
import {
  defaultDays,
  defaultHourSet,
  leaveTypesFor
} from '../core/company-settings';
import { getCurrentYear } from '../core/date-utils';
import { planConfig } from '../account/config';
import {
  EMAIL_PATTERN,
  USER_ID_PATTERN,
  isBlank,
  maskEmail,
  nvl,
  str,
  trim
} from '../account/auth-text';
import { localMs, nowMs, plusDaysDate, fmtLocal } from '../account/auth-time';
import { encode } from '../account/passwords';
import { issueCode, verifyCode } from '../account/auth-codes';
import { validatePasswordStrength } from '../account/local-auth-service';
import { assertLoginIdAvailable } from '../account/signup-service';
import {
  STATUS_APPROVED,
  findByPlatformAdminTrue,
  insertAccount
} from '../account/auth-account-repo';
import * as activity from './platform-activity-service';

/**
 * Port of platform/service/CompanyService: company self-registration, platform approval, plans, closing,
 * and the signed-in user's own company.
 */

export const SIGNUP_SCOPE = 'COMPANY_SIGNUP';
const PURPOSE_COMPANY_SIGNUP = 'COMPANY_SIGNUP';
export const PLANS = ['TRIAL', 'STARTER', 'STANDARD', 'ENTERPRISE'];

export const STATUS_PENDING = 'PENDING';
export const STATUS_ACTIVE = 'ACTIVE';
export const STATUS_REJECTED = 'REJECTED';
export const STATUS_SUSPENDED = 'SUSPENDED';
export const STATUS_CLOSED = 'CLOSED';

export interface OrganizationRecord {
  id: string;
  name: string | null;
  code: string | null;
  status: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  address: string | null;
  rejectReason: string | null;
  createdAt: string | null;
  approvedAt: string | null;
  taxId: string | null;
  plan: string | null;
  employeeLimit: number | null;
  trialEndsAt: string | null;
  closedAt: string | null;
  dataDeletedAt: string | null;
  [k: string]: unknown;
}

export const isActiveCompany = (o: { status: string | null }) =>
  o.status == null || o.status === STATUS_ACTIVE;

function normalizeEmail(email: string | null): string {
  const e = trim(email);
  if (isBlank(e) || !EMAIL_PATTERN.test(e!))
    throw badRequest('A valid email is required.');
  return e!.toLowerCase();
}

function required(value: string | null, label: string): string {
  if (isBlank(value)) throw badRequest(label + ' is required.');
  return value!.trim();
}

function requirePlatformAdmin(p: Principal | null): asserts p is Principal {
  if (!p) throw unauthorized('Sign in first.');
  if (!p.platformAdmin) throw forbidden('Only platform admins can do this.');
}

/** Reject, suspend and close are emailed and recorded, so they need a reason. */
function requireReason(reason: string | null) {
  if (isBlank(reason))
    throw badRequest(
      'Give a reason. It is sent to the company admin and kept in the record.'
    );
  if (reason!.trim().length > 1000) throw badRequest('The reason is too long.');
}

async function findCompany(
  orgId: string | null,
  db: Db = sql
): Promise<OrganizationRecord> {
  const [o] = await db<
    OrganizationRecord[]
  >`select * from organization where id = ${nvl(orgId, '')}`;
  if (!o) throw notFound('Company not found.');
  return o;
}

/** Day after which a closed company's personal data is anonymised. */
export function deleteAfter(company: {
  closedAt: string | null;
}): string | null {
  return company.closedAt == null
    ? null
    : plusDaysDate(company.closedAt.substring(0, 10), planConfig.retentionDays);
}

// ------------------------------------------------------------------ registration

/** Step 1: email a code to the person registering the company. */
export async function sendSignupCode(
  email: string | null,
  name: string | null
) {
  const e = normalizeEmail(email);
  await issueCode(
    e,
    SIGNUP_SCOPE,
    PURPOSE_COMPANY_SIGNUP,
    e,
    nvl(trim(name), e)
  );
  return { eml: maskEmail(e) };
}

/** Step 2: create the company (PENDING), its first department and its HR admin. */
export async function registerCompany(body: Record<string, unknown>) {
  const companyName = required(str(body, 'companyName'), 'Company name');
  const companyPhone = trim(str(body, 'companyPhone'));
  const companyAddress = trim(str(body, 'companyAddress'));
  const adminId = required(str(body, 'userId'), 'Admin ID');
  const adminName = required(str(body, 'flnm'), 'Admin full name');
  const adminEmail = normalizeEmail(str(body, 'eml'));
  const adminPhone = trim(str(body, 'clph_NO'));
  const password = str(body, 'password');
  const code = str(body, 'otpCode');

  if (!USER_ID_PATTERN.test(adminId))
    throw badRequest('ID must be 3-100 characters: letters, numbers, . _ - @');
  if (companyName.length > 120) throw badRequest('Company name is too long.');
  validatePasswordStrength(password);
  await assertLoginIdAvailable(adminId, '');
  // Check the code last so a typo elsewhere does not burn it.
  await verifyCode(adminEmail, SIGNUP_SCOPE, code);

  const company = await sql.begin((tx) =>
    createCompanyWithAdmin(
      companyName,
      companyPhone,
      companyAddress,
      adminId,
      adminName,
      adminEmail,
      adminPhone,
      password!,
      false,
      tx
    )
  );
  await notifyPlatformAdmins(company, adminName);
  return {
    companyName: company.name,
    companyCode: company.code,
    status: company.status,
    userId: adminId
  };
}

/**
 * Creates a company (waiting for platform approval) with its "General" department and first HR admin
 * (employee row, HR Admin role, leave balances, approved login). Run it inside a transaction (`db`).
 */
export async function createCompanyWithAdmin(
  companyName: string,
  companyPhone: string | null,
  companyAddress: string | null,
  adminId: string,
  adminName: string,
  adminEmail: string,
  adminPhone: string | null,
  password: string,
  temporaryPassword: boolean,
  db: Db
): Promise<OrganizationRecord> {
  const now = nowLocal();
  const id = await newOrganizationId(db);
  const [company] = await db<OrganizationRecord[]>`
    insert into organization (id, name, code, status, contact_email, contact_phone, address, created_at)
    values (${id}, ${companyName}, ${await newCompanyCode(
      companyName,
      db
    )}, ${STATUS_PENDING}, ${adminEmail},
            ${
              isBlank(companyPhone) ? adminPhone : companyPhone
            }, ${companyAddress}, ${now})
    returning *`;

  const [general] = await db`
    insert into department (name, department_code, organization_id, unit_type, active, sort_order, created_at, updated_at)
    values ('General', 'GENERAL', ${id}, 'DEPARTMENT', true, 0, ${now}, ${now}) returning id`;

  // built-in roles plus the organization roles (Group Admin ... Team Leader)
  await ensureOrganizationRoles(id, db);
  const hours = await defaultHourSet(id, db);
  const [admin] = await db`
    insert into users (login_id, name, full_name, email, phone, position, organization_id, department_id, active_status,
                       available_checking, multi_devices, job_type, default_work_hour_set_id)
    values (${adminId}, ${adminName}, ${adminName}, ${adminEmail}, ${adminPhone}, 'HR Admin', ${id}, ${general.id}, 'Y',
            'N', 'OFF', 'NON_SW', ${hours.id})
    returning id`;
  await setUserRoles(admin.id, ['HR_ADMIN'], db);
  const hrRole = await systemRole(id, 'HR_ADMIN', db);
  if (!hrRole) throw new Error('HR Admin role missing');
  await assign(
    {
      id: admin.id,
      organizationId: id,
      companyRoleId: null,
      roles: ['HR_ADMIN']
    },
    hrRole.id,
    db
  );

  // this year's leave balances
  const year = getCurrentYear();
  for (const type of await leaveTypesFor(id, db)) {
    await db`
      insert into leave_balance (balance_day, year, leave_type_id, user_id)
      values (${await defaultDays(id, type, db)}, ${year}, ${type.id}, ${
        admin.id
      })`;
  }

  await insertAccount(
    {
      userId: adminId,
      orgId: id,
      fullName: adminName,
      email: adminEmail,
      phone: adminPhone,
      phoneCountryCode: '+855',
      deptCode: 'GENERAL',
      deptName: 'General',
      position: 'HR Admin',
      passwordHash: await encode(password),
      enabled: true,
      requestStatus: STATUS_APPROVED,
      mustChangePassword: temporaryPassword
    },
    db
  );
  return company;
}

// ------------------------------------------------------------------ views

async function toCompanyViews(
  p: Principal | null,
  list: OrganizationRecord[],
  db: Db = sql
): Promise<Record<string, unknown>[]> {
  if (!list.length) return [];
  const ids = list.map((o) => o.id);
  const counts = new Map<string, number>();
  for (const r of await db`select organization_id, count(*)::int as n from users where organization_id in ${db(
    ids
  )} group by organization_id`) {
    counts.set(r.organizationId, r.n);
  }
  const admins = new Map<string, Record<string, unknown>[]>();
  const adminRows = await db`
    select a.org_id, a.user_id, a.full_name, a.email, a.enabled, a.request_status
    from auth_account a
    where a.org_id in ${db(ids)}
      and exists (select 1 from users u join user_roles r on r.user_id = u.id
                  where u.login_id = a.user_id and u.organization_id = a.org_id and r.role = 'HR_ADMIN')
    order by a.id`;
  for (const a of adminRows) {
    const l = admins.get(a.orgId) ?? [];
    l.push({
      userId: a.userId,
      fullName: a.fullName,
      email: a.email,
      active: a.enabled && a.requestStatus === STATUS_APPROVED
    });
    admins.set(a.orgId, l);
  }
  const mine = p?.orgId ?? null;
  return list.map((o) => {
    const m: Record<string, unknown> = {
      id: o.id,
      // the platform admin's own company (it cannot be suspended)
      mine: o.id === mine,
      name: o.name,
      code: o.code,
      status: isActiveCompany(o) ? STATUS_ACTIVE : o.status,
      contactEmail: o.contactEmail,
      contactPhone: o.contactPhone,
      address: o.address,
      reason: o.rejectReason,
      createdAt: o.createdAt,
      approvedAt: o.approvedAt,
      employeeCount: counts.get(o.id) ?? 0,
      taxId: o.taxId,
      plan: o.plan,
      employeeLimit: o.employeeLimit,
      trialEndsAt: o.trialEndsAt,
      closedAt: o.closedAt,
      deleteAfter: deleteAfter(o),
      dataDeletedAt: o.dataDeletedAt
    };
    const list = admins.get(o.id) ?? [];
    if (list.length) {
      m.adminId = list[0].userId;
      m.adminName = list[0].fullName;
      m.adminEmail = list[0].email;
    }
    // every HR admin, so the platform admin can choose whose password to reset
    m.admins = list;
    return m;
  });
}

async function toCompanyView(
  p: Principal | null,
  o: OrganizationRecord,
  db: Db = sql
) {
  return (await toCompanyViews(p, [o], db))[0];
}

// ------------------------------------------------------------------ platform

export async function listCompanies(p: Principal, status: string | null) {
  requirePlatformAdmin(p);
  const rows = isBlank(status)
    ? await sql<
        OrganizationRecord[]
      >`select * from organization order by created_at desc nulls last, id`
    : await sql<OrganizationRecord[]>`
        select * from organization where status = ${status!
          .trim()
          .toUpperCase()} order by created_at desc nulls last, id`;
  return toCompanyViews(p, rows);
}

/** One page of companies, newest first; status optional (ACTIVE also matches no status); q: name, code, email. */
export async function searchCompanies(
  p: Principal,
  status: string | null,
  q: string | null,
  page: number,
  size: number
) {
  requirePlatformAdmin(p);
  const s = isBlank(status) ? null : status!.trim().toUpperCase();
  const like = isBlank(q)
    ? null
    : '%' +
      q!
        .trim()
        .toLowerCase()
        .replace(/\\/g, '\\\\')
        .replace(/%/g, '\\%')
        .replace(/_/g, '\\_') +
      '%';
  const pg = Math.max(0, page);
  const sz = Math.max(1, Math.min(size, 100));
  const where = sql`
    where (${s}::text is null
           or (${s}::text = 'ACTIVE' and (o.status is null or o.status = 'ACTIVE'))
           or o.status = ${s}::text)
      and (${like}::text is null
           or lower(o.name) like ${like}::text escape '\\' or lower(o.code) like ${like}::text escape '\\'
           or lower(coalesce(o.contact_email, '')) like ${like}::text escape '\\')`;
  const [{ total }] =
    await sql`select count(*)::int as total from organization o ${where}`;
  const rows = await sql<OrganizationRecord[]>`
    select o.* from organization o ${where} order by o.created_at desc nulls last, o.id limit ${sz} offset ${
      pg * sz
    }`;
  const totalPages = Math.ceil(total / sz);
  const pagination = {
    last: pg >= totalPages - 1,
    first: pg === 0,
    size: sz,
    total_pages: totalPages,
    current_page: pg,
    current_total_elements: rows.length,
    total_elements: total,
    empty: rows.length === 0
  };
  return { content: await toCompanyViews(p, rows), pagination };
}

/** The list fields plus activity figures and the organization structure (no personal HR data). */
export async function companyDetail(p: Principal, orgId: string) {
  requirePlatformAdmin(p);
  const o = await findCompany(orgId);
  const m = await toCompanyView(p, o);
  const since = fmtLocal(nowMs() - 30 * 86_400_000);
  const [act] = await sql`
    select (select count(*)::int from users u where u.organization_id = ${o.id}
              and (u.active_status is null or u.active_status <> 'N')) as active_employees,
           (select count(*)::int from auth_account a where a.org_id = ${o.id} and a.last_login_at >= ${since}) as active_users,
           (select max(a.last_login_at) from auth_account a where a.org_id = ${o.id}) as last_activity`;
  m.activeEmployeeCount = act.activeEmployees;
  m.activeUsers30d = act.activeUsers;
  m.lastActivityAt = act.lastActivity ?? null;
  m.units = await orgUnits(o.id);
  return m;
}

/** The company's units as a flat list (parentId links them), with head name and head count. */
async function orgUnits(orgId: string) {
  const rows = await sql`
    select d.id, d.parent_id, d.department_code, d.name, d.unit_type, d.active,
           (select h.full_name from users h where h.id = d.head_user_id and h.organization_id = ${orgId}) as head_name,
           (select count(*)::int from users u where u.department_id = d.id and u.organization_id = ${orgId}
              and (u.active_status is null or u.active_status <> 'N')) as headcount
    from department d where d.organization_id = ${orgId}
    order by d.sort_order asc nulls last, d.name asc`;
  return rows.map((d) => ({
    id: d.id,
    parentId: d.parentId ?? null,
    code: d.departmentCode,
    name: d.name,
    type: d.unitType ?? 'DEPARTMENT',
    active: d.active == null || d.active,
    headName: d.headName ?? null,
    headcount: d.headcount
  }));
}

function text(body: Record<string, unknown>, key: string): string | null {
  const v = body[key];
  return v == null ? null : typeof v === 'string' ? v : String(v);
}

const blankToNull = (s: string | null) => (isBlank(s) ? null : s!.trim());

function editable(o: OrganizationRecord): Record<string, string | null> {
  return {
    name: blankToNull(o.name),
    code: blankToNull(o.code),
    contactEmail: blankToNull(o.contactEmail),
    contactPhone: blankToNull(o.contactPhone),
    address: blankToNull(o.address)
  };
}

/** Platform admin edits a company's name, code or contact details. */
export async function updateCompany(
  p: Principal,
  orgId: string,
  body: Record<string, unknown>
) {
  requirePlatformAdmin(p);
  return sql.begin(async (tx) => {
    const company = await findCompany(orgId, tx);
    const before = editable(company);
    const name = text(body, 'name');
    if (name != null) {
      if (name.trim() === '') throw badRequest('Company name is required.');
      if (name.length > 120) throw badRequest('Company name is too long.');
      company.name = name.trim();
    }
    const code = text(body, 'code');
    if (
      code != null &&
      code.trim().toLowerCase() !== nvl(company.code, '').toLowerCase()
    ) {
      const c = code.trim().toUpperCase();
      if (!/^[A-Z0-9-]{4,40}$/.test(c))
        throw badRequest('Company code must be 4-40 letters, numbers or -.');
      const [taken] =
        await tx`select 1 from organization where upper(code) = upper(${c}) limit 1`;
      if (taken) throw conflict('This company code is already used.');
      company.code = c;
    }
    if ('contactEmail' in body) {
      const e = text(body, 'contactEmail');
      company.contactEmail = isBlank(e) ? null : normalizeEmail(e);
    }
    if ('contactPhone' in body)
      company.contactPhone = trim(text(body, 'contactPhone'));
    if ('address' in body) company.address = trim(text(body, 'address'));
    await tx`
      update organization set name = ${company.name}, code = ${company.code}, contact_email = ${company.contactEmail},
             contact_phone = ${company.contactPhone}, address = ${company.address}
      where id = ${company.id}`;
    const after = editable(company);
    const changes: string[] = [];
    for (const k of Object.keys(before)) {
      if (before[k] !== after[k])
        changes.push(
          k + ': ' + nvl(before[k], '-') + ' -> ' + nvl(after[k], '-')
        );
    }
    if (changes.length)
      await activity.record(
        p,
        company.id,
        activity.EDIT,
        null,
        null,
        changes.join('; '),
        tx
      );
    return toCompanyView(p, company, tx);
  });
}

/** Sets status (and the given columns), records the action and emails the company contact after commit. */
async function changeStatus(
  p: Principal,
  company: OrganizationRecord,
  set: Partial<
    Record<
      | 'status'
      | 'approvedAt'
      | 'rejectReason'
      | 'closedAt'
      | 'plan'
      | 'trialEndsAt'
      | 'employeeLimit',
      unknown
    >
  >,
  act: { action: string; reason: string | null; detail: string | null },
  mail: { subject: string; body: string } | null
) {
  const view = await sql.begin(async (tx) => {
    await tx`update organization set ${tx(
      set as Record<string, unknown>,
      ...(Object.keys(set) as never[])
    )} where id = ${company.id}`;
    Object.assign(company, set);
    await activity.record(
      p,
      company.id,
      act.action,
      null,
      act.reason,
      act.detail,
      tx
    );
    return toCompanyView(p, company, tx);
  });
  if (mail) await mailCompanyAdmins(company, mail.subject, mail.body);
  return view;
}

export async function approveCompany(p: Principal, orgId: string) {
  requirePlatformAdmin(p);
  const company = await findCompany(orgId);
  if (company.status !== STATUS_PENDING && company.status !== STATUS_REJECTED) {
    throw badRequest('Only pending or rejected companies can be approved.');
  }
  const set: Record<string, unknown> = {
    status: STATUS_ACTIVE,
    approvedAt: nowLocal(),
    rejectReason: null
  };
  if (company.plan == null) {
    // the free trial starts when the company can start using E-HRMS
    set.plan = 'TRIAL';
    set.trialEndsAt = plusDaysDate(todayLocal(), planConfig.trialDays);
    set.employeeLimit = planConfig.trialEmployeeLimit;
  }
  return changeStatus(
    p,
    company,
    set,
    { action: activity.APPROVE, reason: null, detail: null },
    {
      subject: 'Your company is approved on E-HRMS',
      body:
        'Good news: ' +
        company.name +
        ' has been approved.\n\n' +
        'You can now sign in to E-HRMS with your ID and password.\n' +
        'Share this company code with your employees so they can sign up: ' +
        company.code +
        '\n'
    }
  );
}

export async function rejectCompany(
  p: Principal,
  orgId: string,
  reason: string | null
) {
  requirePlatformAdmin(p);
  const company = await findCompany(orgId);
  if (company.status !== STATUS_PENDING) {
    throw badRequest(
      'Only pending companies can be rejected. Suspend an active company instead.'
    );
  }
  requireReason(reason);
  return changeStatus(
    p,
    company,
    { status: STATUS_REJECTED, rejectReason: trim(reason) },
    { action: activity.REJECT, reason, detail: null },
    {
      subject: 'Your E-HRMS company registration',
      body:
        'Your registration for ' +
        company.name +
        ' was not approved.' +
        (isBlank(reason) ? '' : '\nReason: ' + reason!.trim()) +
        '\n'
    }
  );
}

/** Blocks every sign-in and API call of the company until reactivated. */
export async function suspendCompany(
  p: Principal,
  orgId: string,
  reason: string | null
) {
  requirePlatformAdmin(p);
  const company = await findCompany(orgId);
  if (company.id === hrOrgId(p))
    throw badRequest('You cannot suspend your own company.');
  if (!isActiveCompany(company))
    throw badRequest('Only active companies can be suspended.');
  requireReason(reason);
  return changeStatus(
    p,
    company,
    { status: STATUS_SUSPENDED, rejectReason: trim(reason) },
    { action: activity.SUSPEND, reason, detail: null },
    {
      subject: 'Your E-HRMS access is suspended',
      body:
        'E-HRMS access for ' +
        company.name +
        ' has been suspended.' +
        (isBlank(reason) ? '' : '\nReason: ' + reason!.trim()) +
        '\nContact support for help.\n'
    }
  );
}

export async function reactivateCompany(p: Principal, orgId: string) {
  requirePlatformAdmin(p);
  const company = await findCompany(orgId);
  if (company.status !== STATUS_SUSPENDED)
    throw badRequest('Only suspended companies can be reactivated.');
  return changeStatus(
    p,
    company,
    { status: STATUS_ACTIVE, rejectReason: null },
    { action: activity.REACTIVATE, reason: null, detail: null },
    {
      subject: 'Your E-HRMS access is restored',
      body:
        'E-HRMS access for ' +
        company.name +
        ' has been restored. You can sign in again.\n'
    }
  );
}

function planText(o: OrganizationRecord): string {
  return (
    nvl(o.plan, 'none') +
    ', limit ' +
    (o.employeeLimit == null ? 'none' : o.employeeLimit) +
    (o.trialEndsAt == null ? '' : ', trial until ' + o.trialEndsAt)
  );
}

/** Plan name, employee limit (null = none) and, for a trial, its last day; recorded with old and new values. */
export async function updatePlan(
  p: Principal,
  orgId: string,
  body: Record<string, unknown>
) {
  requirePlatformAdmin(p);
  const company = await findCompany(orgId);
  const plan = nvl(text(body, 'plan'), '').trim().toUpperCase();
  if (!PLANS.includes(plan))
    throw badRequest('Choose a plan: ' + PLANS.join(', ') + '.');
  let limit: number | null = null;
  const rawLimit = text(body, 'employeeLimit');
  if (!isBlank(rawLimit)) {
    const t = rawLimit!.trim();
    if (!/^[+-]?\d+$/.test(t) || Math.abs(Number(t)) > 2147483647)
      throw badRequest('The employee limit must be a whole number.');
    limit = Number(t);
    if (limit < 1) throw badRequest('The employee limit must be at least 1.');
  }
  let trialEnd: string | null = null;
  if (plan === 'TRIAL') {
    const raw = text(body, 'trialEndsAt');
    if (isBlank(raw)) throw badRequest('Give the last day of the trial.');
    const d = raw!.trim().substring(0, 10);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
      Number.isNaN(localMs(d)) ||
      fmtLocal(localMs(d)).substring(0, 10) !== d
    ) {
      throw badRequest('The trial end date is not valid.');
    }
    trialEnd = d;
  }
  const before = planText(company);
  const after = planText({
    ...company,
    plan,
    employeeLimit: limit,
    trialEndsAt: trialEnd
  });
  await sql.begin(async (tx) => {
    await tx`update organization set plan = ${plan}, employee_limit = ${limit}, trial_ends_at = ${trialEnd} where id = ${company.id}`;
    if (before !== after) {
      await activity.record(
        p,
        company.id,
        activity.PLAN,
        null,
        trim(text(body, 'reason')),
        'plan: ' + before + ' -> ' + after,
        tx
      );
    }
  });
  return companyDetail(p, orgId);
}

/** Closes a company: nobody can sign in; data kept for the retention period, then anonymised. */
export async function closeCompany(
  p: Principal,
  orgId: string,
  reason: string | null
) {
  requirePlatformAdmin(p);
  const company = await findCompany(orgId);
  if (company.id === hrOrgId(p))
    throw badRequest('You cannot close your own company.');
  if (!isActiveCompany(company) && company.status !== STATUS_SUSPENDED) {
    throw badRequest('Only active or suspended companies can be closed.');
  }
  requireReason(reason);
  const closedAt = nowLocal();
  const keptUntil = deleteAfter({ closedAt });
  return changeStatus(
    p,
    company,
    { status: STATUS_CLOSED, closedAt, rejectReason: trim(reason) },
    { action: activity.CLOSE, reason, detail: 'data kept until ' + keptUntil },
    {
      subject: 'Your E-HRMS account is closed',
      body:
        'The E-HRMS account of ' +
        company.name +
        ' has been closed, and nobody can sign in any more.\n' +
        'Reason: ' +
        reason!.trim() +
        '\n\n' +
        'Your data is kept until ' +
        keptUntil +
        '. Until then you can ask E-HRMS support for a copy ' +
        'of it, or to reopen the account. After that date, the personal data of your employees is deleted.\n'
    }
  );
}

/** Reopens a closed company while its data is still kept. */
export async function reopenCompany(p: Principal, orgId: string) {
  requirePlatformAdmin(p);
  const company = await findCompany(orgId);
  if (company.status !== STATUS_CLOSED)
    throw badRequest('Only closed companies can be reopened.');
  if (company.dataDeletedAt != null) {
    throw badRequest(
      "This company's personal data has already been deleted, so it cannot be reopened."
    );
  }
  return changeStatus(
    p,
    company,
    { status: STATUS_ACTIVE, closedAt: null, rejectReason: null },
    { action: activity.REOPEN, reason: null, detail: null },
    {
      subject: 'Your E-HRMS account is open again',
      body:
        'The E-HRMS account of ' +
        company.name +
        ' is open again. You can sign in as before.\n'
    }
  );
}

/** Counts for the platform dashboard cards, active users and sign-ups per week (12 weeks, oldest first). */
export async function companyStats(p: Principal) {
  requirePlatformAdmin(p);
  const [c] = await sql`
    select count(*) filter (where status is null or status = 'ACTIVE')::int as active,
           count(*) filter (where status = 'PENDING')::int as pending,
           count(*) filter (where status = 'SUSPENDED')::int as suspended,
           count(*) filter (where status = 'REJECTED')::int as rejected,
           count(*) filter (where status = 'CLOSED')::int as closed
    from organization`;
  const [{ employees }] =
    await sql`select count(*)::int as employees from users`;
  const now = nowMs();
  const [{ activeUsers }] = await sql`
    select count(*)::int as active_users from auth_account where last_login_at >= ${fmtLocal(
      now - 30 * 86_400_000
    )}`;
  const today = todayLocal();
  const dow = new Date(localMs(today)).getUTCDay(); // 0 = Sunday
  const thisWeek = plusDaysDate(today, -((dow + 6) % 7));
  const first = plusDaysDate(thisWeek, -77);
  const perWeek = new Array(12).fill(0);
  for (const o of await sql`select created_at from organization where created_at >= ${
    first + 'T00:00:00'
  }`) {
    if (o.createdAt == null) continue;
    const i = Math.floor(
      (localMs(o.createdAt.substring(0, 10)) - localMs(first)) /
        (7 * 86_400_000)
    );
    if (i >= 0 && i < 12) perWeek[i]++;
  }
  return {
    active: c.active,
    pending: c.pending,
    suspended: c.suspended,
    rejected: c.rejected,
    closed: c.closed,
    employees,
    activeUsers30d: activeUsers,
    signupsByWeek: perWeek.map((count, i) => ({
      weekStart: plusDaysDate(first, i * 7),
      count
    }))
  };
}

// ------------------------------------------------------------------ HR's company

/** The signed-in user's company, including the code HR shares with employees. */
export async function myCompany(p: Principal) {
  const orgId = hrOrgId(p);
  const [company] = await sql<
    OrganizationRecord[]
  >`select * from organization where id = ${orgId}`;
  if (!company) throw notFound('Company not found.');
  const [{ n }] = await sql`
    select count(*)::int as n from users where organization_id = ${orgId} and (active_status is null or active_status <> 'N')`;
  return {
    id: company.id,
    name: company.name,
    code: company.code,
    status: isActiveCompany(company) ? STATUS_ACTIVE : company.status,
    plan: company.plan,
    employeeLimit: company.employeeLimit,
    trialEndsAt: company.trialEndsAt,
    activeEmployeeCount: n
  };
}

/** Gives companies created before company sign-up a code and ACTIVE status. Returns how many changed. */
export async function backfillExistingCompanies(): Promise<number> {
  const rows =
    await sql`select id, name, status, code from organization where status is null or code is null or btrim(code) = ''`;
  for (const o of rows) {
    const code = isBlank(o.code)
      ? await newCompanyCode(nvl(o.name, o.id))
      : o.code;
    await sql`update organization set status = coalesce(status, ${STATUS_ACTIVE}), code = ${code} where id = ${o.id}`;
  }
  return rows.length;
}

// ------------------------------------------------------------------ helpers

async function notifyPlatformAdmins(
  company: OrganizationRecord,
  adminName: string
) {
  for (const pa of await findByPlatformAdminTrue()) {
    if (isBlank(pa.email)) continue;
    try {
      await sendEmail(
        pa.email,
        'New company registration: ' + company.name,
        'A new company is waiting for approval on E-HRMS.\n\n' +
          'Company: ' +
          company.name +
          '\n' +
          'Admin: ' +
          adminName +
          ' <' +
          company.contactEmail +
          '>\n\n' +
          'Review it in E-HRMS under Organizations.\n'
      );
    } catch (e) {
      console.warn(
        `[platform] Could not notify platform admin ${
          pa.userId
        } about company ${company.id}: ${(e as Error)?.message}`
      );
    }
  }
}

async function mailCompanyAdmins(
  company: OrganizationRecord,
  subject: string,
  body: string
) {
  if (isBlank(company.contactEmail)) return;
  try {
    await sendEmail(company.contactEmail!.toLowerCase(), subject, body);
  } catch (e) {
    console.warn(
      `[platform] Could not email company ${company.id}: ${(e as Error)
        ?.message}`
    );
  }
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

async function newOrganizationId(db: Db = sql): Promise<string> {
  for (;;) {
    let id = 'ORG_';
    for (let i = 0; i < 8; i++) id += ALPHABET[randomInt(ALPHABET.length)];
    const [taken] = await db`select 1 from organization where id = ${id}`;
    if (!taken) return id;
  }
}

/** e.g. "Kosign Co., Ltd." -> KOSIGN-4821 */
export async function newCompanyCode(
  name: string,
  db: Db = sql
): Promise<string> {
  const letters = name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prefix =
    letters === '' ? 'CO' : letters.substring(0, Math.min(6, letters.length));
  for (;;) {
    const code = prefix + '-' + (1000 + randomInt(9000));
    const [taken] =
      await db`select 1 from organization where upper(code) = upper(${code}) limit 1`;
    if (!taken) return code;
  }
}
