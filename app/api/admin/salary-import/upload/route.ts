import { route } from '@/lib/server/route';
import { ApiError, fail, ok } from '@/lib/server/http';
import { MAX_FILE_BYTES } from '@/lib/server/storage';
import { requirePermission } from '@/lib/server/core/role-service';
import {
  FileProcessingError,
  processSalaryImport
} from '@/lib/server/salary/salary-import-service';
import { readSalaryForm } from '@/lib/server/salary/http';
import { parseSmartDate } from '@/lib/server/overtime/input';

/**
 * AdminSalaryImportController: POST /admin/salary-import/upload (multipart "file", startDate, endDate as
 * YYYY-MM-DD). The salary file is only read, never stored.
 */
export const POST = route(async (req, { user }) => {
  const form = await readSalaryForm(req);
  await requirePermission(user, 'overtime.policy');
  const { file } = form;
  if (file == null || file.size === 0) return fail(400, 'File is required');
  if (file.size > MAX_FILE_BYTES) {
    return fail(
      413,
      'File is too large. The limit is ' +
        Math.floor(MAX_FILE_BYTES / (1024 * 1024)) +
        ' MB.'
    );
  }
  const startDate = parseSmartDate(form.startDate);
  const endDate = parseSmartDate(form.endDate);
  if (!startDate || !endDate)
    return fail(
      400,
      'Invalid date format. Expected: YYYY-MM-DD (e.g., 2025-10-16)'
    );
  try {
    const result = await processSalaryImport(user, file, startDate, endDate);
    return ok(result, result.message);
  } catch (e) {
    if (e instanceof FileProcessingError)
      return fail(500, 'Failed to process file: ' + e.message);
    if (e instanceof ApiError && e.status === 400) return fail(400, e.message);
    if (e instanceof ApiError)
      return fail(500, 'Unexpected error: ' + e.message);
    console.error('[salary-import] upload failed', e);
    return fail(500, 'Unexpected error: Something went wrong.');
  }
});

export const maxDuration = 60;

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
