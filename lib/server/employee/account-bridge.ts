import 'server-only';
import type { Db } from '../db';
import type { Principal } from '../auth';
import type { UserRow } from '../core/user-model';
import * as accountAdmin from '../account/account-admin-service';

/**
 * The one place the employee and summary modules call the auth module's AccountAdminService
 * (lib/server/account/account-admin-service.ts, written by the auth agent). If its signatures differ from
 * what is assumed here, only this file needs to change.
 */

/** Login status per lower-case login id: NO_PASSWORD, PENDING, ACTIVE, MUST_CHANGE_PASSWORD, LOCKED, DISABLED. */
export async function loginStatuses(
  orgId: string,
  db?: Db
): Promise<Map<string, string>> {
  const r: unknown = await accountAdmin.loginStatuses(orgId, db);
  if (r instanceof Map) return r as Map<string, string>;
  return new Map(Object.entries((r ?? {}) as Record<string, string>));
}

/**
 * {userId, emailSent, temporaryPassword}: creates or re-enables the login and emails a temporary password.
 * With `db` (a transaction) the login is written in it and `mail` must be awaited after commit.
 */
export async function createLoginForEmployee(
  user: UserRow,
  db?: Db
): Promise<{ result: Record<string, unknown>; mail: () => Promise<void> }> {
  const r = await accountAdmin.createLoginForEmployee(user, db);
  const { mail, ...result } = r;
  return { result, mail: mail ?? (async () => {}) };
}

/** Keeps the login account in step with the employee record (enabled follows active status). */
export async function syncAccountProfile(
  user: UserRow,
  previousUserId: string | null,
  db?: Db
): Promise<void> {
  await accountAdmin.syncAccountProfile(user, previousUserId, db);
}

/** Creates a login account (no password, approved) for every employee of my company that has none. */
export async function provisionMissingAccountsForMyCompany(
  p: Principal
): Promise<number> {
  return accountAdmin.provisionMissingAccountsForMyCompany(p);
}

/** Employee deletes their own sign-in after confirming the emailed code (ApiError with Java's status/message). */
export async function deleteOwnAuth(
  p: Principal,
  userId: string,
  orgId: string | null,
  code: string | null
): Promise<void> {
  await accountAdmin.deleteOwnAuth(p, userId, orgId, code);
}

/** {pendingSignups, lockedAccounts} for HR admins. */
export async function accountCounts(
  p: Principal
): Promise<Record<string, number>> {
  return accountAdmin.accountCounts(p);
}
