import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest } from '../http';
import * as currentCompany from '../core/current-company';
import {
  leaveTypesFor,
  leaveTypesWithCompanyDays,
  type LeaveType
} from '../core/company-settings';
import { seedLeaveTypes } from '../core/tenant-settings-bootstrap';

/**
 * Port of leave/service/LeaveTypeService and LeaveTypeInitializer. Leave types are shared (leave_type, org_id null)
 * or a company's own (org_id set); company_leave_type holds each company's days and on/off.
 */

let seeded: Promise<void> | null = null;

/**
 * LeaveTypeInitializer as ensure-on-first-use: the standard types (ANNUAL, SICK, SPECIAL, MATERNITY, WORK_RELATED)
 * exist. Once per server instance; a failure is retried on the next call. (Spring's initializer was switched off;
 * core's ensureTenantSettings seeds the same types too.)
 */
export function ensureLeaveTypes(db: Db = sql): Promise<void> {
  if (!seeded) {
    seeded = seedLeaveTypes(db).catch((e) => {
      seeded = null;
      throw e;
    });
  }
  return seeded;
}

/** LeaveTypeService.createLeaveType: a shared leave type with an explicit id (Java messages; 400 instead of NPE 500). */
export async function createLeaveType(dto: {
  id?: string | null;
  name?: string | null;
  description?: string | null;
}) {
  if (!dto.id || dto.id.trim() === '')
    throw badRequest('LeaveType id can not be null or blank');
  if (!dto.name || dto.name.trim() === '')
    throw badRequest('Leave Name can not be null or blank');
  if (!dto.description || dto.description.trim() === '')
    throw badRequest('Leave Description can not be null or blank');
  const [t] = await sql`
    insert into leave_type (id, name, description, default_balance_day) values (${dto.id}, ${dto.name}, ${dto.description}, 0)
    on conflict (id) do update set name = excluded.name, description = excluded.description
    returning id, name, default_balance_day, description, org_id`;
  return t as unknown as LeaveType;
}

/** LeaveTypeService.getLeaveType: the type with this id visible to the company (standard or its own), or null. */
export async function getLeaveType(
  orgId: string | null,
  id: string,
  db: Db = sql
): Promise<LeaveType | null> {
  const [t] = await db`
    select id, name, default_balance_day, description, org_id from leave_type
    where id = ${id} and (org_id is null or org_id = ${orgId})`;
  return (t as unknown as LeaveType) ?? null;
}

/** A leave type the company offers (enabled), or null. */
export async function offeredLeaveType(
  orgId: string,
  id: string,
  db: Db = sql
): Promise<LeaveType | null> {
  return (await leaveTypesFor(orgId, db)).find((t) => t.id === id) ?? null;
}

/** LeaveTypeService.listLeaveType: the leave types the signed-in user's company offers, with the company's days. */
export async function listLeaveType(
  p: Principal,
  db: Db = sql
): Promise<LeaveType[]> {
  return leaveTypesWithCompanyDays(currentCompany.id(p), db);
}
