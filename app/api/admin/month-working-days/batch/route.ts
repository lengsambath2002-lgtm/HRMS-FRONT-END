import { route } from '@/lib/server/route';
import { badRequest, envelope, ok, readJson } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import {
  createOrUpdateBatch,
  type MonthWorkingDaysItemDto
} from '@/lib/server/schedule/month-working-days-service';
import { IllegalArgument } from '@/lib/server/schedule/hour-set-service';
import { asObject } from '@/lib/server/attendance/util';

const UNREADABLE = 'The request could not be read. Check the data you sent.';

/** Jackson Integer: number or numeric string, null stays null. */
function integer(v: unknown): number | null {
  if (v == null) return null;
  const s = String(v).trim();
  if (typeof v === 'boolean' || typeof v === 'object' || !/^[+-]?\d+$/.test(s))
    throw badRequest(UNREADABLE);
  return Number(s);
}

/** AdminMonthWorkingDaysController PUT /admin/month-working-days/batch { year, months: [{ month, workingDays }] } */
export const PUT = route(async (req, { user }) => {
  const body = asObject(await readJson(req));
  const year = integer(body.year);
  let months: MonthWorkingDaysItemDto[] | null = null;
  if (body.months != null) {
    if (!Array.isArray(body.months)) throw badRequest(UNREADABLE);
    months = body.months.map((m: unknown) => {
      const o = m == null ? {} : (m as Record<string, unknown>);
      if (typeof o !== 'object') throw badRequest(UNREADABLE);
      return { month: integer(o.month), workingDays: integer(o.workingDays) };
    });
  }
  await requirePermission(user, 'overtime.policy');
  if (year == null)
    return envelope(
      { status: false, statusCode: 400, message: 'year is required' },
      400
    );
  try {
    return ok(await createOrUpdateBatch(user, year, months), 'Saved');
  } catch (e) {
    if (e instanceof IllegalArgument)
      return envelope(
        { status: false, statusCode: 400, message: e.message },
        400
      );
    throw e;
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
