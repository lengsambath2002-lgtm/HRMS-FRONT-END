import { route } from '@/lib/server/route';
import { prepareExport } from '@/lib/server/platform/company-export-service';
import { pathParam } from '@/lib/server/account/route-helpers';

/** GET /api/platform/companies/{id}/export — a ZIP of CSV files with the company's data (streamed). */
export const GET = route(async (_req, { user, params }) => {
  const x = await prepareExport(user, pathParam(params, 'id'));
  return new Response(x.stream(), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="' + x.filename + '"'
    }
  });
});

export const maxDuration = 300;

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
