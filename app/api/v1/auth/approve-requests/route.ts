import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as approval from '@/lib/server/platform/signup-approval-service';
import * as admin from '@/lib/server/account/account-admin-service';
import * as batch from '@/lib/server/account/batch-results';
import { badRequest } from '@/lib/server/http';
import { jsonArray } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/approve-requests — [HR] approve several sign-up requests; {id, ok, error, result} per item. */
export const POST = route(async (req, { user }) => {
  const employees = (await jsonArray(
    req
  )) as (approval.KosignUserBody | null)[];
  batch.requireSize(employees);
  await admin.assertHrAdmin(user);
  // The same login ID twice: only the first is approved, the repeat is reported as a duplicate.
  const seen = new Set<string>();
  const results = await batch.run(
    employees,
    (e) => (e?.userId == null ? null : String(e.userId)),
    async (e) => {
      const key =
        e!.userId == null ? '' : String(e!.userId).trim().toLowerCase();
      if (key !== '') {
        if (seen.has(key)) throw badRequest('Duplicate.');
        seen.add(key);
      }
      return approval.approve(user, e);
    }
  );
  return ok(
    results,
    batch.okCount(results) + ' of ' + results.length + ' approved.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
