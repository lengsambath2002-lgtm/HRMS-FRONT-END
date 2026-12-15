/**
 * Demo answers for the merged and batch endpoints (HRMS-BACK-END docs/api-merge-2026-12.md).
 * Each part is answered by the demo route of the endpoint it replaces, called as the same user,
 * so the numbers always match the single endpoints. A part that fails is null, as on the server.
 */
import { dispatch, fail, ok, route, Ctx } from '../core';
import { me } from '../people';
import { pendingFormsFor } from './forms';

/** Payload of another demo route for the same user, or null when it fails (403, 404 ...). */
async function part(
  ctx: Ctx,
  url: string,
  params?: Record<string, any>
): Promise<any> {
  const r = await dispatch('GET', url, { params, auth: ctx.auth });
  return r.status < 400 && r.data?.status !== false
    ? r.data?.payload ?? null
    : null;
}

const day = (d: Date) => d.toISOString().split('T')[0];
const shift = (months: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d;
};

async function badgeCounts(ctx: Ctx, q: Record<string, string>) {
  const access = await part(ctx, '/v1/me/access');
  const hr = access?.baseRole === 'HR_ADMIN';
  const manager = hr || access?.baseRole === 'MANAGER_ADMIN';
  const hrCounts = hr ? await part(ctx, '/v1/auth/badge-counts') : null;
  const total = async (url: string, startDate: string, endDate: string) => {
    if (!manager) return null;
    const p = await part(ctx, url, {
      startDate,
      endDate,
      page: 0,
      size: 1,
      sortDirection: 'DESC'
    });
    return p ? Number(p.total_count) || 0 : null;
  };
  return {
    pendingSignups: hrCounts ? hrCounts.pendingSignups ?? 0 : null,
    lockedAccounts: hrCounts ? hrCounts.lockedAccounts ?? 0 : null,
    pendingProfileChanges: hrCounts
      ? hrCounts.pendingProfileChanges ?? 0
      : null,
    pendingLeave: await total(
      '/team/leave-requests',
      q.leaveStartDate || day(shift(-1)),
      q.leaveEndDate || day(shift(1))
    ),
    pendingOvertime: await total(
      '/team/overtime-requests',
      q.overtimeStartDate || day(shift(-1)),
      q.overtimeEndDate || day(new Date())
    ),
    pendingForms: pendingFormsFor(me(ctx.userId))
  };
}

route('GET', '/v1/me/badge-counts', (ctx) => badgeCounts(ctx, ctx.query));

route('GET', '/v1/me/bootstrap', async (ctx) => {
  const [session, user, access, branding, approvers, checkinToday, badges] =
    await Promise.all([
      part(ctx, '/v1/session'),
      part(ctx, '/summary/logInUser'),
      part(ctx, '/v1/me/access'),
      part(ctx, '/v1/company/branding'),
      part(ctx, '/summary/getManagerApprover', { requestType: 'LEAVE' }),
      part(ctx, '/v1/checkin/me'),
      badgeCounts(ctx, ctx.query).catch(() => null)
    ]);
  return { session, user, access, branding, approvers, checkinToday, badges };
});

route('GET', '/v1/me/home', async (ctx) => {
  const q = ctx.query;
  const now = new Date();
  const year = Number(q.year) || now.getFullYear();
  const month = Number(q.month) || now.getMonth() + 1;
  if (month < 1 || month > 12) return fail(400, 'month must be 1-12');
  const monthYear = Number(q.monthYear) || year;
  const from = q.from || day(now);
  const to = q.to || from;
  if (to < from) return fail(400, '"to" must not be before "from"');
  const access = await part(ctx, '/v1/me/access');
  const roles: string[] = (await part(ctx, '/summary/logInUser'))?.roles || [];
  const hrOnly =
    (access?.baseRole === 'HR_ADMIN' || roles.includes('HR_ADMIN')) &&
    !roles.includes('MANAGER_ADMIN');
  const [
    summary,
    overtimeBalance,
    penalty,
    checkinToday,
    announcements,
    teamLeave
  ] = await Promise.all([
    part(ctx, '/summary', { year }),
    part(ctx, '/summary/overtime_balance', { month, year: monthYear }),
    part(ctx, '/summary/attendance-penalty', {
      startDate: q.penaltyFrom || `${year}-01-01`,
      endDate: q.penaltyTo || `${year}-12-31`
    }),
    part(ctx, '/v1/checkin/me'),
    part(
      ctx,
      hrOnly ? '/admin/announcements/all' : '/summary/announcements/all'
    ),
    part(ctx, '/leave/get/all/leave/team/calendar', {
      start_date: from,
      end_date: to,
      ...(q.dvsn_CD ? { dvsn_CD: q.dvsn_CD } : {})
    })
  ]);
  return {
    summary,
    overtimeBalance,
    penalty,
    checkinToday,
    announcements,
    teamLeave
  };
});

route('GET', '/v1/calendar', async (ctx) => {
  const { from, to, dvsn_CD } = ctx.query;
  if (!from || !to) return fail(400, 'from and to are required');
  if (to < from) return fail(400, '"to" must not be before "from"');
  const end = new Date(`${to}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  const [events, holidays, teamLeave] = await Promise.all([
    part(ctx, '/v1/calendar/events', { from, to: day(end) }),
    part(ctx, '/holidays/get/all/holidays', {
      start_date: from,
      end_date: to
    }),
    part(ctx, '/leave/get/all/leave/team/calendar', {
      start_date: from,
      end_date: to,
      ...(dvsn_CD ? { dvsn_CD } : {})
    })
  ]);
  return { events, holidays, teamLeave };
});

route('GET', '/admin/hourset/catalog', async (ctx) => {
  const [hourSets, workTypes] = await Promise.all([
    part(ctx, '/admin/hourset/getAllHourSet'),
    part(ctx, '/admin/WorkHour_set/AllWorkHOurs')
  ]);
  return { hourSets: hourSets || [], workTypes: workTypes || [] };
});

// ------------------------------------------------------------------ batches

type Item = { id: string; ok: boolean; error: string | null; result?: any };

async function batch<T>(
  ctx: Ctx,
  items: T[],
  idOf: (t: T) => string,
  call: (t: T) => Promise<{ status: number; data: any }>
): Promise<Item[] | ReturnType<typeof fail>> {
  if (!Array.isArray(items) || items.length < 1 || items.length > 200)
    return fail(400, 'Send between 1 and 200 items.');
  const access = await part(ctx, '/v1/me/access');
  if (access?.baseRole !== 'HR_ADMIN')
    return fail(403, 'You do not have permission to do this.');
  const out: Item[] = [];
  for (const item of items) {
    const r = await call(item);
    const okay = r.status < 400 && r.data?.status !== false;
    out.push({
      id: idOf(item),
      ok: okay,
      error: okay ? null : r.data?.message || 'Failed.',
      ...(okay && r.data?.payload != null ? { result: r.data.payload } : {})
    });
  }
  return out;
}

route('POST', '/v1/auth/approve-requests', async (ctx) => {
  const res = await batch(
    ctx,
    ctx.body,
    (b: any) => String(b?.userId ?? ''),
    (b: any) =>
      dispatch('POST', '/v1/auth/approve-request', {
        data: b,
        auth: ctx.auth
      })
  );
  if (!Array.isArray(res)) return res;
  return ok(
    res,
    `${res.filter((r) => r.ok).length} of ${res.length} approved.`
  );
});

route('POST', '/v1/auth/reset-locks', async (ctx) => {
  const res = await batch(
    ctx,
    ctx.body,
    (id: any) => String(id ?? ''),
    (id: any) =>
      String(id ?? '').trim()
        ? dispatch(
            'DELETE',
            `/v1/auth/reset-lock/${encodeURIComponent(String(id))}`,
            { auth: ctx.auth }
          )
        : Promise.resolve(fail(400, 'Empty user ID.'))
  );
  if (!Array.isArray(res)) return res;
  return ok(
    res.map(({ result, ...r }) => r),
    `${res.filter((r) => r.ok).length} of ${res.length} unlocked.`
  );
});

// --------------------------------------------------------- attendance reminders

route('POST', '/v1/rules/attendance/reminders/run', async (ctx) => {
  const access = await part(ctx, '/v1/me/access');
  const allowed =
    access?.baseRole === 'HR_ADMIN' ||
    (access?.permissions || []).includes('attendance.policy');
  if (!allowed) return fail(403, 'You do not have permission to do this.');
  // the demo sends no notifications, so none are due
  return ok({ sent: 0 }, '0 reminder(s) sent.');
});
