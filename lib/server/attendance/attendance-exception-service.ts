import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { id as companyId, ownUser } from '../core/current-company';
import { requirePermission } from '../core/role-service';
import type { UserRow } from '../core/user-model';
import { daysBetween, isIsoDate } from './util';

/**
 * Port of AttendanceExceptionService: date ranges when a person is excused from attendance checks
 * (training, field work, business trip). Days inside one are never counted as late, early or missed.
 */
const PERM = 'attendance.policy';

interface Row {
  id: number;
  startDate: string;
  endDate: string;
  reason: string | null;
  userId: number;
  fullName: string | null;
  loginId: string;
  profilePhoto: string | null;
  position: string | null;
  unitName: string | null;
  unitCode: string | null;
}

const name = (u: { fullName: string | null; loginId: string }) =>
  u.fullName != null && u.fullName.trim() !== '' ? u.fullName : u.loginId;

function view(e: Row) {
  return {
    id: e.id,
    startDate: e.startDate,
    endDate: e.endDate,
    days: daysBetween(e.startDate, e.endDate) + 1,
    reason: e.reason,
    userId: e.userId,
    name: name(e),
    loginId: e.loginId,
    photo: e.profilePhoto,
    position: e.position,
    unitName: e.unitName,
    unitCode: e.unitCode
  };
}

const SELECT = (db: Db) => db`
  select e.id, e.start_date, e.end_date, e.reason, u.id as user_id, u.full_name, u.login_id, u.profile_photo,
         u.position, d.name as unit_name, d.department_code as unit_code
  from att_except e join users u on u.id = e.user_id left join department d on d.id = u.department_id`;

/** GET: the company's exceptions, newest first. */
export async function list(p: Principal) {
  await requirePermission(p, PERM);
  const rows = await sql`${SELECT(sql)} where u.organization_id = ${companyId(
    p
  )} order by e.start_date desc, e.id desc`;
  return (rows as unknown as Row[]).map(view);
}

interface Range {
  start: string;
  end: string;
  reason: string;
}

function range(body: Record<string, unknown>): Range {
  const s = String(body.startDate);
  const rawEnd = body.endDate;
  const e = rawEnd == null || String(rawEnd).trim() === '' ? s : String(rawEnd);
  if (!isIsoDate(s) || !isIsoDate(e))
    throw badRequest('Give a start and end date (YYYY-MM-DD).');
  if (e < s) throw badRequest('The end date is before the start date.');
  if (daysBetween(s, e) > 366)
    throw badRequest('An exception can last at most a year.');
  const reason = body.reason == null ? '' : String(body.reason).trim();
  if (reason === '') throw badRequest('Give a reason.');
  if (reason.length > 255)
    throw badRequest('Keep the reason under 255 characters.');
  return { start: s, end: e, reason };
}

async function overlaps(
  userId: number,
  r: Range,
  except: number | null,
  db: Db
): Promise<boolean> {
  const [x] = await db`
    select 1 from att_except where user_id = ${userId}
      and (${except}::bigint is null or id <> ${except}::bigint)
      and start_date <= ${r.end}::date and end_date >= ${r.start}::date limit 1`;
  return !!x;
}

async function people(p: Principal, raw: unknown, db: Db): Promise<UserRow[]> {
  if (!Array.isArray(raw) || raw.length === 0)
    throw badRequest('Choose at least one person.');
  if (raw.length > 5000) throw badRequest('Too many people at once.');
  const ids: number[] = [];
  for (const o of raw) {
    const s = String(o);
    if (!/^[+-]?\d+$/.test(s.trim()) || s.trim() !== s)
      throw badRequest('Unknown person: ' + s);
    const n = Number(s);
    if (!ids.includes(n)) ids.push(n);
  }
  const out: UserRow[] = [];
  for (const id of ids) out.push(await ownUser(p, id, db));
  return out;
}

/** POST { userIds, startDate, endDate, reason }: the same exception for each person. */
export async function create(p: Principal, body: Record<string, unknown>) {
  await requirePermission(p, PERM);
  const r = range(body);
  return sql.begin(async (tx) => {
    const users = await people(p, body.userIds, tx);
    const clash: string[] = [];
    for (const u of users)
      if (await overlaps(u.id, r, null, tx)) clash.push(name(u));
    if (clash.length) {
      const who =
        clash.length === 1
          ? clash[0] + ' already has'
          : clash.slice(0, Math.min(3, clash.length)).join(', ') +
            (clash.length > 3 ? ' and ' + (clash.length - 3) + ' more' : '') +
            ' already have';
      throw badRequest(who + ' an exception on some of these days.');
    }
    const made = [];
    for (const u of users) {
      const [e] = await tx`
        insert into att_except (user_id, start_date, end_date, reason)
        values (${u.id}, ${r.start}::date, ${r.end}::date, ${r.reason}) returning id`;
      const [row] = await tx`${SELECT(tx)} where e.id = ${e.id}`;
      made.push(view(row as unknown as Row));
    }
    return made;
  });
}

async function own(p: Principal, id: number, db: Db): Promise<Row> {
  const [row] = await db`${SELECT(
    db
  )} where e.id = ${id} and u.organization_id = ${companyId(p)}`;
  if (!row) throw notFound('Exception not found.');
  return row as unknown as Row;
}

/** PUT /{id}. */
export async function update(
  p: Principal,
  id: number,
  body: Record<string, unknown>
) {
  await requirePermission(p, PERM);
  return sql.begin(async (tx) => {
    const e = await own(p, id, tx);
    const r = range(body);
    if (await overlaps(e.userId, r, id, tx))
      throw badRequest(
        name(e) + ' already has an exception on some of these days.'
      );
    await tx`update att_except set start_date = ${r.start}::date, end_date = ${r.end}::date, reason = ${r.reason} where id = ${id}`;
    return view(await own(p, id, tx));
  });
}

/** DELETE /{id}. */
export async function deleteException(p: Principal, id: number): Promise<void> {
  await requirePermission(p, PERM);
  await own(p, id, sql);
  await sql`delete from att_except where id = ${id}`;
}
