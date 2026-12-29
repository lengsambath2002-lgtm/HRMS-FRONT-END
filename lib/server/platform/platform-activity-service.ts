import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { forbidden } from '../http';
import { nowLocal } from '../time';

/**
 * Port of platform/service/PlatformActivityService: the record of what platform admins did to companies.
 * Pass the caller's `tx` so an action and its record are saved together, as in Java.
 */
export const APPROVE = 'APPROVE';
export const REJECT = 'REJECT';
export const SUSPEND = 'SUSPEND';
export const REACTIVATE = 'REACTIVATE';
export const EDIT = 'EDIT';
export const RESET_PASSWORD = 'RESET_PASSWORD';
export const ADMIN_GRANT = 'ADMIN_GRANT';
export const ADMIN_REVOKE = 'ADMIN_REVOKE';
export const PLAN = 'PLAN';
export const CLOSE = 'CLOSE';
export const REOPEN = 'REOPEN';
export const EXPORT = 'EXPORT';
export const DATA_DELETED = 'DATA_DELETED';

function cut(s: string | null | undefined, max: number): string | null {
  if (s == null || s.trim() === '') return null;
  const t = s.trim();
  return t.length > max ? t.substring(0, max) : t;
}

/** Saves one action. The actor is the signed-in account (null for the system, e.g. the retention job). */
export async function record(
  p: Principal | null,
  orgId: string,
  action: string,
  targetUserId: string | null,
  reason: string | null,
  detail: string | null,
  db: Db = sql
): Promise<void> {
  let actorUserId: string | null = null;
  let actorOrgId: string | null = null;
  let actorName: string | null = null;
  if (p) {
    const [me] =
      await db`select user_id, org_id, full_name from auth_account where user_id = ${p.loginId} and org_id = ${p.orgId}`;
    if (me) {
      actorUserId = me.userId;
      actorOrgId = me.orgId;
      actorName = me.fullName;
    }
  }
  await db`
    insert into platform_activity (org_id, action, actor_user_id, actor_org_id, actor_name, target_user_id, reason, detail, created_at)
    values (${orgId}, ${action}, ${actorUserId}, ${actorOrgId}, ${actorName}, ${targetUserId},
            ${cut(reason, 1000)}, ${cut(detail, 2000)}, ${nowLocal()})`;
}

/** Latest actions on one company, or on every company when orgId is blank (platform admins only). */
export async function list(p: Principal, orgId: string | null, limit: number) {
  if (!p.platformAdmin) throw forbidden('Only platform admins can do this.');
  const n = Math.max(1, Math.min(limit, 500));
  const one = orgId != null && orgId.trim() !== '';
  const rows = await sql`
    select a.*, o.name as company_name from platform_activity a left join organization o on o.id = a.org_id
    ${one ? sql`where a.org_id = ${orgId!.trim()}` : sql``}
    order by a.created_at desc, a.id desc limit ${n}`;
  return rows.map((a) => ({
    id: a.id,
    orgId: a.orgId,
    companyName: a.companyName ?? a.orgId,
    action: a.action,
    actorUserId: a.actorUserId,
    actorName: a.actorName,
    targetUserId: a.targetUserId,
    reason: a.reason,
    detail: a.detail,
    createdAt: a.createdAt
  }));
}
