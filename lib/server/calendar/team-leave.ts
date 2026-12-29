import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest } from '../http';
import { loadCurrentUser } from '../core/user-service';
import { hasRole, selectUsers, type UserRow } from '../core/user-model';
import { convertUserToUserDTO } from '../core/dto-converter';

/**
 * The calendar's "teamLeave" part: port of LeaveQueryService.getAllLeavesInTimeframe, reading LEAVE
 * requests from form_request (docs/REQUESTS_DESIGN.md), never the old leave table.
 *
 * Shape: LeaveByUserListDTO {leaveId, startDate, endDate, reason, workDayFraction, status, user, startShift, endShift}
 * with the old enum names, so the calendar screens need no change:
 *  - status PENDING → REQUEST, IN_APPROVAL → PENDING, APPROVED → ACCEPTED (rejected / cancelled are left out, as Java did)
 *  - shift 0 → MORNING, 1 → EVENING (schedule/model/WorkShift)
 *  - leaveId is the form_request id
 */

const STATUS_NAME: Record<string, string> = {
  PENDING: 'REQUEST',
  IN_APPROVAL: 'PENDING',
  APPROVED: 'ACCEPTED'
};
const SHIFT_NAME = ['MORNING', 'EVENING'];

const shift = (v: number | null) => (v == null ? null : SHIFT_NAME[v] ?? null);

function reasonOf(valuesJson: string | null): string | null {
  if (!valuesJson) return null;
  try {
    const v = JSON.parse(valuesJson);
    return v && v.reason != null ? String(v.reason) : null;
  } catch {
    return null;
  }
}

/**
 * HR: every unit (dvsn_CD filters by department code, "contains", case-insensitive); anyone else: their
 * own department's code. Only active employees, leave overlapping [startDate, endDate].
 */
export async function getAllLeavesInTimeframe(
  p: Principal,
  startDate: string,
  endDate: string,
  dvsnCd: string | null
) {
  const me = await loadCurrentUser(p);
  let code: string | null;
  if (hasRole(me, 'HR_ADMIN')) {
    code = dvsnCd;
  } else {
    // Java read user.getDepartment().getDepartmentCode() (a person without a unit failed there)
    if (!me.department) throw badRequest('Your account has no department.');
    code = me.department.departmentCode;
  }
  const rows = await sql`
    select r.id, r.user_id, r.start_date, r.end_date, r.values_json, r.status, r.days, r.start_shift, r.end_shift
    from form_request r
    join users u on u.id = r.user_id
    join department d on d.id = u.department_id
    where r.org_id = ${p.orgId} and r.form_kind = 'LEAVE'
      and r.status in ('PENDING', 'IN_APPROVAL', 'APPROVED')
      and (${code}::text is null or ${code}::text = '' or d.department_code ilike '%' || ${code}::text || '%')
      and r.start_date <= ${endDate} and r.end_date >= ${startDate}
      and u.active_status = 'Y' and u.organization_id = ${p.orgId}
    order by r.start_date asc, r.id asc`;
  if (rows.length === 0) return [];

  const ids = [...new Set(rows.map((r) => r.userId as number))];
  const users = await selectUsers(
    sql`u.id in ${sql(ids)} and u.organization_id = ${p.orgId}`
  );
  const dtos = new Map<
    number,
    Awaited<ReturnType<typeof convertUserToUserDTO>>
  >();
  for (const u of users as UserRow[])
    dtos.set(u.id, await convertUserToUserDTO(u));

  return rows.map((r) => ({
    leaveId: r.id,
    startDate: r.startDate,
    endDate: r.endDate,
    reason: reasonOf(r.valuesJson),
    workDayFraction: r.days,
    status: STATUS_NAME[r.status] ?? r.status,
    user: dtos.get(r.userId) ?? null,
    startShift: shift(r.startShift),
    endShift: shift(r.endShift)
  }));
}
