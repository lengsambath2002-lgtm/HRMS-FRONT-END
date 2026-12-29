import { badRequest, envelope, readJson } from '@/lib/server/http';
import {
  validateDto,
  type HoursetRequestDto
} from '@/lib/server/schedule/hour-set-service';

/** @Valid @RequestBody HoursetRequestDto: unreadable body / wrong types → 400, @NotBlank → 400 with its message. */
export async function hoursetBody(
  req: Request
): Promise<HoursetRequestDto | Response> {
  const body = await readJson(req);
  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  const b = body as Record<string, unknown>;
  const w = b.workHourSetId;
  if (
    w != null &&
    (typeof w === 'boolean' ||
      typeof w === 'object' ||
      !/^[+-]?\d+$/.test(String(w)))
  ) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  for (const k of ['startWorkTime', 'endWorkTime']) {
    if (b[k] != null && typeof b[k] === 'object')
      throw badRequest(
        'The request could not be read. Check the data you sent.'
      );
  }
  const invalid = validateDto(b);
  if (invalid)
    return envelope({ status: false, statusCode: 400, message: invalid }, 400);
  return b;
}
