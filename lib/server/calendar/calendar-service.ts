import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, forbidden, notFound } from '../http';
import { nowLocal } from '../time';
import { has } from '../core/role-service';
import { loadCurrentUser } from '../core/user-service';
import { ownUser } from '../core/current-company';
import { ownUnit, tree, units as orgUnits } from '../core/org-support';
import { ancestors } from '../core/org-tree-rules';
import type { DepartmentJson } from '../core/user-model';
import {
  DAY_MS,
  isValidIsoDate,
  javaLdt,
  ldtMs,
  msToDate,
  msToLdt
} from './util';

/**
 * Port of calendar/service/CalendarService: meetings anyone can organise, and company events / holidays
 * that people with "holidays.manage" (and HR) manage. Everyone only sees their own company's events, and
 * of those only the ones they are invited to (directly, through their unit or an ancestor unit, or company-wide).
 */

export const PERM_CALENDAR = 'holidays.manage';
const MAX_RANGE_DAYS = 400;
const TYPES = ['MEETING', 'EVENT', 'HOLIDAY'] as const;
type EventType = (typeof TYPES)[number];

interface CalendarEvent {
  id: number | null;
  orgId: string;
  type: EventType | null;
  title: string | null;
  description: string | null;
  location: string | null;
  meetingLink: string | null;
  startAt: string | null;
  endAt: string | null;
  allDay: boolean;
  everyone: boolean;
  organizerId: number;
  attendeeIds: number[];
  unitIds: number[];
}

// ------------------------------------------------------------------ read

/** Events overlapping [from, to) that the signed-in user may see. */
export async function list(
  p: Principal,
  from: string | null,
  to: string | null
) {
  const start = parseDay(from, 'from');
  const end = parseDay(to, 'to');
  if (!(ldtMs(end) > ldtMs(start)))
    throw badRequest('"to" must be after "from".');
  if (ldtMs(start) + MAX_RANGE_DAYS * DAY_MS < ldtMs(end)) {
    throw badRequest(`Ask for at most ${MAX_RANGE_DAYS} days at a time.`);
  }
  const me = await loadCurrentUser(p);
  const orgId = p.orgId;
  const manager = await canManage(p);
  const myUnits = await myUnitAndAncestors(me.department, orgId);
  const rows = await loadEvents(
    sql`e.org_id = ${orgId} and e.start_at < ${
      end + 'T00:00:00'
    } and e.end_at > ${start + 'T00:00:00'}`
  );
  const lookup = await makeLookup(orgId);
  return rows
    .filter((e) => manager || sees(e, me.id, myUnits))
    .map((e) => view(e, me.id, manager, lookup));
}

/** People and units of the company, for choosing who to invite. */
export async function directory(p: Principal) {
  const orgId = p.orgId;
  const people = (await companyPeople(orgId))
    .filter((u) => u.activeStatus !== 'N')
    .sort((a, b) =>
      cmp(nvl(a.fullName, nvl(a.name, ''))!, nvl(b.fullName, nvl(b.name, ''))!)
    )
    .map((u) => ({
      id: u.id,
      name: displayName(u),
      photo: u.profilePhoto,
      position: u.position,
      unitName: u.unitName
    }));
  const units = (await orgUnits(orgId)).map((d) => ({
    id: d.id,
    name: d.name,
    type: d.unitTypeOrDefault,
    parentId: d.parentId
  }));
  return { people, units, canManage: await canManage(p) };
}

// ------------------------------------------------------------------ write

export async function create(p: Principal, body: Record<string, unknown>) {
  const me = await loadCurrentUser(p);
  const e: CalendarEvent = {
    id: null,
    orgId: p.orgId,
    type: null,
    title: null,
    description: null,
    location: null,
    meetingLink: null,
    startAt: null,
    endAt: null,
    allDay: false,
    everyone: false,
    organizerId: me.id,
    attendeeIds: [],
    unitIds: []
  };
  const manager = await canManage(p);
  await apply(p, e, body ?? {}, true, manager);
  await sql.begin((tx) => save(tx as unknown as Db, e));
  return view(e, me.id, manager, await makeLookup(e.orgId));
}

export async function update(
  p: Principal,
  id: number,
  body: Record<string, unknown>
) {
  const me = await loadCurrentUser(p);
  const e = await own(p, id);
  const manager = await canManage(p);
  requireCanEdit(e, me.id, manager);
  await apply(p, e, body ?? {}, false, manager);
  await sql.begin((tx) => save(tx as unknown as Db, e));
  return view(e, me.id, manager, await makeLookup(e.orgId));
}

export async function deleteEvent(p: Principal, id: number): Promise<void> {
  const me = await loadCurrentUser(p);
  const e = await own(p, id);
  requireCanEdit(e, me.id, await canManage(p));
  await sql.begin(async (tx) => {
    await tx`delete from calendar_event_attendee where event_id = ${id}`;
    await tx`delete from calendar_event_unit where event_id = ${id}`;
    await tx`delete from calendar_event where id = ${id} and org_id = ${p.orgId}`;
  });
}

// ------------------------------------------------------------------ rules

async function apply(
  p: Principal,
  e: CalendarEvent,
  body: Record<string, unknown>,
  creating: boolean,
  manager: boolean
) {
  const hasKey = (k: string) => Object.prototype.hasOwnProperty.call(body, k);

  let type = e.type;
  if (creating || hasKey('type')) {
    const t = str(body.type, 'MEETING')!.toUpperCase();
    if (!(TYPES as readonly string[]).includes(t))
      throw badRequest('Type must be MEETING, EVENT or HOLIDAY.');
    type = t as EventType;
  }
  if (type !== 'MEETING' && !manager)
    throw forbidden('Only HR can add company events and holidays.');
  e.type = type;

  if (creating || hasKey('title')) {
    const title = str(body.title, '')!.trim();
    if (title === '') throw badRequest('Give it a title.');
    if (title.length > 150)
      throw badRequest('The title is too long (150 characters at most).');
    e.title = title;
  }
  if (hasKey('description'))
    e.description = limit(str(body.description, null), 2000, 'description');
  if (hasKey('location'))
    e.location = limit(str(body.location, null), 200, 'location');
  if (hasKey('meetingLink')) {
    const link = limit(str(body.meetingLink, null), 500, 'meeting link');
    if (link != null && !/^https?:\/\/\S+$/i.test(link))
      throw badRequest('The meeting link must start with http:// or https://.');
    e.meetingLink = link;
  }

  // time. All-day: "start" and "end" are the first and last day (yyyy-MM-dd), and the stored end is the
  // start of the day after the last day. Otherwise both are date-times.
  let allDay = hasKey('allDay') ? truthy(body.allDay) : e.allDay;
  if (type === 'HOLIDAY') allDay = true;
  if (creating || hasKey('start') || hasKey('end') || allDay !== e.allDay) {
    let s = str(body.start, null);
    let en = str(body.end, null);
    if (s == null && e.startAt != null) s = javaLdt(e.startAt);
    if (en == null && e.endAt != null) {
      en = e.allDay
        ? msToDate(ldtMs(e.endAt.substring(0, 10)) - DAY_MS)
        : javaLdt(e.endAt);
    }
    if (s == null) throw badRequest('Choose when it starts.');
    let start: number;
    let end: number;
    if (allDay) {
      const first = ldtMs(parseDay(s, 'start'));
      const last = en == null ? first : ldtMs(parseDay(en, 'end'));
      if (last < first)
        throw badRequest('The last day cannot be before the first day.');
      start = first;
      end = last + DAY_MS;
    } else {
      start = parseTime(s, 'start');
      end = en == null ? start + 3600000 : parseTime(en, 'end');
      if (!(end > start)) throw badRequest('It must end after it starts.');
    }
    if (start + 31 * DAY_MS < end)
      throw badRequest('An event can last 31 days at most.');
    e.allDay = allDay;
    e.startAt = msToLdt(start);
    e.endAt = msToLdt(end);
  }

  // who is invited
  let everyone = hasKey('everyone') ? truthy(body.everyone) : e.everyone;
  if (type !== 'MEETING' && !hasKey('unitIds') && e.unitIds.length === 0)
    everyone = true;
  if (type === 'HOLIDAY') everyone = true;
  if (everyone && !manager)
    throw forbidden('Only HR can invite the whole company.');
  e.everyone = everyone;

  if (hasKey('attendeeIds')) {
    const ids = longs(body.attendeeIds);
    for (const id of ids) await ownUser(p, id); // 404 for anyone outside the company
    e.attendeeIds = ids;
  }
  if (hasKey('unitIds')) {
    const ids = longs(body.unitIds);
    for (const id of ids) await ownUnit(e.orgId, id);
    e.unitIds = ids;
  }
  // no invitees is allowed: the organizer always sees their own event (a personal reminder)
}

function sees(e: CalendarEvent, meId: number, myUnits: Set<number>): boolean {
  if (e.everyone || e.organizerId === meId) return true;
  if (e.attendeeIds.includes(meId)) return true;
  return e.unitIds.some((u) => myUnits.has(u));
}

function requireCanEdit(e: CalendarEvent, meId: number, manager: boolean) {
  if (manager) return;
  if (e.organizerId !== meId)
    throw forbidden('Only the organiser or HR can change this.');
}

/** HR, or a role with the calendar permission. */
const canManage = (p: Principal) => has(p, PERM_CALENDAR);

async function myUnitAndAncestors(
  d: DepartmentJson | null,
  orgId: string
): Promise<Set<number>> {
  if (!d) return new Set();
  const t = await tree(orgId);
  const s = new Set<number>(ancestors(t.parentOf, d.id));
  s.add(d.id);
  return s;
}

async function own(p: Principal, id: number): Promise<CalendarEvent> {
  const [e] = await loadEvents(sql`e.id = ${id} and e.org_id = ${p.orgId}`);
  if (!e) throw notFound('Event not found.');
  return e;
}

// ------------------------------------------------------------------ persistence

async function loadEvents(where: unknown): Promise<CalendarEvent[]> {
  const rows = await sql`
    select e.id, e.org_id, e.type, e.title, e.description, e.location, e.meeting_link, e.start_at, e.end_at,
           e.all_day, e.everyone, e.organizer_id,
           coalesce((select array_agg(a.user_id) from calendar_event_attendee a
                     where a.event_id = e.id and a.user_id is not null), '{}') as attendee_ids,
           coalesce((select array_agg(u.unit_id) from calendar_event_unit u
                     where u.event_id = e.id and u.unit_id is not null), '{}') as unit_ids
    from calendar_event e
    where ${where as any}
    order by e.start_at`;
  return rows.map((r) => ({
    id: r.id,
    orgId: r.orgId,
    type: r.type,
    title: r.title,
    description: r.description,
    location: r.location,
    meetingLink: r.meetingLink,
    startAt: r.startAt,
    endAt: r.endAt,
    allDay: r.allDay,
    everyone: r.everyone,
    organizerId: r.organizerId,
    attendeeIds: (r.attendeeIds as (number | string)[]).map(Number),
    unitIds: (r.unitIds as (number | string)[]).map(Number)
  }));
}

async function save(tx: Db, e: CalendarEvent) {
  const now = nowLocal();
  if (e.id == null) {
    const [r] = await tx`
      insert into calendar_event (org_id, type, title, description, location, meeting_link, start_at, end_at,
                                  all_day, everyone, organizer_id, created_at, updated_at)
      values (${e.orgId}, ${e.type}, ${e.title}, ${e.description}, ${e.location}, ${e.meetingLink}, ${e.startAt},
              ${e.endAt}, ${e.allDay}, ${e.everyone}, ${e.organizerId}, ${now}, ${now})
      returning id`;
    e.id = r.id;
  } else {
    await tx`
      update calendar_event set type = ${e.type}, title = ${e.title}, description = ${e.description},
             location = ${e.location}, meeting_link = ${e.meetingLink}, start_at = ${e.startAt}, end_at = ${e.endAt},
             all_day = ${e.allDay}, everyone = ${e.everyone}, updated_at = ${now}
      where id = ${e.id} and org_id = ${e.orgId}`;
    await tx`delete from calendar_event_attendee where event_id = ${e.id}`;
    await tx`delete from calendar_event_unit where event_id = ${e.id}`;
  }
  for (const uid of e.attendeeIds)
    await tx`insert into calendar_event_attendee (event_id, user_id) values (${e.id}, ${uid})`;
  for (const uid of e.unitIds)
    await tx`insert into calendar_event_unit (event_id, unit_id) values (${e.id}, ${uid})`;
}

// ------------------------------------------------------------------ view

interface Person {
  id: number;
  name: string | null;
  fullName: string | null;
  loginId: string;
  profilePhoto: string | null;
  position: string | null;
  unitName: string | null;
  activeStatus: string | null;
}

async function companyPeople(orgId: string): Promise<Person[]> {
  const rows = await sql`
    select u.id, u.name, u.full_name, u.login_id, u.profile_photo, u.position, u.active_status, d.name as unit_name
    from users u left join department d on d.id = u.department_id
    where u.organization_id = ${orgId}
    order by u.id desc`;
  return rows as unknown as Person[];
}

interface Lookup {
  people: Map<number, Person>;
  units: Map<number, DepartmentJson>;
}

async function makeLookup(orgId: string): Promise<Lookup> {
  const [people, units] = await Promise.all([
    companyPeople(orgId),
    orgUnits(orgId)
  ]);
  return {
    people: new Map(people.map((u) => [u.id, u])),
    units: new Map(units.map((d) => [d.id, d]))
  };
}

function person(l: Lookup, id: number) {
  const u = l.people.get(id);
  return {
    id,
    name: u ? displayName(u) : 'Former employee',
    photo: u ? u.profilePhoto : null
  };
}

function view(e: CalendarEvent, meId: number, manager: boolean, l: Lookup) {
  const organizer = e.organizerId === meId;
  return {
    id: e.id,
    type: e.type,
    title: e.title,
    description: e.description,
    location: e.location,
    meetingLink: e.meetingLink,
    start: javaLdt(e.startAt),
    end: javaLdt(e.endAt),
    allDay: e.allDay,
    everyone: e.everyone,
    organizer: person(l, e.organizerId),
    attendees: e.attendeeIds.map((id) => person(l, id)),
    units: e.unitIds
      .filter((id) => l.units.has(id))
      .map((id) => {
        const d = l.units.get(id)!;
        return { id, name: d.name, type: d.unitTypeOrDefault };
      }),
    mine: organizer,
    invited: e.everyone || e.attendeeIds.includes(meId),
    canEdit: manager || organizer
  };
}

// ------------------------------------------------------------------ helpers

function displayName(u: Pick<Person, 'fullName' | 'name' | 'loginId'>): string {
  return nvl(u.fullName, nvl(u.name, u.loginId))!;
}

function parseDay(s: string | null, field: string): string {
  if (s == null || s.trim() === '')
    throw badRequest(`"${field}" is required (yyyy-MM-dd).`);
  const t = s.trim();
  const d = t.substring(0, Math.min(10, t.length));
  if (!isValidIsoDate(d))
    throw badRequest(`"${field}" must be a date like 2026-12-31.`);
  return d;
}

function parseTime(s: string, field: string): number {
  const bad = () =>
    badRequest(`"${field}" must be a date and time like 2026-12-31T09:30.`);
  let v = s.trim();
  if (v.length === 10) {
    if (!isValidIsoDate(v)) throw bad();
    return ldtMs(v);
  }
  if (v.endsWith('Z')) v = v.substring(0, v.length - 1);
  if (v.length > 19) v = v.substring(0, 19);
  const m =
    /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,9})?)?$/.exec(
      v
    );
  if (!m || !isValidIsoDate(m[1])) throw bad();
  return ldtMs(v);
}

function longs(raw: unknown): number[] {
  const out: number[] = [];
  if (Array.isArray(raw)) {
    for (const o of raw) {
      if (o == null) continue;
      const s = String(o);
      if (!/^[+-]?\d+$/.test(s)) throw badRequest('Invalid id: ' + s);
      const n = Number(s);
      if (!out.includes(n)) out.push(n);
    }
  } else if (raw != null) {
    throw badRequest('Expected a list of ids.');
  }
  if (out.length > 500)
    throw badRequest(
      'Invite at most 500 people or units; invite whole units instead.'
    );
  return out;
}

function truthy(o: unknown): boolean {
  return o != null && (o === true || String(o).toLowerCase() === 'true');
}

function str(o: unknown, def: string | null): string | null {
  if (o == null) return def;
  const s = typeof o === 'object' ? JSON.stringify(o) : String(o);
  return s.trim() === '' ? def : s;
}

function limit(s: string | null, max: number, field: string): string | null {
  if (s == null) return null;
  const v = s.trim();
  if (v === '') return null;
  if (v.length > max)
    throw badRequest(`The ${field} is too long (${max} characters at most).`);
  return v;
}

function nvl(a: string | null | undefined, b: string | null): string | null {
  return a == null || a.trim() === '' ? b : a;
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
