import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest, forbidden, notFound, unauthorized } from '../http';
import {
  type AuthAccountRow,
  STATUS_APPROVED,
  companyNames,
  findByPlatformAdminTrue,
  findByUserIdAndOrgId,
  findByUserIdIgnoreCase,
  isPlatformAdminAccount,
  updateAccount
} from '../account/auth-account-repo';
import * as activity from './platform-activity-service';

/**
 * Port of platform/service/PlatformAdminService: platform admins are a flag on the login account, managed
 * by other platform admins. The first one is created on the first-run setup page.
 */

async function requirePlatformAdmin(
  p: Principal | null
): Promise<AuthAccountRow> {
  const me = p ? await findByUserIdAndOrgId(p.loginId, p.orgId) : null;
  if (!me) throw unauthorized('Sign in first.');
  if (!isPlatformAdminAccount(me))
    throw forbidden('Only platform admins can do this.');
  return me;
}

async function find(
  orgId: string | null,
  userId: string | null
): Promise<AuthAccountRow> {
  if (
    orgId == null ||
    orgId.trim() === '' ||
    userId == null ||
    userId.trim() === ''
  ) {
    throw badRequest('Choose a company and enter the login ID.');
  }
  const a =
    (await findByUserIdAndOrgId(userId.trim(), orgId.trim())) ??
    (await findByUserIdIgnoreCase(userId.trim())).find(
      (x) => x.orgId === orgId.trim()
    ) ??
    null;
  if (!a) throw notFound('No account with this login ID in that company.');
  return a;
}

function view(
  a: AuthAccountRow,
  me: AuthAccountRow,
  names: Map<string, string | null>
): Record<string, unknown> {
  return {
    userId: a.userId,
    orgId: a.orgId,
    companyName: names.get(a.orgId) ?? null,
    fullName: a.fullName,
    email: a.email,
    lastLoginAt: a.lastLoginAt,
    me: a.userId === me.userId && a.orgId === me.orgId
  };
}

export async function list(p: Principal) {
  const me = await requirePlatformAdmin(p);
  const admins = await findByPlatformAdminTrue();
  const names = await companyNames(admins.map((a) => a.orgId));
  return admins.map((a) => view(a, me, names));
}

/** One platform admin account per person: named, with its own email that no other platform admin uses. */
async function requireNamedPerson(account: AuthAccountRow) {
  if (account.fullName == null || account.fullName.trim() === '') {
    throw badRequest(
      'This account has no name. Platform admins must be named people.'
    );
  }
  const email = account.email;
  if (email == null || email.trim() === '') {
    throw badRequest(
      'This account has no email address. Platform admins need their own email for the sign-in code.'
    );
  }
  const shared = (await findByPlatformAdminTrue()).some(
    (a) => email.trim().toLowerCase() === (a.email ?? '').trim().toLowerCase()
  );
  if (shared)
    throw badRequest(
      'Another platform admin already uses this email. Each platform admin needs their own email.'
    );
}

export async function grant(
  p: Principal,
  orgId: string | null,
  userId: string | null
) {
  const me = await requirePlatformAdmin(p);
  const account = await find(orgId, userId);
  if (account.requestStatus !== STATUS_APPROVED || !account.enabled)
    throw badRequest('This account is not active.');
  const [company] =
    await sql`select status from organization where id = ${account.orgId}`;
  if (!company) throw notFound('Company not found.');
  if (company.status != null && company.status !== 'ACTIVE')
    throw badRequest("The account's company is not active.");
  if (!isPlatformAdminAccount(account)) {
    await requireNamedPerson(account);
    await sql.begin(async (tx) => {
      await updateAccount(account.id, { platformAdmin: true }, tx);
      await activity.record(
        p,
        account.orgId,
        activity.ADMIN_GRANT,
        account.userId,
        null,
        null,
        tx
      );
    });
    account.platformAdmin = true;
    console.info(
      `[platform] Platform admin granted to ${account.userId} (${account.orgId}) by ${me.userId}`
    );
  }
  return view(account, me, await companyNames([account.orgId]));
}

/** Who a login ID belongs to, so the platform admin can check before granting the role. */
export async function lookup(
  p: Principal,
  orgId: string | null,
  userId: string | null
) {
  const me = await requirePlatformAdmin(p);
  const a = await find(orgId, userId);
  const m = view(a, me, await companyNames([a.orgId]));
  m.active = a.requestStatus === STATUS_APPROVED && a.enabled;
  m.platformAdmin = isPlatformAdminAccount(a);
  return m;
}

export async function revoke(
  p: Principal,
  orgId: string,
  userId: string
): Promise<void> {
  const me = await requirePlatformAdmin(p);
  const account = await find(orgId, userId);
  if (!isPlatformAdminAccount(account)) return;
  if ((await findByPlatformAdminTrue()).length <= 1)
    throw badRequest('Keep at least one platform admin.');
  await sql.begin(async (tx) => {
    await updateAccount(account.id, { platformAdmin: false }, tx);
    await activity.record(
      p,
      account.orgId,
      activity.ADMIN_REVOKE,
      account.userId,
      null,
      null,
      tx
    );
  });
  console.info(
    `[platform] Platform admin removed from ${account.userId} (${account.orgId}) by ${me.userId}`
  );
}
