import { route } from '@/lib/server/route';
import { ApiError, fail } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import {
  FileProcessingError,
  generateOvertimeExportExcel,
  processSalaryImport
} from '@/lib/server/salary/salary-import-service';
import { readSalaryForm, xlsxResponse } from '@/lib/server/salary/http';
import { parseSmartDate } from '@/lib/server/overtime/input';

/**
 * AdminSalaryImportController: POST /admin/salary-import/export-overtime (multipart "file", startDate, endDate):
 * Excel of the period's approved overtime with fees, only employees who have overtime.
 */
export const POST = route(async (req, { user }) => {
  const form = await readSalaryForm(req);
  await requirePermission(user, 'overtime.policy');
  const { file } = form;
  if (file == null || file.size === 0) return fail(400, 'File is required');
  const startDate = parseSmartDate(form.startDate);
  const endDate = parseSmartDate(form.endDate);
  if (!startDate || !endDate)
    return fail(400, 'Invalid date format. Expected: YYYY-MM-DD');
  try {
    const result = await processSalaryImport(user, file, startDate, endDate);
    const excel = await generateOvertimeExportExcel(result.validations);
    return xlsxResponse(
      excel,
      'monthly_overtime_' + startDate + '_' + endDate + '.xlsx'
    );
  } catch (e) {
    if (e instanceof FileProcessingError)
      return fail(500, 'Failed to process file: ' + e.message);
    if (e instanceof ApiError && e.status === 400) return fail(400, e.message);
    throw e;
  }
});

export const maxDuration = 60;

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
