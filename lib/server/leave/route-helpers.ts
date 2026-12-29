import 'server-only';
import { ApiError, badRequest, fail } from '../http';
import { LeaveArgumentError } from './leave-balance-service';

/** Route helpers for the leave controllers (LeaveBalanceController's try/catch wording). */

/** A whole-number path/query value, else 400 "The <name> is not valid.". */
export function parseIntParam(
  v: string | string[] | null | undefined,
  name: string
): number {
  const s = Array.isArray(v) ? v[0] : v;
  if (s == null || !/^-?\d+$/.test(s.trim()))
    throw badRequest(`The ${name} is not valid.`);
  const n = Number(s.trim());
  if (!Number.isSafeInteger(n)) throw badRequest(`The ${name} is not valid.`);
  return n;
}

/**
 * Runs a controller body the way LeaveBalanceController did: AuthExceptions (ApiError) pass through;
 * IllegalArgumentException → `onIllegalArgument` (400 "Error: …" when given); anything else → 500 `failPrefix` +
 * the message (only our own known messages; unexpected errors never leak their text).
 */
export async function leaveBalanceTry(
  body: () => Promise<Response>,
  failPrefix: string,
  onIllegalArgument?: 'error400'
): Promise<Response> {
  try {
    return await body();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof LeaveArgumentError) {
      if (onIllegalArgument === 'error400')
        return fail(400, 'Error: ' + e.message);
      return fail(500, failPrefix + e.message);
    }
    console.error('[leave] unexpected error', e);
    return fail(500, failPrefix + 'Something went wrong.');
  }
}
