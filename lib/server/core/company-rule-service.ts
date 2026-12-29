import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { nowLocal } from '../time';
import { has, requirePermission } from './role-service';

/**
 * Port of policy/service/CompanyRuleService: the leave, overtime and attendance rules a company can
 * change (company_rule rows "area.key" = value). Each rule has a default (what the app always did)
 * and limits. Read num(orgId, area, key) anywhere (cron included); all()/save() serve the policy screen.
 */

export interface Rule {
  area: 'leave' | 'overtime' | 'attendance';
  key: string;
  def: number;
  min: number;
  max: number;
}

/** attendance.penaltyMode */
export const PENALTY_OFF = 0;
export const PENALTY_WARN = 1;
export const PENALTY_DEDUCT = 2;

const r = (
  area: Rule['area'],
  key: string,
  def: number,
  min: number,
  max: number
): Rule => ({ area, key, def, min, max });

export const RULES: Rule[] = [
  r('leave', 'sickMinDays', 3, 0, 30),
  r('leave', 'specialMaxDays', 6, 0, 60),
  r('leave', 'advanceDays', 0, 0, 30),
  r('overtime', 'minHours', 1, 0.5, 4),
  r('overtime', 'weekdayNormalMaxHours', 2, 0, 2),
  r('overtime', 'weekdayExceptionalMaxHours', 3, 0, 3),
  r('attendance', 'duplicateSeconds', 60, 10, 600),
  r('attendance', 'gpsAllowanceMeters', 50, 0, 200),
  r('attendance', 'remindCheckInMinutes', 10, 0, 120),
  r('attendance', 'remindCheckOutMinutes', 15, 0, 120),
  r('attendance', 'penaltyMode', PENALTY_WARN, PENALTY_OFF, PENALTY_DEDUCT),
  r('attendance', 'lateGraceMinutes', 1, 0, 30),
  r('attendance', 'lateMinorCount', 4, 1, 31),
  r('attendance', 'lateMinorDays', 0.25, 0, 1),
  r('attendance', 'lateMidCount', 2, 1, 31),
  r('attendance', 'lateMidDays', 0.5, 0, 1),
  r('attendance', 'lateMajorDays', 0.5, 0, 1),
  r('attendance', 'missInDays', 0.5, 0, 1),
  r('attendance', 'missOutDays', 0.5, 0, 1),
  r('attendance', 'missBothDays', 1, 0, 1)
];

const WHOLE = new Set([
  'penaltyMode',
  'lateGraceMinutes',
  'lateMinorCount',
  'lateMidCount'
]);
export const AREAS = ['leave', 'overtime', 'attendance'] as const;
const PERMISSION: Record<string, string> = {
  leave: 'leave.policy',
  overtime: 'overtime.policy',
  attendance: 'attendance.policy'
};

function rule(area: string, key: string): Rule {
  const found = RULES.find((x) => x.area === area && x.key === key);
  if (!found) throw badRequest(`Unknown rule ${area}.${key}`);
  return found;
}

/** Double.parseDouble-ish: a finite number, else null. */
function parse(v: unknown): number | null {
  if (v == null) return null;
  const s = String(v).trim();
  if (s === '' || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[dDfF]?$/.test(s))
    return null;
  const n = Number(s.replace(/[dDfF]$/, ''));
  return Number.isFinite(n) ? n : null;
}

/** A number rule's value for a company (its own value, else the default). */
export async function num(
  orgId: string | null,
  area: string,
  key: string,
  db: Db = sql
): Promise<number> {
  const rl = rule(area, key);
  if (orgId == null) return rl.def;
  const [row] =
    await db`select rule_value from company_rule where org_id = ${orgId} and rule_key = ${
      area + '.' + key
    }`;
  if (!row) return rl.def;
  return parse(row.ruleValue) ?? rl.def;
}

/** All number rules of a company in one query: { "leave.sickMinDays": 3, ... }. */
export async function nums(
  orgId: string | null,
  db: Db = sql
): Promise<Record<string, number>> {
  const own = new Map<string, string>();
  if (orgId) {
    for (const row of await db`select rule_key, rule_value from company_rule where org_id = ${orgId}`) {
      own.set(row.ruleKey, row.ruleValue);
    }
  }
  const out: Record<string, number> = {};
  for (const rl of RULES)
    out[rl.area + '.' + rl.key] =
      parse(own.get(rl.area + '.' + rl.key)) ?? rl.def;
  return out;
}

/** { leave: {sickMinDays: 3, ..., notes, updatedAt, updatedBy}, overtime, attendance, limits, canManage }. */
export async function all(p: Principal) {
  const orgId = p.orgId;
  const own = new Map<string, string>();
  for (const row of await sql`select rule_key, rule_value from company_rule where org_id = ${orgId}`) {
    own.set(row.ruleKey, row.ruleValue);
  }
  const out: Record<string, unknown> = {};
  for (const area of AREAS) {
    const m: Record<string, unknown> = {};
    for (const rl of RULES) {
      if (rl.area !== area) continue;
      m[rl.key] = parse(own.get(area + '.' + rl.key)) ?? rl.def;
    }
    m.notes = own.get(area + '.notes') ?? '';
    m.updatedAt = own.get(area + '.updatedAt') ?? null;
    m.updatedBy = own.get(area + '.updatedBy') ?? null;
    out[area] = m;
  }
  const limits: Record<string, unknown> = {};
  for (const rl of RULES)
    limits[rl.area + '.' + rl.key] = {
      default: rl.def,
      min: rl.min,
      max: rl.max
    };
  out.limits = limits;
  const can: Record<string, boolean> = {};
  for (const a of AREAS) can[a] = await has(p, PERMISSION[a]);
  out.canManage = can;
  return out;
}

/** Java String.valueOf(double) for the values these rules take (whole numbers without ".0"). */
function trim(v: number): string {
  return Number.isInteger(v) ? String(v) : String(v);
}

function label(key: string): string {
  const labels: Record<string, string> = {
    sickMinDays: 'Minimum sick leave',
    specialMaxDays: 'Maximum special leave',
    minHours: 'Minimum overtime',
    weekdayNormalMaxHours: 'Normal weekday overtime',
    weekdayExceptionalMaxHours: 'Urgent weekday overtime',
    duplicateSeconds: 'Repeat punch window',
    gpsAllowanceMeters: 'GPS allowance',
    remindCheckInMinutes: 'Check-in reminder',
    remindCheckOutMinutes: 'Check-out reminder',
    advanceDays: 'Days in advance',
    penaltyMode: 'Late and missed check-ins',
    lateGraceMinutes: 'Grace period',
    lateMinorCount: 'Short lates per deduction',
    lateMinorDays: 'Days per short-late deduction',
    lateMidCount: 'Lates (15–60 min) per deduction',
    lateMidDays: 'Days per late (15–60 min) deduction',
    lateMajorDays: 'Days per late over 1 hour',
    missInDays: 'Days per missed check-in',
    missOutDays: 'Days per missed check-out',
    missBothDays: 'Days per day with no check-in or out'
  };
  return labels[key] ?? key;
}

async function put(db: Db, orgId: string, key: string, value: string) {
  await db`
    insert into company_rule (org_id, rule_key, rule_value) values (${orgId}, ${key}, ${value})
    on conflict (org_id, rule_key) do update set rule_value = excluded.rule_value`;
}

/** LocalDateTime.now().withNano(0).toString(): seconds are left out when they are zero. */
function isoNoNanos(): string {
  const s = nowLocal().substring(0, 19);
  return s.endsWith(':00') ? s.substring(0, 16) : s;
}

/** Saves one area's rules (numbers within limits, plus Markdown notes) and returns all(). */
export async function save(
  p: Principal,
  area: string,
  body: Record<string, unknown>
) {
  if (!(AREAS as readonly string[]).includes(area))
    throw notFound('Unknown policy.');
  const me = await requirePermission(p, PERMISSION[area]);
  const orgId = p.orgId;
  body = body ?? {};
  await sql.begin(async (tx) => {
    for (const rl of RULES) {
      if (rl.area !== area || !(rl.key in body)) continue;
      const v = parse(body[rl.key]);
      if (v == null) throw badRequest('Enter a number for every rule.');
      if (WHOLE.has(rl.key) && !Number.isInteger(v))
        throw badRequest(label(rl.key) + ' must be a whole number.');
      if (v < rl.min || v > rl.max) {
        throw badRequest(
          `${label(rl.key)} must be between ${trim(rl.min)} and ${trim(
            rl.max
          )}.`
        );
      }
      await put(tx, orgId, area + '.' + rl.key, trim(v));
    }
    if (
      area === 'overtime' &&
      (await num(orgId, area, 'weekdayExceptionalMaxHours', tx)) <
        (await num(orgId, area, 'weekdayNormalMaxHours', tx))
    ) {
      throw badRequest(
        'The urgent-work maximum cannot be lower than the normal maximum.'
      );
    }
    if ('notes' in body) {
      const notes = body.notes == null ? '' : String(body.notes);
      if (notes.length > 50_000) throw badRequest('The notes are too long.');
      await put(tx, orgId, area + '.notes', notes);
    }
    await put(tx, orgId, area + '.updatedAt', isoNoNanos());
    await put(
      tx,
      orgId,
      area + '.updatedBy',
      me.fullName != null && me.fullName.trim() !== ''
        ? me.fullName
        : me.loginId
    );
  });
  return all(p);
}
