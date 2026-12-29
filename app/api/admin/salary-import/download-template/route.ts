import { route } from '@/lib/server/route';
import { requirePermission } from '@/lib/server/core/role-service';
import { generateSalaryImportTemplate } from '@/lib/server/salary/salary-import-service';
import { xlsxResponse } from '@/lib/server/salary/http';

/** AdminSalaryImportController: GET /admin/salary-import/download-template (InternalId, Full Name, salary). */
export const GET = route(async (_req, { user }) => {
  await requirePermission(user, 'overtime.policy');
  let excel: Buffer;
  try {
    excel = await generateSalaryImportTemplate(user);
  } catch (e) {
    console.error('[salary-import] template failed', e);
    return new Response(null, { status: 500 });
  }
  return xlsxResponse(excel, 'salary_import_template.xlsx');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
