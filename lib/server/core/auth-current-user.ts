import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { forbidden, unauthorized } from '../http';

/**
 * Port of auth/service/AuthCurrentUser: who is signed in and whether they are an HR or platform admin.
 * In Next.js the principal is the `user` that route() passes to the handler (null for route.public).
 */

/** The signed-in principal, if any (Java: Optional<Auth>). */
export const currentPrincipal = (
  p: Principal | null | undefined
): Principal | null => p ?? null;

/**
 * The signed-in user's auth_account row (secrets left out), or null. Columns: id, userId (login id),
 * orgId, fullName, email, phone, phoneCountryCode, position, profilePhoto, deptCode, deptName, empNo,
 * enabled, locked, failedCount, requestStatus, platformAdmin, mustChangePassword, lastLoginAt,
 * createdAt, updatedAt.
 */
export async function currentAccount(
  p: Principal | null | undefined,
  db: Db = sql
) {
  if (!p) return null;
  const [a] = await db`
    select id, user_id, org_id, full_name, email, phone, phone_country_code, position, profile_photo, dept_code,
           dept_name, emp_no, enabled, locked, failed_count, request_status, platform_admin, must_change_password,
           last_login_at, created_at, updated_at
    from auth_account where user_id = ${p.loginId} and org_id = ${p.orgId}`;
  return a ?? null;
}

/** Company of the signed-in user (HR actions are always limited to it); 401 "Sign in first." without one. */
export function hrOrgId(p: Principal | null | undefined): string {
  const org = p?.orgId?.trim();
  if (!org) throw unauthorized('Sign in first.');
  return org;
}

/** True when the signed-in user is a platform super-admin (auth_account.platform_admin). */
export const isPlatformAdmin = (p: Principal | null | undefined): boolean =>
  !!p?.platformAdmin;

/** True when the signed-in user's employee row has HR_ADMIN (read fresh from user_roles). */
export async function isHrAdmin(
  p: Principal | null | undefined,
  db: Db = sql
): Promise<boolean> {
  if (!p) return false;
  const [r] = await db`
    select 1 from users u join user_roles r on r.user_id = u.id
    where u.login_id = ${p.loginId} and u.organization_id = ${p.orgId} and r.role = 'HR_ADMIN' limit 1`;
  return !!r;
}

/** 401 without a session, 403 "Only HR admins can do this." for anyone but an HR admin. */
export async function requireHrAdmin(
  p: Principal | null | undefined,
  db: Db = sql
): Promise<void> {
  if (!p) throw unauthorized('Sign in first.');
  if (!(await isHrAdmin(p, db))) throw forbidden('Only HR admins can do this.');
}
