import 'server-only';
import { sql, type Db } from '../db';
import { createDefaultSchedule } from './company-settings';

/**
 * Port of common/tenant/TenantSettingsBootstrap. Spring ran it at every startup; on Vercel there is no
 * startup hook, so:
 *  - ensureTenantSettings(orgId): the per-company part, run on first use (loadCurrentUser calls it,
 *    once per server instance per company): standard leave types exist, the company has work hours.
 *  - migrateSharedSettings(): the one-time move of old company-less rows into companies, for a person
 *    to run once after the data copy if needed (the live database already went through it at Spring
 *    startup). The DDL part (dropping old shared unique constraints) is not ported: those constraints
 *    are not in supabase/migrations.
 */

const STANDARD_LEAVE_TYPES: [string, string, number, string][] = [
  ['ANNUAL_LEAVE', 'Annual Leave', 18.0, 'Annual leave'],
  [
    'SICK_LEAVE',
    'Sick Leave',
    7.0,
    'Sick leave (Sick 3 days up with a certificate from the hospital)'
  ],
  [
    'SPECIAL_LEAVE',
    'Special Leave',
    7.0,
    'Special leave: deduct from AL first (Married, wife gives birth, immediate family passed away)'
  ],
  [
    'MATERNITY_LEAVE',
    'Maternity Leave',
    0.0,
    '90 days, given when needed (not a yearly balance)'
  ],
  ['WORK_RELATED_LEAVE', 'Work Related Leave', 0.0, 'Work related leave']
];

/** Seeds the standard leave types when the table is empty. */
export async function seedLeaveTypes(db: Db = sql): Promise<void> {
  const [r] = await db`select count(*)::int as n from leave_type`;
  if (r.n > 0) return;
  for (const [id, name, days, description] of STANDARD_LEAVE_TYPES) {
    await db`
      insert into leave_type (id, name, default_balance_day, description)
      values (${id}, ${name}, ${days}, ${description}) on conflict (id) do nothing`;
  }
  console.info(
    `[core] seeded ${STANDARD_LEAVE_TYPES.length} standard leave types`
  );
}

const done = new Map<string, Promise<void>>();

/**
 * Makes sure a company is ready (leave types seeded, at least one hour set). Runs once per server
 * instance per company; never throws (failures are logged and retried on the next call).
 */
export function ensureTenantSettings(
  orgId: string | null | undefined
): Promise<void> {
  if (!orgId) return Promise.resolve();
  const hit = done.get(orgId);
  if (hit) return hit;
  const run = (async () => {
    try {
      await seedLeaveTypes();
      const [h] =
        await sql`select 1 from seting_hours where org_id = ${orgId} limit 1`;
      if (!h) await createDefaultSchedule(orgId);
    } catch (e) {
      done.delete(orgId);
      console.error(
        '[core] tenant settings check failed for a company:',
        (e as Error)?.message
      );
    }
  })();
  done.set(orgId, run);
  return run;
}

/** One-time move of company-less settings rows into companies (safe to repeat). */
export async function migrateSharedSettings(): Promise<void> {
  await sql.begin(async (tx) => {
    await seedLeaveTypes(tx);
    const orgs = (await tx`select id from organization order by id`).map(
      (r) => r.id as string
    );
    if (orgs.length === 0) return;
    const [fb] = await tx`
      select organization_id from users where organization_id is not null
      group by organization_id order by count(*) desc, organization_id limit 1`;
    const fallback: string = fb?.organizationId ?? orgs[0];

    // schedules without a company -> the company whose hours use them most
    for (const {
      id
    } of await tx`select id from work_hour_set where org_id is null`) {
      const [o] = await tx`
        select u.organization_id from users u join seting_hours h on u.default_work_hour_set_id = h.id
        where h.work_hour_set_id = ${id} and u.organization_id is not null
        group by 1 order by count(*) desc limit 1`;
      await tx`update work_hour_set set org_id = ${
        o?.organizationId ?? fallback
      } where id = ${id}`;
    }
    // hours without a company -> the company whose employees use them most
    for (const {
      id
    } of await tx`select id from seting_hours where org_id is null`) {
      const [o] = await tx`
        select organization_id from users where default_work_hour_set_id = ${id} and organization_id is not null
        group by 1 order by count(*) desc limit 1`;
      let owner: string | null = o?.organizationId ?? null;
      if (!owner) {
        const [w] = await tx`
          select w.org_id from seting_hours h join work_hour_set w on w.id = h.work_hour_set_id
          where h.id = ${id} and w.org_id is not null`;
        owner = w?.orgId ?? fallback;
      }
      await tx`update seting_hours set org_id = ${owner} where id = ${id}`;
    }
    await tx`
      update seting_hours h set work_hour_set_id = null from work_hour_set w
      where w.id = h.work_hour_set_id and w.org_id <> h.org_id`;

    // employees using another company's hours get a copy in their own company
    const rows = await tx`
      select distinct u.organization_id as org, h.id as hid, h.start_work_time as s, h.end_work_time as e
      from users u join seting_hours h on u.default_work_hour_set_id = h.id
      where u.organization_id is not null and h.org_id <> u.organization_id`;
    for (const r of rows) {
      const [t] = await tx`
        select id from seting_hours where org_id = ${r.org} and start_work_time = ${r.s} and end_work_time = ${r.e}
        order by id limit 1`;
      let target: number = t?.id;
      if (target == null) {
        const created = await createDefaultSchedule(r.org, tx);
        await tx`update seting_hours set start_work_time = ${r.s}, end_work_time = ${r.e} where id = ${created.id}`;
        target = created.id;
      }
      await tx`
        update users set default_work_hour_set_id = ${target}
        where organization_id = ${r.org} and default_work_hour_set_id = ${r.hid}`;
    }
    for (const org of orgs) {
      const [h] =
        await tx`select 1 from seting_hours where org_id = ${org} limit 1`;
      if (!h) await createDefaultSchedule(org, tx);
    }

    // holidays and working days without a company are copied into every company
    const [hol] =
      await tx`select count(*)::int as n from public_holidays where org_id is null`;
    if (hol.n > 0) {
      for (const org of orgs) {
        await tx`
          insert into public_holidays (name, day, date, org_id)
          select name, day, date, ${org} from public_holidays p where p.org_id is null
            and not exists (select 1 from public_holidays q where q.org_id = ${org} and q.date = p.date)`;
      }
      await tx`delete from public_holidays where org_id is null`;
    }
    const [mon] =
      await tx`select count(*)::int as n from month_working_days where org_id is null`;
    if (mon.n > 0) {
      for (const org of orgs) {
        await tx`
          insert into month_working_days (year, month, working_days, org_id)
          select year, month, working_days, ${org} from month_working_days m where m.org_id is null
            and not exists (select 1 from month_working_days n where n.org_id = ${org} and n.year = m.year and n.month = m.month)`;
      }
      await tx`delete from month_working_days where org_id is null`;
    }

    // contracts without a company -> the company that uses them most; others get a copy
    for (const {
      id
    } of await tx`select id from contract where org_id is null`) {
      const users = (
        await tx`
        select organization_id from users where contract_id = ${id} and organization_id is not null
        group by 1 order by count(*) desc`
      ).map((r) => r.organizationId as string);
      await tx`update contract set org_id = ${
        users[0] ?? fallback
      } where id = ${id}`;
      for (const other of users.slice(1)) {
        const [copy] = await tx`
          insert into contract (name, start_date, end_date, org_id)
          select name, start_date, end_date, ${other} from contract where id = ${id} returning id`;
        await tx`update users set contract_id = ${copy.id} where contract_id = ${id} and organization_id = ${other}`;
      }
    }
  });
}
