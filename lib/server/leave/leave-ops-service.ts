import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import * as currentCompany from '../core/current-company';
import { leaveTypesFor, type LeaveType } from '../core/company-settings';
import { requirePermission } from '../core/role-service';
import type { UserRow } from '../core/user-model';
import { usedDaysByUserAndType } from './leave-query-service';

/** Port of leave/service/LeaveOpsService: company-wide leave balances for HR (leave.policy). */

interface BalanceRow {
  id: number;
  userId: number;
  leaveTypeId: string;
  balanceDay: number;
  validFrom: string | null;
  validUntil: string | null;
}

async function companyBalances(
  orgId: string,
  year: number
): Promise<BalanceRow[]> {
  const rows = await sql`
    select b.id, b.user_id, b.leave_type_id, b.balance_day, b.valid_from, b.valid_until
    from leave_balance b join users u on u.id = b.user_id
    where b.year = ${year} and u.organization_id = ${orgId} order by b.id`;
  return rows as unknown as BalanceRow[];
}

/** LeaveOpsService.period(year): {year, started, validFrom, validUntil} without everyone's balances (policies page). */
export async function period(p: Principal, year: number) {
  await requirePermission(p, 'leave.policy');
  const all = await companyBalances(currentCompany.id(p), year);
  const dated = all.find((b) => b.validUntil != null);
  return {
    year,
    started: all.length > 0,
    validFrom: dated ? dated.validFrom : `${year}-01-01`,
    validUntil: dated ? dated.validUntil : `${year}-12-31`
  };
}

const javaCompare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * LeaveOpsService.balances(year): every active employee with one entry per leave type the company offers:
 * {entitled (null without a balance), taken (approved LEAVE requests starting that year), available}.
 */
export async function balances(p: Principal, year: number) {
  await requirePermission(p, 'leave.policy');
  const orgId = currentCompany.id(p);
  const types = await leaveTypesFor(orgId);
  const byUser = new Map<number, BalanceRow[]>();
  for (const b of await companyBalances(orgId, year)) {
    const list = byUser.get(b.userId) ?? [];
    list.push(b);
    byUser.set(b.userId, list);
  }
  const takenByUser = await usedDaysByUserAndType(orgId, year, ['APPROVED']);

  const people = (await currentCompany.ownUsers(p))
    .filter((u) => u.activeStatus !== 'N')
    .sort((a, b) =>
      javaCompare(a.fullName ?? a.loginId, b.fullName ?? b.loginId)
    )
    .map((u) =>
      person(u, types, byUser.get(u.id) ?? [], {
        ...(takenByUser.get(u.id) ?? {})
      })
    );

  let dated: BalanceRow | undefined;
  for (const list of byUser.values()) {
    dated = list.find((b) => b.validUntil != null);
    if (dated) break;
  }
  return {
    year,
    types: types.map((t) => ({ id: t.id, name: t.name })),
    people,
    started: byUser.size > 0,
    validFrom: dated ? dated.validFrom : `${year}-01-01`,
    validUntil: dated ? dated.validUntil : `${year}-12-31`,
    missing:
      byUser.size === 0
        ? []
        : people
            .filter((x) =>
              Object.values(x.balances).every((b) => b.entitled == null)
            )
            .map((x) => x.name)
  };
}

function person(
  u: UserRow,
  types: LeaveType[],
  own: BalanceRow[],
  taken: Record<string, number>
) {
  const entitled: Record<string, number> = {};
  for (const b of own) entitled[b.leaveTypeId] = b.balanceDay;
  // special leave is taken from annual leave first (same rule as the employee's own leave screen)
  const specialTaken = taken['SPECIAL_LEAVE'] ?? 0;
  if (specialTaken > 0 && 'ANNUAL_LEAVE' in entitled) {
    const alLeft = Math.max(
      0,
      entitled['ANNUAL_LEAVE'] - (taken['ANNUAL_LEAVE'] ?? 0)
    );
    const fromAl = Math.min(alLeft, specialTaken);
    taken['ANNUAL_LEAVE'] = (taken['ANNUAL_LEAVE'] ?? 0) + fromAl;
    taken['SPECIAL_LEAVE'] = specialTaken - fromAl;
  }
  const balances: Record<
    string,
    { entitled: number | null; taken: number; available: number | null }
  > = {};
  for (const t of types) {
    const e = t.id in entitled ? entitled[t.id] : null;
    const tk = taken[t.id] ?? 0;
    balances[t.id] = {
      entitled: e,
      taken: tk,
      available: e == null ? null : Math.max(0, e - tk)
    };
  }
  return {
    id: u.id,
    name: u.fullName ?? u.loginId,
    loginId: u.loginId,
    employeeNo: u.internalId,
    photo: u.profilePhoto,
    position: u.position,
    unitName: u.department?.name ?? null,
    unitCode: u.department?.departmentCode ?? null,
    hiredDate: u.hiredDate,
    balances
  };
}
