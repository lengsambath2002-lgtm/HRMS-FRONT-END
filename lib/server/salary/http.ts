import 'server-only';
import { ApiError } from '../http';

/** Multipart input and .xlsx downloads of the salary-import routes (AdminSalaryImportController). */

export interface SalaryForm {
  file: File | null;
  startDate: string | null;
  endDate: string | null;
}

/**
 * Reads the multipart body: part "file", and startDate / endDate from the query string or the form (Spring
 * @RequestParam reads both). A missing parameter is Spring's 400.
 */
export async function readSalaryForm(req: Request): Promise<SalaryForm> {
  const url = new URL(req.url);
  let form: FormData | null = null;
  try {
    form = await req.formData();
  } catch {
    form = null;
  }
  const param = (name: string): string => {
    const q = url.searchParams.get(name);
    const f = form?.get(name);
    const v = q ?? (typeof f === 'string' ? f : null);
    if (v == null) {
      throw new ApiError(
        400,
        `Required request parameter '${name}' for method parameter type String is not present`
      );
    }
    return v;
  };
  const startDate = param('startDate');
  const endDate = param('endDate');
  const part = form?.get('file');
  const file = part != null && typeof part !== 'string' ? (part as File) : null;
  return { file, startDate, endDate };
}

/** ResponseEntity<byte[]> with setContentDispositionFormData("attachment", filename), as Spring wrote it. */
export function xlsxResponse(excel: Buffer, filename: string): Response {
  return new Response(new Uint8Array(excel), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `form-data; name="attachment"; filename="${filename}"`,
      'Content-Length': String(excel.length)
    }
  });
}
