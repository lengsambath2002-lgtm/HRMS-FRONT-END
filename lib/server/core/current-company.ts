import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { forbidden, notFound } from '../http';
import {
  loadOrganization,
  type OrganizationRow,
  type UserRow
} from './user-model';
import {
  findUserById,
  findUserByLoginId,
  listCompanyUsers,
  loadCurrentUser
} from './user-service';

/**
 * Port of common/tenant/CurrentCompany: the signed-in user's company. Every query on company data is
 * limited to id(p); company ids from URLs or bodies are never trusted. Another company's row is a 404.
 */

/** The signed-in user's company id (Principal.orgId comes from the verified token + loadPrincipal). */
export function id(p: Principal): string {
  if (!p.orgId) throw forbidden('Your account has no company.');
  return p.orgId;
}

/** The signed-in employee (users row). */
export const user = (p: Principal): Promise<UserRow> => loadCurrentUser(p);

/** The signed-in user's organization row (403 "Your account has no company." when missing). */
export async function organization(
  p: Principal,
  db: Db = sql
): Promise<OrganizationRow> {
  const org = await loadOrganization(id(p), db);
  if (!org) throw forbidden('Your account has no company.');
  return org;
}

/** Employee with this id in the signed-in user's company, or 404 "Employee not found.". */
export async function ownUser(
  p: Principal,
  userId: number,
  db: Db = sql
): Promise<UserRow> {
  const u = userId == null ? null : await findUserById(id(p), userId, db);
  if (!u) throw notFound('Employee not found.');
  return u;
}

/** Employee with this login id in the signed-in user's company, or null. */
export const ownUserByLoginId = (
  p: Principal,
  loginId: string,
  db: Db = sql
): Promise<UserRow | null> => findUserByLoginId(id(p), loginId, db);

/** All employees of the signed-in user's company, newest first (any active status). */
export const ownUsers = (p: Principal, db: Db = sql): Promise<UserRow[]> =>
  listCompanyUsers(id(p), db);

/** True when the user (anything with organizationId) belongs to the signed-in user's company. */
export function owns(
  p: Principal,
  other: { organizationId: string | null } | null | undefined
): boolean {
  return (
    !!other && other.organizationId != null && other.organizationId === id(p)
  );
}

/** Returns `other` when ours, else 404 "Not found." (never "forbidden", so ids of other companies stay hidden). */
export function requireOwn<T extends { organizationId: string | null }>(
  p: Principal,
  other: T | null | undefined
): T {
  if (!owns(p, other)) throw notFound('Not found.');
  return other!;
}

/** Throws 404 "Not found." unless every user belongs to the signed-in user's company. */
export function requireAllOwn<T extends { organizationId: string | null }>(
  p: Principal,
  users: T[]
): T[] {
  for (const u of users) if (!owns(p, u)) throw notFound('Not found.');
  return users;
}

/** Keeps only the users of the signed-in user's company. */
export function filterOwn<T extends { organizationId: string | null }>(
  p: Principal,
  users: (T | null | undefined)[]
): T[] {
  return users.filter((u): u is T => owns(p, u));
}

/** Whether this user id is an employee of the signed-in user's company. */
export async function ownsUserId(
  p: Principal,
  userId: number | null | undefined,
  db: Db = sql
): Promise<boolean> {
  if (userId == null) return false;
  const [r] =
    await db`select 1 from users where id = ${userId} and organization_id = ${id(
      p
    )}`;
  return !!r;
}
