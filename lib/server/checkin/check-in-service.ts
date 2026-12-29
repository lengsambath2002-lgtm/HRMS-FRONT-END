import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { promises as dns } from 'dns';
import { isIP } from 'net';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import {
  badRequest,
  forbidden,
  notFound,
  serverError,
  unauthorized
} from '../http';
import { nowLocal, todayLocal } from '../time';
import { env } from '../env';
import { id as companyId, organization } from '../core/current-company';
import { loadCurrentUser } from '../core/user-service';
import {
  loadOrganization,
  type OrganizationRow,
  type UserRow
} from '../core/user-model';
import { requirePermission } from '../core/role-service';
import { num as ruleNum } from '../core/company-rule-service';
import { calculateDistanceInMeters } from '../core/geo-utils';
import {
  loadDay,
  loadDays,
  saveDay,
  type AttendanceDay,
  type AttendanceScan,
  type ScanStatus
} from '../attendance/attendance-service';
import { hms, javaTime, longOf, num, secondsOf, str } from '../attendance/util';

/**
 * Port of CheckInService: check-in locations, the methods a company allows (MOBILE, QR, MACHINE),
 * machines, and the punches they produce. Every punch lands in attendances / attendance_scans.
 *
 * Not reproducible on Vercel: the TCP "test" of a terminal (it is on the office LAN). testMachine checks the
 * address like Spring did and then says the office agent (scripts/zk-agent) is what reaches the terminal.
 */
export const PERM = 'attendance.policy';
/** ZKTeco terminals listen on 4370. */
export const DEFAULT_MACHINE_PORT = 4370;
const WEEK_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const METHODS = ['MOBILE', 'QR', 'MACHINE'];
const DEFAULT_METHODS = 'MOBILE,QR';
/** A QR code is valid for one 30-second window plus the one before (a slow scan still works). */
const QR_WINDOW_SECONDS = 30;

// ------------------------------------------------------------------ rows and views

interface LocationRow {
  id: number;
  orgId: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  radiusM: number;
  active: boolean;
  qrSecret: string;
}

export interface MachineRow {
  id: number;
  orgId: string;
  name: string;
  serialNo: string | null;
  locationId: number | null;
  keyHash: string;
  keyPrefix: string;
  address: string | null;
  port: number | null;
  active: boolean;
  lastSeenAt: string | null;
  punchCount: number | null;
}

const LOCATION_COLS = (db: Db) =>
  db`id, org_id, name, address, lat, lng, radius_m, active, qr_secret`;
const MACHINE_COLS = (db: Db) =>
  db`id, org_id, name, serial_no, location_id, key_hash, key_prefix, address, port, active, last_seen_at, punch_count`;

function locationView(l: LocationRow) {
  return {
    id: l.id,
    name: l.name,
    address: l.address,
    lat: l.lat,
    lng: l.lng,
    radius: l.radiusM,
    active: l.active
  };
}

/** LocalDateTime.toString() of a stored timestamp (no trailing zero seconds / fraction). */
function javaDateTime(ts: string | null): string | null {
  if (ts == null) return null;
  const [d, t] = ts.split('T');
  return t == null ? ts : `${d}T${javaTime(t)}`;
}

export function machineView(m: MachineRow) {
  return {
    id: m.id,
    name: m.name,
    serialNo: m.serialNo,
    locationId: m.locationId,
    address: m.address,
    port: m.port == null ? DEFAULT_MACHINE_PORT : m.port,
    keyPrefix: m.keyPrefix,
    active: m.active,
    lastSeenAt: javaDateTime(m.lastSeenAt),
    punchCount: m.punchCount == null ? 0 : m.punchCount
  };
}

export function syncView(
  org: Pick<
    OrganizationRow,
    'machineSyncMode' | 'machineSyncTimes' | 'machineSyncDays'
  >
) {
  return {
    mode: org.machineSyncMode == null ? 'AUTO' : org.machineSyncMode,
    times: org.machineSyncTimes == null ? [] : org.machineSyncTimes.split(','),
    days: org.machineSyncDays == null ? [] : org.machineSyncDays.split(',')
  };
}

export function methodsOf(
  org: Pick<OrganizationRow, 'checkInMethods'> | null
): string[] {
  const raw =
    org?.checkInMethods == null ? DEFAULT_METHODS : org.checkInMethods;
  const on = raw.split(',').map((s) => s.trim());
  return METHODS.filter((m) => on.includes(m));
}

function requireMethod(org: OrganizationRow, method: string, message: string) {
  if (!methodsOf(org).includes(method)) throw forbidden(message);
}

const hex = (bytes: number) => randomBytes(bytes).toString('hex');
export const sha256 = (s: string) =>
  createHash('sha256').update(s, 'utf8').digest('hex');

function distance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m.toFixed(0)} m`;
}

async function locationsOf(orgId: string, db: Db): Promise<LocationRow[]> {
  return (await db`select ${LOCATION_COLS(
    db
  )} from work_location where org_id = ${orgId} order by id asc`) as unknown as LocationRow[];
}

async function machinesOf(orgId: string, db: Db): Promise<MachineRow[]> {
  return (await db`select ${MACHINE_COLS(
    db
  )} from attendance_machine where org_id = ${orgId} order by id asc`) as unknown as MachineRow[];
}

async function ownLocation(
  orgId: string,
  id: number,
  db: Db
): Promise<LocationRow | null> {
  const [l] = await db`select ${LOCATION_COLS(
    db
  )} from work_location where id = ${id} and org_id = ${orgId}`;
  return (l as unknown as LocationRow) ?? null;
}

async function ownMachine(
  orgId: string,
  id: number,
  db: Db
): Promise<MachineRow> {
  const [m] = await db`select ${MACHINE_COLS(
    db
  )} from attendance_machine where id = ${id} and org_id = ${orgId}`;
  if (!m) throw notFound('Machine not found.');
  return m as unknown as MachineRow;
}

/** Companies set up before locations existed keep their single office as the first location. */
async function migrateLegacyOffice(
  org: OrganizationRow,
  db: Db
): Promise<void> {
  if (org.lat == null || org.lng == null) return;
  const [any] =
    await db`select 1 from work_location where org_id = ${org.id} limit 1`;
  if (any) return;
  const radius = org.range == null ? 100 : Math.max(20, Math.round(org.range));
  await db`
    insert into work_location (org_id, name, lat, lng, radius_m, active, qr_secret, created_at)
    values (${org.id}, 'Main office', ${org.lat}, ${
      org.lng
    }, ${radius}, true, ${hex(32)}, ${nowLocal()})`;
}

// ------------------------------------------------------------------ overview / settings

/** GET /setup: allowed methods, locations, machines and the machine sync schedule. */
export async function overview(p: Principal) {
  await requirePermission(p, PERM);
  return sql.begin(async (tx) => {
    const org = await organization(p, tx);
    await migrateLegacyOffice(org, tx);
    return {
      methods: methodsOf(org),
      locations: (await locationsOf(org.id, tx)).map(locationView),
      machines: (await machinesOf(org.id, tx)).map(machineView),
      machineSync: syncView(org)
    };
  });
}

/** PUT /methods { methods }. */
export async function setMethods(p: Principal, methods: string[]) {
  await requirePermission(p, PERM);
  const clean = METHODS.filter((m) => methods.includes(m));
  if (clean.length === 0)
    throw badRequest('Keep at least one way to check in.');
  await organization(p);
  await sql`update organization set check_in_methods = ${clean.join(
    ','
  )} where id = ${companyId(p)}`;
  return { methods: clean };
}

// ------------------------------------------------------------------ locations

/** POST /locations (id null) and PUT /locations/{id}. */
export async function saveLocation(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const existing = id == null ? null : await ownLocation(orgId, id, tx);
    if (id != null && !existing) throw notFound('Location not found.');
    const name = str(body.name);
    if (name == null) throw badRequest('Give the location a name.');
    if (name.length > 120) throw badRequest('The name is too long.');
    const lat = num(body.lat),
      lng = num(body.lng);
    if (lat == null || lng == null)
      throw badRequest(
        'Set the location on the map or use your current location.'
      );
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180)
      throw badRequest('Those coordinates are not valid.');
    const radius = num(body.radius);
    if (radius == null || radius < 20 || radius > 5000)
      throw badRequest('The range must be between 20 and 5000 meters.');
    let address = str(body.address);
    if (address != null && address.length > 300)
      address = address.substring(0, 300);
    const radiusM = Math.round(radius);
    const active =
      'active' in body
        ? body.active === true
        : existing
        ? existing.active
        : true;
    let row;
    if (existing) {
      [row] = await tx`
        update work_location set name = ${name}, address = ${address}, lat = ${lat}, lng = ${lng}, radius_m = ${radiusM},
          active = ${active}, qr_secret = coalesce(qr_secret, ${hex(32)})
        where id = ${existing.id} returning ${LOCATION_COLS(tx)}`;
    } else {
      [row] = await tx`
        insert into work_location (org_id, name, address, lat, lng, radius_m, active, qr_secret, created_at)
        values (${orgId}, ${name}, ${address}, ${lat}, ${lng}, ${radiusM}, ${active}, ${hex(
          32
        )}, ${nowLocal()})
        returning ${LOCATION_COLS(tx)}`;
    }
    return locationView(row as unknown as LocationRow);
  });
}

/** DELETE /locations/{id}: machines standing there keep working without a place. */
export async function deleteLocation(p: Principal, id: number): Promise<void> {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  await sql.begin(async (tx) => {
    const loc = await ownLocation(orgId, id, tx);
    if (!loc) throw notFound('Location not found.');
    await tx`update attendance_machine set location_id = null where org_id = ${orgId} and location_id = ${id}`;
    await tx`delete from work_location where id = ${id}`;
  });
}

function sign(
  loc: Pick<LocationRow, 'id' | 'qrSecret'>,
  window: number
): string {
  return createHmac('sha256', Buffer.from(loc.qrSecret, 'utf8'))
    .update(`${loc.id}:${window}`, 'utf8')
    .digest()
    .subarray(0, 12)
    .toString('hex');
}

/** GET /locations/{id}/qr: the current code for the location's door screen (changes every 30 seconds). */
export async function qr(p: Principal, id: number) {
  await requirePermission(p, PERM);
  const loc = await ownLocation(companyId(p), id, sql);
  if (!loc) throw notFound('Location not found.');
  if (!loc.active) throw badRequest('This location is switched off.');
  const nowSec = Math.floor(Date.now() / 1000);
  const window = Math.floor(nowSec / QR_WINDOW_SECONDS);
  const next = (window + 1) * QR_WINDOW_SECONDS;
  return {
    token: `${loc.id}.${window}.${sign(loc, window)}`,
    location: loc.name,
    expiresInSeconds: next - Math.floor(Date.now() / 1000)
  };
}

// ------------------------------------------------------------------ machines

/** An IPv4 address or host name; blank clears it. */
function address(s: string | null): string | null {
  if (s == null) return null;
  if (s.length > 64 || !/^[A-Za-z0-9.\-]+$/.test(s))
    throw badRequest('Enter an address such as 192.168.1.20.');
  return s;
}

function port(o: unknown): number {
  if (o == null || o === '') return DEFAULT_MACHINE_PORT;
  const s = String(o).trim();
  if (
    !/^[+-]?\d+$/.test(s) ||
    !Number.isSafeInteger(Number(s)) ||
    Math.abs(Number(s)) > 2147483647
  ) {
    throw badRequest('The port must be a number.');
  }
  const n = Number(s);
  if (n < 1 || n > 65535)
    throw badRequest('The port must be between 1 and 65535.');
  return n;
}

function issueKey(): { key: string; keyHash: string; keyPrefix: string } {
  const key = 'cohr_m_' + hex(24);
  return { key, keyHash: sha256(key), keyPrefix: key.substring(0, 12) };
}

/** POST /machines (id null; the reply carries the key once) and PUT /machines/{id}. */
export async function saveMachine(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const create = id == null;
    const m = create ? null : await ownMachine(orgId, id!, tx);
    const name = str(body.name);
    if (name == null) throw badRequest('Give the machine a name.');
    const cleanName = name.length > 120 ? name.substring(0, 120) : name;
    const serial = str(body.serialNo);
    const serialNo =
      serial == null
        ? null
        : serial.length > 120
        ? serial.substring(0, 120)
        : serial;
    let locationId: number | null = null;
    if (!(body.locationId == null || body.locationId === '')) {
      locationId = longOf(body.locationId);
      if (locationId == null) throw serverError(); // Long.valueOf failed: Spring answered 500
      if (!(await ownLocation(orgId, locationId, tx)))
        throw notFound('Location not found.');
    }
    const addr =
      'address' in body ? address(str(body.address)) : m?.address ?? null;
    const prt = 'port' in body || create ? port(body.port) : m!.port;
    const active =
      'active' in body ? body.active === true : m ? m.active : true;
    let row;
    let key: string | null = null;
    if (create) {
      const k = issueKey();
      key = k.key;
      [row] = await tx`
        insert into attendance_machine (org_id, name, serial_no, location_id, key_hash, key_prefix, address, port,
                                        active, punch_count, created_at)
        values (${orgId}, ${cleanName}, ${serialNo}, ${locationId}, ${
          k.keyHash
        }, ${k.keyPrefix}, ${addr}, ${prt},
                ${active}, 0, ${nowLocal()})
        returning ${MACHINE_COLS(tx)}`;
    } else {
      [row] = await tx`
        update attendance_machine set name = ${cleanName}, serial_no = ${serialNo}, location_id = ${locationId},
          address = ${addr}, port = ${prt}, active = ${active}
        where id = ${m!.id} returning ${MACHINE_COLS(tx)}`;
    }
    const view: Record<string, unknown> = machineView(
      row as unknown as MachineRow
    );
    if (key != null) view.key = key;
    return view;
  });
}

/** POST /machines/{id}/key: a new key; the old one stops working. */
export async function rotateMachineKey(p: Principal, id: number) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  const m = await ownMachine(orgId, id, sql);
  const k = issueKey();
  const [row] = await sql`
    update attendance_machine set key_hash = ${k.keyHash}, key_prefix = ${
      k.keyPrefix
    }
    where id = ${m.id} returning ${MACHINE_COLS(sql)}`;
  return { ...machineView(row as unknown as MachineRow), key: k.key };
}

/** InetAddress.isSiteLocalAddress() || isLinkLocalAddress(). */
function isOfficeAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    );
  }
  const v = ip.toLowerCase();
  return /^fe[89ab]/.test(v) || /^fe[c-f]/.test(v);
}

/**
 * POST /machines/{id}/test. Spring opened a TCP connection to the terminal. The API now runs on Vercel,
 * outside the office network, so it cannot; the address is still checked the same way, and the reply says
 * the office agent is what reads the terminal (its last successful read is lastSeenAt).
 */
export async function testMachine(p: Principal, id: number) {
  await requirePermission(p, PERM);
  const m = await ownMachine(companyId(p), id, sql);
  if (m.address == null) throw badRequest("Enter the machine's address first.");
  let ip = m.address;
  if (isIP(ip) === 0) {
    try {
      ip = (await dns.lookup(m.address)).address;
    } catch {
      throw badRequest(`The address ${m.address} was not found.`);
    }
  }
  if (!isOfficeAddress(ip)) {
    throw badRequest(
      'Only office-network addresses (such as 192.168.x.x or 10.x.x.x) can be tested.'
    );
  }
  return {
    reachable: false,
    message:
      'The server is in the cloud and cannot reach the office network. The office agent reads this machine' +
      (m.lastSeenAt
        ? `; it last read it at ${javaDateTime(m.lastSeenAt)!
            .replace('T', ' ')
            .slice(0, 16)}.`
        : '; it has not read it yet.'),
    machine: machineView(m)
  };
}

/** PUT /machine-sync { mode: AUTO | CUSTOM, times: ["HH:mm"], days: ["MON", ...] }. */
export async function setMachineSync(
  p: Principal,
  body: Record<string, unknown>
) {
  await requirePermission(p, PERM);
  await organization(p);
  let mode = str(body.mode);
  mode = mode == null ? 'AUTO' : mode.toUpperCase();
  if (mode !== 'AUTO' && mode !== 'CUSTOM')
    throw badRequest('mode must be AUTO or CUSTOM.');
  const times = new Set<string>();
  if (Array.isArray(body.times)) {
    for (const o of body.times) {
      const t = str(o);
      if (t == null || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))
        throw badRequest('Times must look like 08:30.');
      times.add(t);
    }
  }
  if (times.size > 24) throw badRequest('Choose at most 24 times.');
  const days: string[] = [];
  if (Array.isArray(body.days)) {
    for (const d of WEEK_DAYS)
      if (body.days.some((o) => String(o).toUpperCase() === d)) days.push(d);
  }
  if (mode === 'CUSTOM' && times.size === 0)
    throw badRequest('Choose at least one time.');
  if (mode === 'CUSTOM' && days.length === 0)
    throw badRequest('Choose at least one day.');
  const sorted = [...times].sort();
  const [org] = await sql`
    update organization set machine_sync_mode = ${mode},
      machine_sync_times = ${sorted.length ? sorted.join(',') : null},
      machine_sync_days = ${days.length ? days.join(',') : null}
    where id = ${companyId(p)}
    returning machine_sync_mode, machine_sync_times, machine_sync_days`;
  return syncView(org as any);
}

/** DELETE /machines/{id}. */
export async function deleteMachine(p: Principal, id: number): Promise<void> {
  await requirePermission(p, PERM);
  const m = await ownMachine(companyId(p), id, sql);
  await sql`delete from attendance_machine where id = ${m.id}`;
}

// ------------------------------------------------------------------ punches

interface PunchUser {
  id: number;
  loginId: string;
  fullName: string | null;
  organizationId: string | null;
  defaultWorkHourSetId: number | null;
  startWorkTime: string | null;
  flexMinutes: number | null;
}

function punchUser(u: UserRow): PunchUser {
  return {
    id: u.id,
    loginId: u.loginId,
    fullName: u.fullName,
    organizationId: u.organizationId,
    defaultWorkHourSetId: u.defaultWorkHourSetId,
    startWorkTime: u.defaultWorkHour?.startWorkTime ?? null,
    flexMinutes: u.defaultWorkHour?.flexMinutes ?? null
  };
}

const lastOf = (scans: AttendanceScan[]) =>
  scans.length ? scans[scans.length - 1] : null;

/** GET /me: the signed-in person's check-in screen (methods, active locations, today's punches). */
export async function myStatus(p: Principal) {
  const me = await loadCurrentUser(p);
  const org = me.organizationId
    ? await loadOrganization(me.organizationId)
    : null;
  if (!org) throw serverError();
  const locations = (await locationsOf(org.id, sql))
    .filter((l) => l.active)
    .map((l) => ({
      id: l.id,
      name: l.name,
      lat: l.lat,
      lng: l.lng,
      radius: l.radiusM
    }));
  const day = await loadDay(me.id, todayLocal());
  return {
    methods: methodsOf(org),
    locations,
    today: day.scans.map((s) => ({
      time: javaTime(s.scanTime),
      status: s.scanStatus,
      source: s.source,
      place: s.sourceRef
    })),
    next: day.scans.length ? 'CHECK_OUT' : 'CHECK_IN',
    checkedOut:
      day.scans.length > 0 && lastOf(day.scans)!.scanStatus === 'CHECK_OUT'
  };
}

/**
 * The active company location the point is inside (radius plus `allowance` meters), or a clear error.
 * Exported for other check-in paths.
 */
export async function locationAt(
  org: OrganizationRow,
  lat: number,
  lng: number,
  allowance: number,
  db: Db = sql
) {
  await migrateLegacyOffice(org, db);
  let best: LocationRow | null = null;
  let bestOver = Number.MAX_VALUE,
    nearest = Number.MAX_VALUE;
  let nearestName: string | null = null;
  for (const l of await locationsOf(org.id, db)) {
    if (!l.active) continue;
    const d = calculateDistanceInMeters(l.lat, l.lng, lat, lng);
    const over = d - (l.radiusM + allowance);
    if (over <= 0 && over < bestOver) {
      best = l;
      bestOver = over;
    }
    if (d < nearest) {
      nearest = d;
      nearestName = l.name;
    }
  }
  if (nearestName == null)
    throw badRequest('Your company has not set up a check-in location yet.');
  if (best == null)
    throw badRequest(
      `You are ${distance(
        nearest
      )} from ${nearestName}. Move closer to check in.`
    );
  return locationView(best);
}

/** POST /mobile { lat, lng, accuracy, device }: phone (MOBILE) or desktop browser (WEB, device "computer"). */
export async function punchMobile(
  p: Principal,
  lat: number | null,
  lng: number | null,
  accuracy: number | null,
  device: string | null
) {
  const me = await loadCurrentUser(p);
  const org = me.organizationId
    ? await loadOrganization(me.organizationId)
    : null;
  if (!org) throw serverError();
  requireMethod(
    org,
    'MOBILE',
    'Checking in from your phone is switched off for your company.'
  );
  if (lat == null || lng == null)
    throw badRequest('Allow location access so we can see you are at work.');
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180)
    throw badRequest('Your location could not be read.');
  const maxAllowance = await ruleNum(
    org.id,
    'attendance',
    'gpsAllowanceMeters'
  );
  if (accuracy != null && accuracy > maxAllowance) {
    throw badRequest(
      `Your location is only accurate to about ${distance(
        accuracy
      )}. Check-in needs ${distance(maxAllowance)} or better: ` +
        'turn on precise location, or use your phone near a window.'
    );
  }
  const allowance = accuracy == null || accuracy < 0 ? 0 : accuracy;
  const best = await locationAt(org, lat, lng, allowance);
  return punch(
    punchUser(me),
    device != null && device.toLowerCase() === 'computer' ? 'WEB' : 'MOBILE',
    best.name
  );
}

/** POST /qr { token }: the code on the door screen proves the person is standing there. */
export async function punchQr(p: Principal, token: string | null) {
  const me = await loadCurrentUser(p);
  const org = me.organizationId
    ? await loadOrganization(me.organizationId)
    : null;
  if (!org) throw serverError();
  requireMethod(
    org,
    'QR',
    'Checking in with a QR code is switched off for your company.'
  );
  const parts = token == null ? [] : token.trim().split('.');
  if (parts.length !== 3)
    throw badRequest('This QR code is not a check-in code.');
  const id = /^[+-]?\d+$/.test(parts[0]) ? Number(parts[0]) : NaN;
  const window = /^[+-]?\d+$/.test(parts[1]) ? Number(parts[1]) : NaN;
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(window))
    throw badRequest('This QR code is not a check-in code.');
  const loc = await ownLocation(org.id, id, sql);
  if (!loc) throw badRequest('This QR code belongs to another company.');
  if (!loc.active)
    throw badRequest('Check-in at ' + loc.name + ' is switched off.');
  const now = Math.floor(Date.now() / 1000 / QR_WINDOW_SECONDS);
  if (window !== now && window !== now - 1)
    throw badRequest('This QR code has expired. Scan the screen again.');
  const expected = Buffer.from(sign(loc, window), 'utf8');
  const given = Buffer.from(parts[2], 'utf8');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    throw badRequest('This QR code is not a check-in code.');
  }
  return punch(punchUser(me), 'QR', loc.name);
}

/** A machine (or the office agent) authenticated by its X-Machine-Key header. */
export async function machineByKey(
  key: string | null,
  db: Db = sql
): Promise<{ machine: MachineRow; org: OrganizationRow }> {
  if (key == null || key.trim() === '')
    throw unauthorized('Machine key missing.');
  const [m] = await db`select ${MACHINE_COLS(
    db
  )} from attendance_machine where key_hash = ${sha256(key.trim())}`;
  if (!m) throw unauthorized('Unknown machine key.');
  const machine = m as unknown as MachineRow;
  if (!machine.active) throw forbidden('This machine is switched off.');
  const org = await loadOrganization(machine.orgId, db);
  if (!org) throw forbidden('Company not found.');
  return { machine, org };
}

/** Local date-time "yyyy-MM-ddTHH:mm[:ss]" → comparable seconds (the zone does not matter for differences). */
function localSeconds(dt: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(dt);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(
    Number
  );
  if (mo < 1 || mo > 12 || h > 23 || mi > 59 || s > 59) return null;
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const back = new Date(ms);
  if (back.getUTCDate() !== d || back.getUTCMonth() !== mo - 1) return null;
  return ms / 1000;
}

function fromLocalSeconds(s: number): string {
  return new Date(s * 1000).toISOString().slice(0, 19);
}

const nowSecondsLocal = () => localSeconds(nowLocal().slice(0, 19))!;

/**
 * POST /machine/punch (public, X-Machine-Key) { employeeId, time?, type? IN|OUT|AUTO }. The person is found by
 * sign-in ID or employee number in the machine's company. The time may be given (machines upload in batches
 * after being offline) but not in the future and not more than 7 days back.
 */
export async function punchMachine(
  key: string | null,
  body: Record<string, unknown>
) {
  const { machine, org } = await machineByKey(key);
  requireMethod(
    org,
    'MACHINE',
    'Machine check-in is switched off for this company.'
  );
  const employee = str(body.employeeId);
  if (employee == null) throw badRequest('employeeId is required.');
  const [found] = await sql`
    select u.id from users u where u.organization_id = ${org.id}
      and (u.login_id = ${employee} or lower(u.internal_id) = lower(${employee}))
    order by (u.login_id = ${employee}) desc, u.id asc limit 1`;
  if (!found) throw notFound('No employee ' + employee + ' in this company.');
  const [user] = await loadUsersForPunch([found.id]);
  if (user.activeStatus === 'N')
    throw badRequest('Employee ' + employee + ' is not active.');
  let at = nowSecondsLocal();
  const time = str(body.time);
  if (time != null) {
    const parsed = localSeconds(
      time.length > 19 ? time.substring(0, 19) : time
    );
    if (parsed == null)
      throw badRequest('time must look like 2026-12-10T08:01:30.');
    at = parsed;
    const now = nowSecondsLocal();
    if (at > now + 5 * 60) throw badRequest('time is in the future.');
    if (at < now - 7 * 86400) throw badRequest('time is more than 7 days ago.');
  }
  const status = parseStatus(str(body.type));
  return sql.begin(async (tx) => {
    await tx`
      update attendance_machine set last_seen_at = ${nowLocal()}, punch_count = coalesce(punch_count, 0) + 1
      where id = ${machine.id}`;
    const r = await punchAt(
      user,
      fromLocalSeconds(at),
      status,
      'MACHINE',
      machine.name,
      tx
    );
    r.employee = user.fullName ?? user.loginId;
    return r;
  });
}

function parseStatus(s: string | null): ScanStatus | null {
  if (s == null || s.toUpperCase() === 'AUTO') return null;
  const u = s.toUpperCase();
  if (u === 'IN' || u === 'CHECK_IN') return 'CHECK_IN';
  if (u === 'OUT' || u === 'CHECK_OUT') return 'CHECK_OUT';
  throw badRequest('type must be IN, OUT or AUTO.');
}

async function loadUsersForPunch(ids: number[], db: Db = sql) {
  const rows = await db`
    select u.id, u.login_id, u.full_name, u.organization_id, u.default_work_hour_set_id, u.active_status,
           h.start_work_time, h.flex_minutes
    from users u left join seting_hours h on h.id = u.default_work_hour_set_id
    where u.id in ${db(ids)}`;
  return rows as unknown as (PunchUser & { activeStatus: string | null })[];
}

async function punch(user: PunchUser, source: string, ref: string) {
  return sql.begin((tx) =>
    punchAt(user, nowLocal().slice(0, 19), null, source, ref, tx)
  );
}

/** Whole seconds between two "HH:mm:ss[.f]" times (Duration.between(...).getSeconds(), absolute). */
function secondsApart(a: string, b: string): number {
  const fa = Number('0.' + (a.split('.')[1] ?? '0')),
    fb = Number('0.' + (b.split('.')[1] ?? '0'));
  return Math.abs(Math.trunc(secondsOf(b)! + fb - (secondsOf(a)! + fa)));
}

async function punchAt(
  user: PunchUser,
  at: string,
  forced: ScanStatus | null,
  source: string,
  ref: string,
  db: Db
): Promise<Record<string, unknown>> {
  const date = at.slice(0, 10);
  const time = at.slice(11, 19);
  const att = await loadDay(user.id, date, db, {
    lock: true,
    orgId: user.organizationId,
    defaultWorkHourSetId: user.defaultWorkHourSetId
  });
  const last = lastOf(att.scans);
  const r: Record<string, unknown> = {};
  // The repeat window stops a QR code or a machine counting one scan twice. The app's check-in button needs a
  // press and hold, so a punch from it is always meant.
  const fromAppButton = source === 'WEB' || source === 'MOBILE';
  const repeatWindow = fromAppButton
    ? 0
    : Math.round(
        await ruleNum(user.organizationId, 'attendance', 'duplicateSeconds', db)
      );
  if (last != null && secondsApart(last.scanTime, time) < repeatWindow) {
    r.status = last.scanStatus;
    r.time = javaTime(last.scanTime);
    r.place = ref;
    r.duplicate = true;
    r.retryAt = javaTime(hms(secondsOf(last.scanTime)! + repeatWindow));
    return r;
  }
  // One check-in a day: the first punch checks in, every later one checks out (the last check-out counts).
  const status: ScanStatus =
    forced != null ? forced : last == null ? 'CHECK_IN' : 'CHECK_OUT';
  att.scans.push({
    scanTime: time,
    scanStatus: status,
    source,
    sourceRef: ref
  });
  await saveDay(att, db);
  if (status === 'CHECK_IN' && last == null) lateness(user, time, r);
  r.status = status;
  r.time = javaTime(time);
  r.place = ref;
  r.duplicate = false;
  return r;
}

/** Same rule as the reports: after the start (plus a flexible window) is late; after 12:00 or the window's end, missed. */
function lateness(user: PunchUser, time: string, r: Record<string, unknown>) {
  if (user.startWorkTime == null) return;
  const raw =
    user.startWorkTime.length === 5
      ? user.startWorkTime + ':00'
      : user.startWorkTime;
  if (!/^\d{2}:\d{2}:\d{2}$/.test(raw)) return;
  let start = secondsOf(raw);
  if (start == null) return;
  if (user.flexMinutes != null) start = (start + user.flexMinutes * 60) % 86400;
  const noon = 12 * 3600;
  const missedAfter = start > noon ? start : noon;
  const t = secondsOf(time)!;
  if (t > missedAfter) {
    r.lateness = 'MISSED';
    r.limit = javaTime(hms(missedAfter));
  } else if (t > start) {
    r.lateness = 'LATE';
    r.limit = javaTime(hms(start));
  }
}

// ------------------------------------------------------------------ machine imports (office agent)

/**
 * importMachineScans: adds punches read from a terminal for one person, per day. A punch within the repeat
 * window of any scan already recorded that day is skipped, so reading the same terminal again never adds it
 * twice. Scans stay in time order and the first of the day is the check-in. Returns how many were added.
 */
export async function importMachineScans(
  user: {
    id: number;
    organizationId: string | null;
    defaultWorkHourSetId: number | null;
  },
  days: Map<string, string[]>,
  ref: string,
  db: Db
): Promise<number> {
  if (days.size === 0) return 0;
  const keys = [...days.keys()].sort();
  const existing = await loadDays(user.id, keys[0], keys[keys.length - 1], db);
  const window = Math.max(
    1,
    Math.round(
      await ruleNum(user.organizationId, 'attendance', 'duplicateSeconds', db)
    )
  );
  let added = 0;
  for (const day of keys) {
    let att: AttendanceDay | undefined = existing.get(day);
    if (!att) {
      att = await loadDay(user.id, day, db, {
        lock: true,
        orgId: user.organizationId,
        defaultWorkHourSetId: user.defaultWorkHourSetId
      });
    }
    const n = addMachineScans(att, days.get(day)!, ref, window);
    if (n > 0) await saveDay(att, db);
    added += n;
  }
  return added;
}

export function addMachineScans(
  att: AttendanceDay,
  times: string[],
  ref: string,
  window: number
): number {
  const scans = att.scans;
  let added = 0;
  for (const raw of [...times].sort()) {
    const t = raw.slice(0, 8);
    if (scans.some((x) => secondsApart(x.scanTime, t) < window)) continue;
    let at = 0;
    while (at < scans.length && secondsOf(scans[at].scanTime)! <= secondsOf(t)!)
      at++;
    if (at === 0 && scans.length) scans[0].scanStatus = 'CHECK_OUT'; // no longer the first
    scans.splice(at, 0, {
      scanTime: t,
      scanStatus: at === 0 ? 'CHECK_IN' : 'CHECK_OUT',
      source: 'MACHINE',
      sourceRef: ref
    });
    added++;
  }
  return added;
}

/** Terminal IDs are matched to employee number, then sign-in ID, ignoring case and leading zeros. */
export function terminalKey(id: string): string {
  let k = id.trim().toLowerCase();
  if (/^\d+$/.test(k)) k = k.replace(/^0+(?=\d)/, '');
  return k;
}

const MAX_BATCH = 5000;
const MAX_UNKNOWN_SHOWN = 100;

/**
 * POST /machine/punch with { punches: [{ employeeId, time }] } (X-Machine-Key): a batch read from a terminal by
 * the office agent (scripts/zk-agent), imported like Spring's "Sync now" did (MachineSyncService): matched to
 * active employees by employee number or sign-in ID, punches already recorded skipped, time order kept.
 * An empty batch only records that the agent read the terminal (lastSeenAt).
 */
export async function importMachineBatch(
  key: string | null,
  body: Record<string, unknown>
) {
  const { machine, org } = await machineByKey(key);
  const list = body.punches;
  if (!Array.isArray(list)) throw badRequest('punches must be a list.');
  if (list.length > MAX_BATCH)
    throw badRequest(`Send at most ${MAX_BATCH} punches at once.`);
  const now = nowSecondsLocal();
  const oldest = now - 400 * 86400;
  const people = await sql`
    select u.id, u.login_id, u.internal_id, u.organization_id, u.default_work_hour_set_id
    from users u where u.organization_id = ${org.id} and coalesce(u.active_status, 'Y') = 'Y'
    order by u.id asc`;
  const byKey = new Map<string, any>();
  for (const u of people)
    if (u.internalId != null && u.internalId.trim() !== '')
      if (!byKey.has(terminalKey(u.internalId)))
        byKey.set(terminalKey(u.internalId), u);
  for (const u of people)
    if (u.loginId != null && !byKey.has(terminalKey(u.loginId)))
      byKey.set(terminalKey(u.loginId), u);

  const byPerson = new Map<number, Map<string, string[]>>();
  const unknown = new Set<string>();
  let read = 0;
  for (const raw of list) {
    if (raw == null || typeof raw !== 'object')
      throw badRequest('Each punch needs employeeId and time.');
    const employee = str((raw as any).employeeId);
    const time = str((raw as any).time);
    if (employee == null || time == null)
      throw badRequest('Each punch needs employeeId and time.');
    const s = localSeconds(time.length > 19 ? time.substring(0, 19) : time);
    if (s == null) throw badRequest('time must look like 2026-12-10T08:01:30.');
    if (s < oldest || s > now + 5 * 60) continue;
    read++;
    const u = byKey.get(terminalKey(employee));
    if (!u) {
      unknown.add(employee);
      continue;
    }
    const dt = fromLocalSeconds(s);
    const days = byPerson.get(u.id) ?? new Map<string, string[]>();
    const day = dt.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), dt.slice(11, 19)]);
    byPerson.set(u.id, days);
  }
  const added = await sql.begin(async (tx) => {
    let n = 0;
    for (const [userId, days] of byPerson) {
      const u = people.find((x) => x.id === userId)!;
      n += await importMachineScans(
        {
          id: u.id,
          organizationId: u.organizationId,
          defaultWorkHourSetId: u.defaultWorkHourSetId
        },
        days,
        machine.name,
        tx
      );
    }
    await tx`
      update attendance_machine set last_seen_at = ${nowLocal()}, punch_count = coalesce(punch_count, 0) + ${n}
      where id = ${machine.id}`;
    return n;
  });
  const unknownIds = [...unknown].sort();
  return {
    read,
    added,
    unknown: unknownIds.length,
    unknownIds: unknownIds.slice(0, MAX_UNKNOWN_SHOWN)
  };
}

/**
 * GET /machine/config (public, X-Machine-Key): what the office agent needs to read this terminal — its
 * address and port, the company's machine sync schedule, and a pending "Sync now" request.
 */
export async function machineConfig(key: string | null) {
  const { machine, org } = await machineByKey(key);
  let syncRequestedAt: string | null = null;
  let syncPeriod: string | null = null;
  try {
    const [r] =
      await sql`select sync_requested_at, sync_period from attendance_machine where id = ${machine.id}`;
    syncRequestedAt = r?.syncRequestedAt ?? null;
    syncPeriod = r?.syncPeriod ?? null;
  } catch (e) {
    if ((e as { code?: string })?.code !== '42703') throw e; // columns from migration 20260102000003 missing
  }
  const site =
    machine.locationId == null
      ? null
      : (await ownLocation(org.id, machine.locationId, sql))?.name ?? null;
  return {
    machine: { ...machineView(machine), site },
    methods: methodsOf(org),
    machineSync: syncView(org),
    timeZone: env.timeZone,
    serverTime: nowLocal(),
    duplicateSeconds: Math.round(
      await ruleNum(org.id, 'attendance', 'duplicateSeconds')
    ),
    syncRequestedAt,
    syncPeriod
  };
}
