import 'server-only';
import { ApiError, badRequest } from '../http';

/**
 * Port of common/response/BatchResults: runs a batch action item by item and reports each one
 * {id, ok, error, result?}. One item failing does not stop the others.
 */
export const MAX_ITEMS = 200;

export function requireSize(items: unknown): asserts items is unknown[] {
  if (!Array.isArray(items) || items.length === 0)
    throw badRequest('Send at least one item.');
  if (items.length > MAX_ITEMS)
    throw badRequest('Send at most ' + MAX_ITEMS + ' items at a time.');
}

export async function run<T>(
  items: T[],
  idOf: (item: T) => string | null,
  action: (item: T) => Promise<unknown>
): Promise<Record<string, unknown>[]> {
  requireSize(items);
  const out: Record<string, unknown>[] = [];
  for (const item of items) {
    const r: Record<string, unknown> = {};
    const id = item == null ? null : idOf(item);
    r.id = id;
    try {
      if (item == null) throw badRequest('Empty item.');
      const result = await action(item);
      r.ok = true;
      r.error = null;
      if (result != null) r.result = result;
    } catch (e) {
      r.ok = false;
      r.error = message(e);
      console.info(`[batch] item ${id} failed`);
    }
    out.push(r);
  }
  return out;
}

export const okCount = (results: Record<string, unknown>[]) =>
  results.filter((r) => r.ok === true).length;

/** Only expected (business) errors carry a message meant for the caller; anything else is "Failed.". */
function message(e: unknown): string {
  if (e instanceof ApiError && e.message.trim() !== '') return e.message;
  if (!(e instanceof ApiError))
    console.warn('[batch] item failed with an unexpected error', e);
  return 'Failed.';
}
