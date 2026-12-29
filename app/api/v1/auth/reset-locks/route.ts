import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';
import * as batch from '@/lib/server/account/batch-results';
import { badRequest } from '@/lib/server/http';
import { jsonArray } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/reset-locks — [HR] unlock several accounts; {id, ok, error} per ID. */
export const POST = route(async (req, { user }) => {
  const ids = (await jsonArray(req)).map((x) => (x == null ? null : String(x)));
  batch.requireSize(ids);
  await admin.assertHrAdmin(user);
  const results = await batch.run(
    ids,
    (id) => id,
    async (id) => {
      if (id!.trim() === '') throw badRequest('Empty user ID.');
      await admin.resetLock(user, id!);
      return null;
    }
  );
  return ok(
    results,
    batch.okCount(results) + ' of ' + results.length + ' unlocked.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
