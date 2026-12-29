import 'server-only';
import { sql, type Db } from '../db';
import { nowLocal } from '../time';

/** auth_account (AuthAccount entity) and the AuthAccountRepository queries. */

export const STATUS_PENDING = 'N';
export const STATUS_APPROVED = 'Y';
export const STATUS_REMOVED = 'R';

export interface AuthAccountRow {
  id: number;
  userId: string;
  orgId: string;
  email: string | null;
  fullName: string | null;
  phone: string | null;
  phoneCountryCode: string | null;
  deptCode: string | null;
  deptName: string | null;
  position: string | null;
  empNo: string | null;
  profilePhoto: string | null;
  passwordHash: string | null;
  mustChangePassword: boolean;
  failedCount: number;
  locked: boolean;
  enabled: boolean;
  requestStatus: string;
  passwordChangeAllowedUntil: string | null;
  secondStepUntil: string | null;
  totpSecret: string | null;
  totpPendingSecret: string | null;
  totpLastStep: number | null;
  lastLoginAt: string | null;
  platformAdmin: boolean | null;
  createdAt: string;
  updatedAt: string | null;
}

export const hasAuthenticator = (a: Pick<AuthAccountRow, 'totpSecret'>) =>
  a.totpSecret != null && a.totpSecret.trim() !== '';
export const isPlatformAdminAccount = (
  a: Pick<AuthAccountRow, 'platformAdmin'>
) => a.platformAdmin === true;

export async function findByUserIdAndOrgId(
  userId: string | null,
  orgId: string | null,
  db: Db = sql
) {
  if (userId == null || orgId == null) return null;
  const [a] = await db<
    AuthAccountRow[]
  >`select * from auth_account where user_id = ${userId} and org_id = ${orgId}`;
  return a ?? null;
}

export function findByUserIdIgnoreCase(userId: string, db: Db = sql) {
  return db<
    AuthAccountRow[]
  >`select * from auth_account where upper(user_id) = upper(${userId}) order by id`;
}

export function findByEmailIgnoreCase(email: string, db: Db = sql) {
  return db<
    AuthAccountRow[]
  >`select * from auth_account where upper(email) = upper(${email}) order by id`;
}

export function findByEmailIgnoreCaseAndOrgId(
  email: string,
  orgId: string,
  db: Db = sql
) {
  return db<AuthAccountRow[]>`
    select * from auth_account where upper(email) = upper(${email}) and org_id = ${orgId} order by id`;
}

export function findByPlatformAdminTrue(db: Db = sql) {
  return db<
    AuthAccountRow[]
  >`select * from auth_account where platform_admin = true order by id`;
}

export function findByOrgId(orgId: string, db: Db = sql) {
  return db<
    AuthAccountRow[]
  >`select * from auth_account where org_id = ${orgId} order by id`;
}

/** Fields of an update; keys are AuthAccountRow names (camelCase, turned into columns by the driver). */
export type AccountChanges = Partial<
  Omit<AuthAccountRow, 'id' | 'createdAt' | 'updatedAt'>
>;

/** accountRepository.save on an existing row: only the given fields change; updated_at is set (@PreUpdate). */
export async function updateAccount(
  id: number,
  changes: AccountChanges,
  db: Db = sql
): Promise<void> {
  const row: Record<string, unknown> = { ...changes, updatedAt: nowLocal() };
  await db`update auth_account set ${db(
    row,
    ...(Object.keys(row) as never[])
  )} where id = ${id}`;
}

/** accountRepository.save on a new row (@PrePersist: created_at = updated_at = now). */
export async function insertAccount(
  a: AccountChanges & Pick<AuthAccountRow, 'userId' | 'orgId'>,
  db: Db = sql
): Promise<AuthAccountRow> {
  const now = nowLocal();
  const row: Record<string, unknown> = {
    mustChangePassword: false,
    failedCount: 0,
    locked: false,
    enabled: false,
    requestStatus: STATUS_PENDING,
    platformAdmin: false,
    ...a,
    createdAt: now,
    updatedAt: now
  };
  const [r] = await db<AuthAccountRow[]>`insert into auth_account ${db(
    row,
    ...(Object.keys(row) as never[])
  )} returning *`;
  return r;
}

export async function deleteAccount(id: number, db: Db = sql): Promise<void> {
  await db`delete from auth_account where id = ${id}`;
}

/** OtpTokenRepository.invalidateAll */
export async function invalidateAllOtps(
  userId: string,
  orgId: string,
  db: Db = sql
): Promise<void> {
  await db`update auth_otp set used = true where user_id = ${userId} and org_id = ${orgId} and used = false`;
}

/** Organization name by id (the many `organizationRepository.findById(..).map(getName)` lookups). */
export async function companyNames(
  orgIds: string[],
  db: Db = sql
): Promise<Map<string, string | null>> {
  const ids = Array.from(new Set(orgIds.filter(Boolean)));
  const m = new Map<string, string | null>();
  if (!ids.length) return m;
  const rows = await db`select id, name from organization where id in ${db(
    ids
  )}`;
  for (const r of rows) m.set(r.id, r.name);
  return m;
}
