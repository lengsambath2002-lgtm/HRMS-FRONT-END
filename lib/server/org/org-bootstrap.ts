import 'server-only';
import { sql } from '../db';
import { nowLocal } from '../time';
import * as rules from '../core/org-tree-rules';
import { ensureOrganizationRoles } from '../core/role-service';
import { ensureDefaults } from './job-catalog-service';
import { backfill } from './assignment-service';

/**
 * Port of org/service/OrgBootstrap (an ApplicationRunner over every company at startup), run instead
 * once per company and server instance, on first use of the organization screens. Safe to repeat:
 *  1. units get a type (DEPARTMENT), active flag and order where missing;
 *  2. the old text link parent_department_code becomes the real parent link;
 *  3. companies get default job levels, career grades and organization roles (once);
 *  4. every employee without an assignment gets a starting one (free-text positions become job positions).
 * Never throws (Java logged and went on).
 */
const done = new Map<string, Promise<void>>();

export function ensureOrgSetup(orgId: string): Promise<void> {
  let p = done.get(orgId);
  if (!p) {
    p = migrate(orgId).catch((e) => {
      console.warn(
        `Organization setup for company ${orgId} failed: ${(e as Error)
          ?.message}`
      );
      done.delete(orgId);
    });
    done.set(orgId, p);
  }
  return p;
}

async function migrate(orgId: string): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`update department set unit_type = 'DEPARTMENT' where unit_type is null and organization_id = ${orgId}`;
    await tx`update department set active = true where active is null and organization_id = ${orgId}`;
    await tx`update department set sort_order = 0 where sort_order is null and organization_id = ${orgId}`;
  });
  const linked = await sql.begin((tx) => linkParents(orgId, tx));
  const [l] =
    await sql`select exists(select 1 from org_job_level where org_id = ${orgId}) as e`;
  if (!l.e) {
    await sql.begin((tx) => ensureDefaults(orgId, tx));
    const roles = await ensureOrganizationRoles(orgId);
    console.info(
      `Company ${orgId}: job levels, career grades and ${roles} organization role(s) added`
    );
  }
  const assigned = await sql.begin((tx) => backfill(orgId, tx));
  if (linked > 0 || assigned > 0) {
    console.info(
      `Company ${orgId}: ${linked} unit parent link(s) set, ${assigned} starting assignment(s) added`
    );
  }
}

/** Sets parent_id from parent_department_code where it is still empty (skipping loops and bad codes). */
async function linkParents(orgId: string, tx: typeof sql): Promise<number> {
  const units = await tx`
    select id, department_code, parent_department_code, parent_id, coalesce(unit_type, 'DEPARTMENT') as unit_type
    from department where organization_id = ${orgId}
    order by sort_order asc nulls last, name asc`;
  const byCode = new Map<string, any>();
  for (const d of units)
    if (d.departmentCode != null && !byCode.has(d.departmentCode.trim()))
      byCode.set(d.departmentCode.trim(), d);
  const parentOf: rules.ParentMap = new Map();
  const typeOf = new Map<number, rules.OrgUnitType>();
  for (const d of units) {
    parentOf.set(d.id, d.parentId);
    typeOf.set(d.id, d.unitType);
  }
  let n = 0;
  for (const d of units) {
    if (
      d.parentId != null ||
      d.parentDepartmentCode == null ||
      d.parentDepartmentCode.trim() === ''
    )
      continue;
    const p = byCode.get(d.parentDepartmentCode.trim());
    if (!p || p.id === d.id) continue;
    if (rules.whyNotMove(parentOf, typeOf, d.id, p.id) != null) continue;
    await tx`update department set parent_id = ${
      p.id
    }, updated_at = ${nowLocal()} where id = ${d.id}`;
    parentOf.set(d.id, p.id);
    n++;
  }
  return n;
}
