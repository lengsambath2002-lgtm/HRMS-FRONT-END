import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { requirePermission } from '../core/role-service';
import { dayName, isValidIsoDate } from './util';

/**
 * Port of calendar/service/PublicHolidayService: each company's public holidays (table public_holidays,
 * dates as "yyyy-MM-dd" strings), synced per year from Calendarific.
 *
 * Env: CALENDARIFIC_API_KEY, CALENDARIFIC_API_URL (default https://calendarific.com/api/v2/holidays).
 */

const CAMBODIA_COUNTRY_CODE = 'KH';

export interface PublicHoliday {
  id: number;
  name: string | null;
  day: string | null;
  date: string | null;
  orgId: string | null;
}

/** Calendarific could not be reached or answered oddly (Java RestClientException / IllegalStateException). */
export class CalendarificError extends Error {
  constructor(
    message: string,
    public readonly httpStatus?: number
  ) {
    super(message);
  }
}

function calendarificUrl(): string {
  return (
    process.env.CALENDARIFIC_API_URL ||
    'https://calendarific.com/api/v2/holidays'
  ).trim();
}

/** The company's public holidays between two dates inclusive (yyyy-MM-dd), by date. */
export async function getAllCambodiaPublicHolidayBetween(
  p: Principal,
  startDate: string,
  endDate: string
): Promise<PublicHoliday[]> {
  const rows = await sql`
    select id, name, day, date, org_id from public_holidays
    where org_id = ${p.orgId} and date between ${startDate} and ${endDate}
    order by date asc`;
  return rows.map(toJson);
}

/**
 * Syncs Cambodia's public holidays of the year from Calendarific (holidays.manage). Replaces the company's
 * entries of that year. Throws CalendarificError when the service fails (the controller answers 502).
 */
export async function syncHolidaysForYear(
  p: Principal,
  year: number
): Promise<PublicHoliday[]> {
  await requirePermission(p, 'holidays.manage');
  const url = new URL(calendarificUrl());
  url.searchParams.set('api_key', process.env.CALENDARIFIC_API_KEY || '');
  url.searchParams.set('country', CAMBODIA_COUNTRY_CODE);
  url.searchParams.set('year', String(year));

  let response: any;
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok)
      throw new CalendarificError('HttpStatusCodeException', res.status);
    response = await res.json();
  } catch (e) {
    if (e instanceof CalendarificError) throw e;
    throw new CalendarificError((e as Error)?.name ?? 'RestClientException');
  }
  if (
    response == null ||
    typeof response !== 'object' ||
    !('response' in response)
  ) {
    throw new CalendarificError('IllegalStateException');
  }
  const holidays = response.response?.holidays;
  if (!Array.isArray(holidays)) return [];

  const orgId = p.orgId;
  const toSave = holidays
    .filter((h: any) => !(Array.isArray(h?.type) && h.type.includes('Season')))
    .map((h: any) => {
      const iso = String(h?.date?.iso ?? '').substring(0, 10);
      if (!isValidIsoDate(iso))
        throw new CalendarificError('IllegalStateException');
      return {
        name: h?.name == null ? null : String(h.name),
        date: iso,
        day: dayName(iso)
      };
    });

  return sql.begin(async (tx) => {
    const deleted =
      await tx`delete from public_holidays where org_id = ${orgId} and date like ${
        String(year) + '%'
      }`;
    console.info(
      `[holidays] Syncing public holidays for year ${year}: removed ${deleted.count} existing`
    );
    const saved: PublicHoliday[] = [];
    for (const h of toSave) {
      const [r] = await tx`
        insert into public_holidays (name, date, day, org_id) values (${h.name}, ${h.date}, ${h.day}, ${orgId})
        returning id, name, day, date, org_id`;
      saved.push(toJson(r));
    }
    console.info(
      `[holidays] Synced ${saved.length} public holidays for year ${year}`
    );
    return saved;
  });
}

function toJson(r: any): PublicHoliday {
  return { id: r.id, name: r.name, day: r.day, date: r.date, orgId: r.orgId };
}
