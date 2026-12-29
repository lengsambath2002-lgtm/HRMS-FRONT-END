import 'server-only';
import { badRequest, readJson } from '../http';

/** A @RequestBody Map<String, Object>: a JSON object, else Spring's "could not be read" 400. */
export async function readObject(
  req: Request
): Promise<Record<string, unknown>> {
  const b = await readJson<unknown>(req);
  if (b == null || typeof b !== 'object' || Array.isArray(b)) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  return b as Record<string, unknown>;
}
