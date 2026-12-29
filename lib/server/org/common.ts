import 'server-only';
import { sql, type Db } from '../db';
import { badRequest } from '../http';
import type { OrgTree } from '../core/org-support';

/** Small helpers shared by the organization services (OrgUnitService statics and the like). */

/** Java String.compareTo (UTF-16 code units), for Comparator.comparing(String) parity. */
export function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** OrgUnitService.normalizeCode: upper case, non-alphanumerics → "_", trimmed, at most 30 characters. */
export function normalizeCode(s: string): string {
  const c = s
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return c.length > 30 ? c.substring(0, 30) : c;
}

/** Boolean.parseBoolean(String.valueOf(v)). */
export function parseBool(v: unknown): boolean {
  return String(v).toLowerCase() === 'true';
}

export function has(body: Record<string, unknown>, key: string): boolean {
  return body != null && Object.prototype.hasOwnProperty.call(body, key);
}

/** "2026-12-28" + n days. */
export function plusDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().substring(0, 10);
}

/** LocalDate.parse of the first 10 characters; 400 "Dates must look like 2026-12-31." otherwise. */
export function parseDay(v: unknown, fallback: string): string {
  if (v == null || String(v).trim() === '') return fallback;
  const s = String(v).substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s))
    throw badRequest('Dates must look like 2026-12-31.');
  const d = new Date(s + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().substring(0, 10) !== s) {
    throw badRequest('Dates must look like 2026-12-31.');
  }
  return s;
}

/** Path variable → number, 400 "The <name> is not valid." otherwise. */
export function idParam(v: string | string[] | undefined, name = 'id'): number {
  const s = Array.isArray(v) ? v[0] : v;
  if (s == null || !/^[+-]?\d+$/.test(s))
    throw badRequest(`The ${name} is not valid.`);
  return Number(s);
}

/** Employee as the organization screens use it (the User fields they read). */
export interface Person {
  id: number;
  loginId: string;
  fullName: string | null;
  email: string | null;
  position: string | null;
  profilePhoto: string | null;
  activeStatus: string | null;
  hiredDate: string | null;
  departmentId: number | null;
  departmentName: string | null;
}

/** userRepository.findByOrganization_IdOrderByIdDesc(orgId), every status. */
export async function companyPeople(
  orgId: string,
  db: Db = sql
): Promise<Person[]> {
  const rows = await db`
    select u.id, u.login_id, u.full_name, u.email, u.position, u.profile_photo, u.active_status,
           u.hired_date, u.department_id, d.name as department_name
    from users u left join department d on d.id = u.department_id
    where u.organization_id = ${orgId}
    order by u.id desc`;
  return rows as unknown as Person[];
}

/** Active employees ("N" = left), newest first. */
export async function activePeople(
  orgId: string,
  db: Db = sql
): Promise<Person[]> {
  return (await companyPeople(orgId, db)).filter((u) => u.activeStatus !== 'N');
}

export const nameOf = (u: Pick<Person, 'fullName' | 'loginId'>) =>
  u.fullName ?? u.loginId;

/** OrgUnitService.person / ReportingService.person (withEmailAndHead for the unit screens). */
export function personView(
  u: Person,
  tree: OrgTree,
  unitScreen: boolean
): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  p.id = u.id;
  p.loginId = u.loginId;
  p.name = nameOf(u);
  p.position = u.position;
  if (unitScreen) p.email = u.email;
  p.photo = u.profilePhoto;
  const unitId = u.departmentId;
  p.unitId = unitId;
  p.unitName = unitId == null ? null : u.departmentName;
  p.unitPath = tree.path(unitId);
  if (unitScreen) p.isHead = unitId != null && tree.headOf.get(unitId) === u.id;
  return p;
}

/** Assignment row (org_employee_assignment, camelCase). */
export interface AssignmentRow {
  id: number;
  orgId: string;
  userId: number;
  unitId: number | null;
  positionId: number | null;
  jobLevelId: number | null;
  careerGradeId: number | null;
  reportingManagerId: number | null;
  employmentType: string | null;
  startDate: string;
  endDate: string | null;
  isPrimary: boolean;
  changeType: string | null;
  reason: string | null;
  createdBy: number | null;
  createdAt: string | null;
}

/** EmployeeAssignmentRepository.findAllCurrent: in effect on `day`. */
export async function allCurrentAssignments(
  orgId: string,
  day: string,
  db: Db = sql
): Promise<AssignmentRow[]> {
  const rows = await db`
    select * from org_employee_assignment
    where org_id = ${orgId} and start_date <= ${day} and (end_date is null or end_date >= ${day})`;
  return rows as unknown as AssignmentRow[];
}

/** Spring @RequestParam boolean: true/false (also on/off, yes/no, 1/0); 400 otherwise. */
export function boolParam(
  v: string | null,
  fallback: boolean,
  name: string
): boolean {
  if (v == null || v === '') return fallback;
  const s = v.trim().toLowerCase();
  if (['true', 'on', 'yes', '1'].includes(s)) return true;
  if (['false', 'off', 'no', '0'].includes(s)) return false;
  throw badRequest(`The ${name} is not valid.`);
}

/** Spring @RequestParam Long/int; null when missing; 400 when not a whole number. */
export function numParam(v: string | null, name: string): number | null {
  if (v == null || v === '') return null;
  if (!/^[+-]?\d+$/.test(v.trim()))
    throw badRequest(`The ${name} is not valid.`);
  return Number(v.trim());
}

/** Long.valueOf(String.valueOf(v)) for body values; "null"/null → null. */
export function bodyLong(v: unknown, name: string): number | null {
  if (v == null || String(v) === 'null') return null;
  const s = String(v);
  if (!/^[+-]?\d+$/.test(s)) throw badRequest(`The ${name} is not valid.`);
  return Number(s);
}
