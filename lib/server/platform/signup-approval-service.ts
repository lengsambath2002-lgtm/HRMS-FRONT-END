import 'server-only';
import type { Principal } from '../auth';
import { badRequest } from '../http';
import { insertUserApproved, type KosignUserInput } from '../core/user-service';
import {
  approve as approveAccount,
  requirePendingRequest
} from '../account/account-admin-service';

/**
 * Port of platform/service/SignupApprovalService: HR approves a sign-up request in one step — the employee
 * record is created, then the login account approved with a temporary password.
 *
 * Java did both in one transaction. core's insertUserApproved runs its own transaction, so here the two
 * steps commit one after the other; the pending check runs first, and the approval step only updates the
 * account row, so a half-done approval is unlikely (and re-approving then answers 409, the employee exists).
 */
export interface KosignUserBody {
  userId?: string | null;
  status?: string | null;
  activeStatus?: string | null;
  use_INTT_ID?: string | null;
  eml?: string | null;
  dvsn_NM?: string | null;
  prfl_PHTG?: string | null;
  jbcl_NM?: string | null;
  clph_NO?: string | null;
  flnm?: string | null;
  dvsn_CD?: string | null;
  clph_NTNL_CD?: string | null;
  emp_NO?: string | null;
  etr_DT?: string | null;
}

/** Returns {userId, emailSent, temporaryPassword?}. */
export async function approve(p: Principal, employee: KosignUserBody | null) {
  if (
    employee == null ||
    employee.userId == null ||
    String(employee.userId).trim() === ''
  ) {
    throw badRequest('Choose the sign-up request to approve.');
  }
  const userId = String(employee.userId);
  // Check the request first, so no employee is created for a request that doesn't exist.
  await requirePendingRequest(p, userId);
  await insertUserApproved(p, {
    ...employee,
    userId,
    activeStatus: employee.activeStatus as string
  } as KosignUserInput);
  return approveAccount(p, userId);
}
