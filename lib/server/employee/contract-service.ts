import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { id as companyId } from '../core/current-company';

/** Port of employee/service/ContractService. Contracts are per company. */

/** Contract entity JSON: {id, name, startDate, endDate, orgId}. */
export interface Contract {
  id: number;
  name: string;
  startDate: string | null;
  endDate: string | null;
  orgId: string | null;
}

/** findByOrgIdOrderByIdAsc(currentCompany.id()). */
export async function getAllContracts(
  p: Principal,
  db: Db = sql
): Promise<Contract[]> {
  const rows = await db`
    select id, name, start_date, end_date, org_id from contract where org_id = ${companyId(
      p
    )} order by id asc`;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    startDate: r.startDate,
    endDate: r.endDate,
    orgId: r.orgId
  }));
}
