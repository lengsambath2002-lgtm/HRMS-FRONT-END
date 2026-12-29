import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { all } from '@/lib/server/core/company-rule-service';
import { context } from '@/lib/server/calendar/policy-context';

/**
 * GET /api/v1/rules[?include=context]: { leave, overtime, attendance, limits, canManage }; with include=context
 * also context: { leaveTypes, leavePeriod, jobTypes, schedules, checkIn } (each null when the caller may not read it).
 */
export const GET = route(async (req, { user }) => {
  let rules: Record<string, unknown> = await all(user);
  const include = req.nextUrl.searchParams.get('include');
  if (
    include != null &&
    include
      .split(',')
      .map((s) => s.trim())
      .some((s) => s.toLowerCase() === 'context')
  ) {
    rules = { ...rules, context: await context(user) };
  }
  return ok(rules, 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
