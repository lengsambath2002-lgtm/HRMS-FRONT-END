import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { ApiError, badRequest, conflict, forbidden, notFound } from '../http';
import { nowLocal, todayLocal } from '../time';
import { hasRole, selectUsers, type UserRow } from '../core/user-model';
import { loadCurrentUser } from '../core/user-service';

/**
 * Port of employee/service/ProfileService: employee self-service profile.
 *  - contact details the employee changes directly (FREE_FIELDS);
 *  - personal details HR must confirm (CHECKED_FIELDS): a change request HR approves or rejects;
 *  - job details only HR changes (read-only here).
 */

export const FREE_FIELDS = [
  'phone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'profilePhoto'
];
export const CHECKED_FIELDS = [
  'fullName',
  'khmerName',
  'koreanName',
  'gender',
  'dateOfBirth',
  'email',
  'edu',
  'topikLevel'
];
const TOPIK_LEVELS = [
  'LEVEL_1',
  'LEVEL_2',
  'LEVEL_3',
  'LEVEL_4',
  'LEVEL_5',
  'LEVEL_6'
];
const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const;
type Status = (typeof STATUSES)[number];

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[+0-9 ()\-]{6,40}$/;

interface ChangeRow {
  id: number;
  userId: number;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  status: Status;
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  decidedByName: string | null;
}

const CHANGE_COLS = (db: Db) => db`
  c.id, c.user_id, c.field, c.old_value, c.new_value, c.note, c.status, c.created_at, c.decided_at,
  c.decision_note, case when dby.id is null then null else coalesce(dby.full_name, dby.name, '') end as decided_by_name`;

// ------------------------------------------------------------------ employee

/** GET /v1/me/profile: my profile, which details I can change, and my last 30 change requests. */
export async function myProfile(p: Principal, db: Db = sql) {
  const me = await signedIn(p, db);
  return profileOf(me, db);
}

async function profileOf(me: UserRow, db: Db) {
  const changes = (await db`
    select ${CHANGE_COLS(
      db
    )} from profile_change_request c left join users dby on dby.id = c.decided_by_id
    where c.user_id = ${
      me.id
    } order by c.created_at desc, c.id desc limit 30`) as unknown as ChangeRow[];
  return {
    profile: view(me),
    freeFields: FREE_FIELDS,
    checkedFields: CHECKED_FIELDS,
    changes: changes.map(changeView)
  };
}

/** PATCH /v1/me/profile/contact: saved straight away. Only the given keys change; blank clears the value. */
export async function updateContact(
  p: Principal,
  body: Record<string, unknown> | null
) {
  return sql.begin(async (tx) => {
    const me = await signedIn(p, tx);
    if (body == null || Object.keys(body).length === 0)
      throw badRequest('Nothing to save.');
    const set: Record<string, unknown> = {};
    for (const [field, raw] of Object.entries(body)) {
      if (!FREE_FIELDS.includes(field)) {
        throw badRequest(
          CHECKED_FIELDS.includes(field)
            ? 'HR must confirm a change to ' +
                field +
                '. Send a change request instead.'
            : 'This detail is managed by HR.'
        );
      }
      const v = clean(str(raw), 300);
      switch (field) {
        case 'phone':
          set.phone = checkPhone(v);
          break;
        case 'emergencyContactPhone':
          set.emergencyContactPhone = checkPhone(v);
          break;
        case 'address':
          set.address = v;
          break;
        case 'emergencyContactName':
          set.emergencyContactName = clean(v, 120);
          break;
        case 'profilePhoto':
          // only a file uploaded to this server (POST /files/upload)
          if (v != null && !v.includes('/files/'))
            throw badRequest('Upload the photo first.');
          set.profilePhoto = v;
          break;
        default:
          throw badRequest('Unknown field.');
      }
    }
    set.updateAt = todayLocal();
    set.updatedBy = me.id;
    await tx`update users set ${tx(set, ...Object.keys(set))} where id = ${
      me.id
    }`;
    return profileOf(await reload(me.id, tx), tx);
  });
}

/**
 * POST /v1/me/profile/changes: one PENDING request per field. Asking again for the same field replaces the
 * earlier pending request. Values equal to the current ones are ignored.
 */
export async function requestChanges(
  p: Principal,
  fields: Record<string, unknown> | null,
  note: string | null
) {
  return sql.begin(async (tx) => {
    const me = await signedIn(p, tx);
    if (fields == null || Object.keys(fields).length === 0)
      throw badRequest('Nothing to change.');
    let made = 0;
    for (const [field, raw] of Object.entries(fields)) {
      if (!CHECKED_FIELDS.includes(field)) {
        throw badRequest(
          FREE_FIELDS.includes(field)
            ? 'You can change ' + field + ' yourself.'
            : 'This detail is managed by HR.'
        );
      }
      const v = await validate(field, clean(str(raw), 300), me, tx);
      const old = current(me, field);
      if (blankToNull(old) === v) continue;
      const now = nowLocal();
      await tx`
        update profile_change_request
        set status = 'WITHDRAWN', decided_at = ${now}, decision_note = 'Replaced by a newer request'
        where user_id = ${me.id} and field = ${field} and status = 'PENDING'`;
      await tx`
        insert into profile_change_request (user_id, field, old_value, new_value, note, status, created_at)
        values (${me.id}, ${field}, ${clean(old, 300)}, ${v}, ${clean(
          note,
          300
        )}, 'PENDING', ${now})`;
      made++;
    }
    if (made === 0) throw badRequest('These are already your current details.');
    return profileOf(me, tx);
  });
}

/** POST /v1/me/profile/changes/{id}/withdraw: while HR has not decided. */
export async function withdraw(p: Principal, id: number) {
  return sql.begin(async (tx) => {
    const me = await signedIn(p, tx);
    const [r] =
      await tx`select id, status from profile_change_request where id = ${id} and user_id = ${me.id}`;
    if (!r) throw notFound('Change request not found.');
    if (r.status !== 'PENDING')
      throw conflict('HR already decided this request.');
    await tx`update profile_change_request set status = 'WITHDRAWN', decided_at = ${nowLocal()} where id = ${id}`;
    return profileOf(me, tx);
  });
}

// ------------------------------------------------------------------ HR

/** GET /admin/profile-changes?status: the company's requests (newest first, at most 500). */
export async function companyRequests(p: Principal, status: string | null) {
  const hr = await requireHr(p);
  let s: Status | null = null;
  if (
    status != null &&
    status.trim() !== '' &&
    status.toUpperCase() !== 'ALL'
  ) {
    const u = status.toUpperCase();
    if (!(STATUSES as readonly string[]).includes(u))
      throw badRequest('Unknown status.');
    s = u as Status;
  }
  const rows = await sql`
    select ${CHANGE_COLS(sql)},
           u.id as e_id, u.login_id as e_login_id, coalesce(u.full_name, u.name) as e_name, u.internal_id as e_internal_id,
           d.name as e_department, u.position as e_position
    from profile_change_request c
    join users u on u.id = c.user_id
    left join department d on d.id = u.department_id
    left join users dby on dby.id = c.decided_by_id
    where u.organization_id = ${hr.organizationId} ${
      s ? sql`and c.status = ${s}` : sql``
    }
    order by c.created_at desc, c.id desc
    limit 500`;
  return rows.map((r) => ({
    ...changeView(r as unknown as ChangeRow),
    employee: {
      id: r.eId,
      loginId: nz(r.eLoginId),
      name: nz(r.eName),
      internalId: nz(r.eInternalId),
      department: nz(r.eDepartment),
      position: nz(r.ePosition)
    }
  }));
}

/** Pending requests of my company (sidebar badge, HR only). */
export async function pendingCount(p: Principal): Promise<number> {
  const hr = await requireHr(p);
  const [r] = await sql`
    select count(*)::int as n from profile_change_request c join users u on u.id = c.user_id
    where u.organization_id = ${hr.organizationId} and c.status = 'PENDING'`;
  return r.n;
}

/** POST /admin/profile-changes/{id}/approve | reject: approving applies the new value to the employee. */
export async function decide(
  p: Principal,
  id: number,
  approve: boolean,
  decisionNote: string | null
) {
  return sql.begin(async (tx) => {
    const hr = await requireHr(p, tx);
    const [r] = await tx`
      select c.id, c.user_id, c.field, c.new_value, c.status
      from profile_change_request c join users u on u.id = c.user_id
      where c.id = ${id} and u.organization_id = ${hr.organizationId}`;
    if (!r) throw notFound('Change request not found.');
    if (r.status !== 'PENDING')
      throw conflict('This request is already closed.');
    if (!approve && (decisionNote == null || decisionNote.trim() === '')) {
      throw badRequest('Tell the employee why the change is rejected.');
    }
    if (approve) {
      const u = await reload(r.userId, tx);
      const v = await validate(r.field, r.newValue, u, tx); // the value may have become invalid meanwhile
      const set = apply(r.field, v);
      set.updateAt = todayLocal();
      set.updatedBy = hr.id;
      await tx`update users set ${tx(set, ...Object.keys(set))} where id = ${
        u.id
      }`;
    }
    await tx`
      update profile_change_request
      set status = ${approve ? 'APPROVED' : 'REJECTED'}, decided_by_id = ${
        hr.id
      }, decided_at = ${nowLocal()},
          decision_note = ${clean(decisionNote, 300)}
      where id = ${id}`;
    const [row] = await tx`
      select ${CHANGE_COLS(
        tx
      )} from profile_change_request c left join users dby on dby.id = c.decided_by_id
      where c.id = ${id}`;
    return changeView(row as unknown as ChangeRow);
  });
}

// ------------------------------------------------------------------ helpers

async function signedIn(p: Principal, db: Db = sql): Promise<UserRow> {
  let me: UserRow;
  try {
    me = await loadCurrentUser(p, { db, fresh: true });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new ApiError(401, 'Sign in first.');
    throw e;
  }
  if (!me.organizationId) throw new ApiError(401, 'Sign in first.');
  return me;
}

async function requireHr(p: Principal, db: Db = sql): Promise<UserRow> {
  const me = await signedIn(p, db);
  if (!hasRole(me, 'HR_ADMIN'))
    throw forbidden('Only HR admins can review profile changes.');
  return me;
}

async function reload(userId: number, db: Db): Promise<UserRow> {
  return (await selectUsers(db`u.id = ${userId}`, undefined, db))[0];
}

function view(u: UserRow) {
  const m: Record<string, unknown> = { loginId: u.loginId, name: u.name };
  for (const f of CHECKED_FIELDS) m[f] = current(u, f);
  m.phone = u.phone;
  m.address = u.address;
  m.emergencyContactName = u.emergencyContactName;
  m.emergencyContactPhone = u.emergencyContactPhone;
  m.profilePhoto = u.profilePhoto;
  // job details: HR only
  m.position = u.position;
  m.department = u.department ? u.department.name : null;
  m.internalId = u.internalId;
  m.hiredDate = u.hiredDate;
  m.jobType = u.jobType;
  m.contract = u.contract ? u.contract.name : null;
  return m;
}

function changeView(r: ChangeRow) {
  return {
    id: r.id,
    field: r.field,
    oldValue: r.oldValue,
    newValue: r.newValue,
    note: r.note,
    status: r.status,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
    decisionNote: r.decisionNote,
    decidedBy: r.decidedByName ?? null
  };
}

function current(u: UserRow, field: string): string | null {
  switch (field) {
    case 'fullName':
      return u.fullName;
    case 'khmerName':
      return u.khmerName;
    case 'koreanName':
      return u.koreanName;
    case 'gender':
      return u.gender;
    case 'dateOfBirth':
      return u.dateOfBirth == null ? null : u.dateOfBirth.split('T')[0];
    case 'email':
      return u.email;
    case 'edu':
      return u.edu;
    case 'topikLevel':
      return u.topikLevel ?? null;
    default:
      return null;
  }
}

function apply(field: string, v: string | null): Record<string, unknown> {
  switch (field) {
    case 'fullName':
      return { fullName: v, name: v }; // the display name follows the legal name
    case 'khmerName':
      return { khmerName: v };
    case 'koreanName':
      return { koreanName: v };
    case 'gender':
      return { gender: v };
    case 'dateOfBirth':
      return { dateOfBirth: v };
    case 'email':
      return { email: v };
    case 'edu':
      return { edu: v };
    case 'topikLevel':
      return { topikLevel: v };
    default:
      throw badRequest('Unknown field.');
  }
}

/** Checks a requested value; returns it normalised (null = clear). */
async function validate(
  field: string,
  v: string | null,
  owner: UserRow,
  db: Db
): Promise<string | null> {
  switch (field) {
    case 'fullName':
      if (v == null || v.length < 2) throw badRequest('Enter your full name.');
      break;
    case 'email': {
      if (v == null || !EMAIL.test(v))
        throw badRequest('Enter a valid email address.');
      v = v.toLowerCase();
      const [taken] = await db`
        select 1 from users
        where organization_id = ${owner.organizationId} and id <> ${owner.id} and lower(email) = ${v} limit 1`;
      if (taken) throw conflict('Another employee already uses this email.');
      break;
    }
    case 'dateOfBirth':
      if (v != null) {
        if (!isIsoDate(v)) throw badRequest('Use the date format YYYY-MM-DD.');
        const today = todayLocal();
        if (v > minusYears(today, 14) || v < minusYears(today, 100))
          throw badRequest('Check the date of birth.');
      }
      break;
    case 'topikLevel':
      if (v != null && !TOPIK_LEVELS.includes(v))
        throw badRequest('Unknown TOPIK level.');
      break;
    default:
      if (v != null && v.length > 120) throw badRequest('That is too long.');
  }
  return v;
}

/** LocalDate.minusYears: Feb 29 becomes Feb 28 when the target year has none. */
function minusYears(day: string, years: number): string {
  const y = Number(day.slice(0, 4)) - years;
  let md = day.slice(5);
  if (md === '02-29' && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)))
    md = '02-28';
  return `${String(y).padStart(4, '0')}-${md}`;
}

function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function checkPhone(v: string | null): string | null {
  if (v != null && !PHONE.test(v))
    throw badRequest('Enter a valid phone number.');
  return v;
}

function str(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

function clean(v: string | null | undefined, max: number): string | null {
  if (v == null) return null;
  const t = v.trim();
  if (t === '') return null;
  return t.length > max ? t.substring(0, max) : t;
}

const blankToNull = (v: string | null) =>
  v == null || v.trim() === '' ? null : v.trim();
const nz = (v: unknown) => (v == null ? '' : String(v));
