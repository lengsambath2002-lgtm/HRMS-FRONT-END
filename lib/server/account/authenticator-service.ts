import 'server-only';
import type { Principal } from '../auth';
import { badRequest, forbidden, unauthorized } from '../http';
import { isBlank } from './auth-text';
import * as totp from './totp-service';
import {
  type AuthAccountRow,
  findByUserIdAndOrgId,
  hasAuthenticator,
  isPlatformAdminAccount,
  updateAccount
} from './auth-account-repo';

/**
 * Port of auth/service/AuthenticatorService: the signed-in platform admin's authenticator app — set up with a
 * QR code, confirm with a first code, turn off with a current code.
 */
export const ISSUER = 'E-HRMS';
const WRONG =
  'The code is not correct. Check the time on your phone and try the newest code.';

async function requirePlatformAdmin(
  p: Principal | null
): Promise<AuthAccountRow> {
  const me = p ? await findByUserIdAndOrgId(p.loginId, p.orgId) : null;
  if (!me) throw unauthorized('Sign in first.');
  if (!isPlatformAdminAccount(me))
    throw forbidden('The authenticator app is for platform admins.');
  return me;
}

export async function status(p: Principal | null) {
  const me = await requirePlatformAdmin(p);
  return { enabled: hasAuthenticator(me) };
}

/** A new secret to scan; sign-in does not change until enable() confirms a code from it. */
export async function setup(p: Principal | null) {
  const me = await requirePlatformAdmin(p);
  const secret = totp.newSecret();
  await updateAccount(me.id, { totpPendingSecret: totp.encrypt(secret) });
  const label = isBlank(me.email) ? me.userId : me.email!;
  return { secret, otpauthUri: totp.otpauthUri(ISSUER, label, secret) };
}

export async function enable(p: Principal | null, code: string | null) {
  const me = await requirePlatformAdmin(p);
  const pending = totp.decrypt(me.totpPendingSecret);
  if (pending == null)
    throw badRequest('Start the set-up again and scan the new QR code.');
  const step = totp.verify(pending, code, -1);
  if (step < 0) throw badRequest(WRONG);
  await updateAccount(me.id, {
    totpSecret: me.totpPendingSecret,
    totpPendingSecret: null,
    totpLastStep: step
  });
  console.info(
    `[auth] Authenticator app turned on for ${me.userId} (${me.orgId})`
  );
  return { enabled: true };
}

export async function disable(p: Principal | null, code: string | null) {
  const me = await requirePlatformAdmin(p);
  if (!hasAuthenticator(me)) return { enabled: false };
  const secret = totp.decrypt(me.totpSecret);
  const step = totp.verify(
    secret,
    code,
    me.totpLastStep == null ? -1 : me.totpLastStep
  );
  if (step < 0) throw badRequest(WRONG);
  await updateAccount(me.id, {
    totpSecret: null,
    totpPendingSecret: null,
    totpLastStep: null
  });
  console.info(
    `[auth] Authenticator app turned off for ${me.userId} (${me.orgId})`
  );
  return { enabled: false };
}
