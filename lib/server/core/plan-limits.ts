import 'server-only';
import { sql, type Db } from '../db';
import { badRequest } from '../http';

/** Port of common/tenant/PlanLimits: the plan's limit on active employees. */

/** Active employees (active_status null or not 'N') of a company. */
export async function countActiveByOrganization(
  orgId: string,
  db: Db = sql
): Promise<number> {
  const [r] = await db`
    select count(*)::int as n from users
    where organization_id = ${orgId} and (active_status is null or active_status <> 'N')`;
  return r.n;
}

/** 400 when adding (or turning back on) one more employee would go over the plan's employee_limit. */
export async function assertRoomForOneMore(
  company: { id: string; employeeLimit: number | null } | null | undefined,
  db: Db = sql
): Promise<void> {
  if (!company || company.employeeLimit == null) return;
  const active = await countActiveByOrganization(company.id, db);
  if (active + 1 > company.employeeLimit) {
    throw badRequest(
      `Your plan allows up to ${company.employeeLimit} active employees, and the company has ${active}. ` +
        'Turn off someone who has left, or ask E-HRMS support to raise the limit.'
    );
  }
}
