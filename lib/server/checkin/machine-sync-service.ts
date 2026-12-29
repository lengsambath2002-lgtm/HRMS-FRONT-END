import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest } from '../http';
import { nowLocal, todayLocal } from '../time';
import { id as companyId } from '../core/current-company';
import { requireAnyPermission } from '../core/role-service';
import { PERM } from './check-in-service';

/**
 * Port of MachineSyncService without the TCP part. Spring read the ZKTeco terminals itself (port 4370 on the
 * office LAN); Vercel cannot reach the office network, so the office agent (scripts/zk-agent) reads them and
 * posts the punches to /api/v1/checkin/machine/punch. "Sync now" (POST /v1/checkin/machines/sync) therefore
 * records a request the agent picks up within a minute (it polls /api/v1/checkin/machine/config).
 */

/** How far back a sync looks: WEEK (7 days), MONTH (since the same day last month), YEAR (since 1 January). */
export function since(period: string | null, today: string): string {
  const p = period == null ? 'WEEK' : period.trim().toUpperCase();
  const d = new Date(today + 'T00:00:00Z');
  switch (p) {
    case 'WEEK':
      d.setUTCDate(d.getUTCDate() - 6);
      return d.toISOString().slice(0, 10);
    case 'MONTH': {
      // LocalDate.minusMonths: same day, clamped to the end of a shorter month
      const y = d.getUTCFullYear(),
        m = d.getUTCMonth(),
        day = d.getUTCDate();
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return new Date(Date.UTC(y, m - 1, Math.min(day, last)))
        .toISOString()
        .slice(0, 10);
    }
    case 'YEAR':
      return `${today.slice(0, 4)}-01-01`;
    default:
      throw badRequest('period must be WEEK, MONTH or YEAR.');
  }
}

/**
 * POST /machines/sync?period=WEEK|MONTH|YEAR. Same permission and checks as Spring; instead of reading the
 * terminals it asks the office agent to read them now. Reply keeps Spring's shape
 * ({ from, added, machines: [...], unknownIds, unknownCount }) with added 0 and a message per machine.
 */
export async function syncMine(p: Principal, period: string | null) {
  await requireAnyPermission(p, 'attendance.manage', PERM);
  const orgId = companyId(p);
  const from = since(period, todayLocal());
  const p2 = (period ?? 'WEEK').trim().toUpperCase();
  const list = await sql`
    select m.id, m.name, m.address, m.last_seen_at, l.name as site
    from attendance_machine m left join work_location l on l.id = m.location_id and l.org_id = m.org_id
    where m.org_id = ${orgId} and m.active and m.address is not null
    order by m.id asc`;
  if (list.length === 0)
    throw badRequest(
      'No active machine has an address yet. Add one under Check-in methods.'
    );
  let requested = true;
  try {
    await sql`
      update attendance_machine set sync_requested_at = ${nowLocal()}, sync_period = ${p2}
      where id in ${sql(list.map((m) => m.id as number))}`;
  } catch (e) {
    if ((e as { code?: string })?.code !== '42703') throw e; // columns from migration 20260102000003 missing
    requested = false;
  }
  const message = requested
    ? 'Sync requested. The office agent reads this machine within a minute.'
    : 'The office agent reads this machine on the sync schedule.';
  return {
    from,
    added: 0,
    machines: list.map((m) => ({
      id: m.id,
      name: m.name,
      site: m.site ?? null,
      address: m.address,
      ok: true,
      read: 0,
      added: 0,
      unknown: 0,
      message,
      lastSeenAt: m.lastSeenAt
    })),
    unknownIds: [] as string[],
    unknownCount: 0,
    requested
  };
}
