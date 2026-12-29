import 'server-only';
import type { Principal } from '../auth';
import { ApiError } from '../http';
import { loadAttExceptions, userEntityJson } from '../core/user-model';
import {
  loadCurrentUser,
  removeUserByUpdateActiveStatus
} from '../core/user-service';
import { deleteOwnAuth } from '../employee/account-bridge';

/** The service side of UserSummaryController that is not in another module (logInUser, delete-auth). */

/** GET /summary/logInUser: the signed-in employee as the User entity JSON (with attExceptions). */
export async function loggedInUserJson(p: Principal) {
  const me = await loadCurrentUser(p);
  const att = await loadAttExceptions([me.id]);
  return userEntityJson(me, att.get(me.id) ?? []);
}

/** employee/OtpConfirmRequest */
export interface OtpConfirmRequest {
  userId: string | null;
  useInttId: string | null;
  otpCode: string | null;
}

/**
 * UserService.deleteAuth: the employee deletes their own sign-in after confirming the emailed code; the login is
 * disabled and the employee record set inactive. Returns null on success, or the refusal (status + message).
 */
export async function deleteAuth(
  p: Principal,
  req: OtpConfirmRequest
): Promise<{ status: number; message: string } | null> {
  try {
    await deleteOwnAuth(p, req.userId ?? '', req.useInttId, req.otpCode);
  } catch (e) {
    if (e instanceof ApiError) {
      console.info(`Delete auth refused for user ${req.userId}: ${e.message}`);
      return { status: e.status, message: e.message || 'Auth deletion failed' };
    }
    throw e;
  }
  await removeUserByUpdateActiveStatus(p, req.userId ?? '');
  return null;
}
