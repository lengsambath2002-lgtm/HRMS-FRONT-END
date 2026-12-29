import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest } from '../http';
import * as currentCompany from '../core/current-company';
import {
  createLeaveType,
  deleteLeaveType,
  leaveSettings,
  saveLeaveSetting,
  updateLeaveTypeDetails
} from '../core/company-settings';
import { requirePermission } from '../core/role-service';
import { countLeaveTypeUses } from './leave-query-service';

/** CompanyLeaveTypeController bodies: the signed-in company's leave types (leave.policy). */

async function companyOf(p: Principal): Promise<string> {
  const me = await requirePermission(p, 'leave.policy');
  return me.organizationId ?? currentCompany.id(p);
}

/** Double.valueOf(o.toString()); NumberFormatException → 400 with Java's message. */
function toDouble(o: unknown): number | null {
  if (o == null) return null;
  if (typeof o === 'number') return o;
  const s = String(o).trim();
  const n = Number(s.replace(/[dDfF]$/, ''));
  if (s === '') throw badRequest('empty String');
  if (!Number.isFinite(n) && s !== 'NaN' && !/^[+-]?Infinity$/.test(s))
    throw badRequest(`For input string: "${String(o)}"`);
  return n;
}
const toBool = (o: unknown): boolean | null =>
  o == null ? null : String(o).toLowerCase() === 'true';
const text = (o: unknown): string | null => (o == null ? null : String(o));

/** GET /admin/leave-types */
export async function listCompanyLeaveTypes(p: Principal) {
  return leaveSettings(await companyOf(p));
}

/** PUT /admin/leave-types/{id} {defaultBalanceDay?, enabled?, name?, description?} */
export async function updateCompanyLeaveType(
  p: Principal,
  leaveTypeId: string,
  body: Record<string, unknown>
) {
  const orgId = await companyOf(p);
  const days = toDouble(body.defaultBalanceDay);
  const enabled = toBool(body.enabled);
  await sql.begin(async (tx) => {
    await updateLeaveTypeDetails(
      orgId,
      leaveTypeId,
      text(body.name),
      text(body.description),
      tx
    );
    await saveLeaveSetting(orgId, leaveTypeId, days, enabled, tx);
  });
  return leaveSettings(orgId);
}

/** POST /admin/leave-types {name, description, defaultBalanceDay} */
export async function createCompanyLeaveType(
  p: Principal,
  body: Record<string, unknown>
) {
  const orgId = await companyOf(p);
  const days = toDouble(body.defaultBalanceDay);
  await createLeaveType(orgId, text(body.name), text(body.description), days);
  return leaveSettings(orgId);
}

/** DELETE /admin/leave-types/{id}: only a type the company added, while no request or balance uses it. */
export async function deleteCompanyLeaveType(
  p: Principal,
  leaveTypeId: string
) {
  const orgId = await companyOf(p);
  const uses = await countLeaveTypeUses(leaveTypeId);
  await deleteLeaveType(orgId, leaveTypeId, uses);
  return leaveSettings(orgId);
}
