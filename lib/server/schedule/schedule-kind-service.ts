import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { id as companyId } from '../core/current-company';
import { requireAnyPermission } from '../core/role-service';
import type { WorkType } from './hour-set-service';

/**
 * Port of ScheduleKindService: kinds of work schedule a company names itself ("Night shift"), each based on
 * FULL_TIME, PART_TIME or FLEXIBLE (work_hour_set).
 */
const WORK_TYPES: WorkType[] = ['FULL_TIME', 'PART_TIME', 'FLEXIBLE'];

/** Every company can pick Full time, Part time and Flexible without setting them up first. */
async function ensureBasics(orgId: string, db: Db) {
  for (const t of WORK_TYPES) {
    const [k] =
      await db`select 1 from work_hour_set where org_id = ${orgId} and work_type = ${t} limit 1`;
    if (!k)
      await db`insert into work_hour_set (work_type, org_id) values (${t}, ${orgId})`;
  }
}

async function view(orgId: string, db: Db) {
  const rows = await db`
    select w.id, w.name, w.work_type,
           (select count(*)::int from seting_hours h where h.org_id = ${orgId} and h.work_hour_set_id = w.id) as schedules
    from work_hour_set w where w.org_id = ${orgId} order by w.id asc`;
  return rows.map((k) => ({
    id: k.id,
    name: k.name,
    basis: k.workType ?? null,
    schedules: k.schedules
  }));
}

/** GET /v1/schedules/kinds. */
export async function list(p: Principal) {
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    await ensureBasics(orgId, tx);
    return view(orgId, tx);
  });
}

function label(k: { name: string | null; workType: string | null }): string {
  if (k.name != null && k.name.trim() !== '') return k.name;
  return k.workType === 'PART_TIME'
    ? 'Part time'
    : k.workType === 'FLEXIBLE'
    ? 'Flexible'
    : 'Full time';
}

/** POST /kinds (id null) and PUT /kinds/{id} { name, basis }. */
export async function save(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
) {
  await requireAnyPermission(p, 'attendance.policy', 'settings.manage');
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    if (id != null) {
      const [k] =
        await tx`select id from work_hour_set where id = ${id} and org_id = ${orgId}`;
      if (!k) throw notFound('Kind not found.');
    }
    const name = body.name == null ? '' : String(body.name).trim();
    if (name === '' || name.length > 80)
      throw badRequest('Give the kind a name (up to 80 characters).');
    const others =
      await tx`select id, name, work_type from work_hour_set where org_id = ${orgId} order by id`;
    const taken = others.some(
      (x) => x.id !== id && name.toLowerCase() === label(x as any).toLowerCase()
    );
    if (taken) throw badRequest('There is already a kind called ' + name + '.');
    const basis = 'basis' in body ? String(body.basis) : 'FULL_TIME';
    if (!WORK_TYPES.includes(basis as WorkType))
      throw badRequest('Base must be FULL_TIME, PART_TIME or FLEXIBLE.');
    if (id == null)
      await tx`insert into work_hour_set (org_id, name, work_type) values (${orgId}, ${name}, ${basis})`;
    else
      await tx`update work_hour_set set name = ${name}, work_type = ${basis} where id = ${id}`;
    await ensureBasics(orgId, tx);
    return view(orgId, tx);
  });
}

/** DELETE /kinds/{id}: only when no schedule uses it. */
export async function deleteKind(p: Principal, id: number) {
  await requireAnyPermission(p, 'attendance.policy', 'settings.manage');
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const [k] =
      await tx`select id from work_hour_set where id = ${id} and org_id = ${orgId}`;
    if (!k) throw notFound('Kind not found.');
    const [c] =
      await tx`select count(*)::int as n from seting_hours where org_id = ${orgId} and work_hour_set_id = ${id}`;
    const used = c.n as number;
    if (used > 0)
      throw badRequest(
        `${used}${
          used === 1 ? ' schedule is' : ' schedules are'
        } this kind. Change them to another kind first.`
      );
    await tx`delete from work_hour_set where id = ${id}`;
    await ensureBasics(orgId, tx);
    return view(orgId, tx);
  });
}
