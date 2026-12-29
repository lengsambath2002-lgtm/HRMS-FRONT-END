import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import { intParam, optionalParam } from '@/lib/server/account/route-helpers';

/**
 * GET /api/platform/companies?status — all companies; with page (from 0): one page {content, pagination},
 * optional q (name, code or email) and size (default 20, max 100).
 */
export const GET = route(async (req, { user }) => {
  const status = optionalParam(req, 'status');
  const page = intParam(req, 'page', null);
  const size = intParam(req, 'size', 20);
  if (page == null) return ok(await company.listCompanies(user, status), 'OK');
  return ok(
    await company.searchCompanies(
      user,
      status,
      optionalParam(req, 'q'),
      page,
      size
    ),
    'OK'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
