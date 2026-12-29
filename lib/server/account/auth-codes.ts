import 'server-only';
import { randomInt, timingSafeEqual } from 'crypto';
import { sql, type Db } from '../db';
import { ApiError, badRequest } from '../http';
import { nowLocal } from '../time';
import { sendEmail } from '../core/email-service';
import { authConfig } from './config';
import { isBlank, sha256 } from './auth-text';
import { localMs, nowMs, plusMinutes, fmtLocal } from './auth-time';
import { invalidateAllOtps } from './auth-account-repo';

/** Port of auth/service/AuthCodes: one-time codes sent by e-mail (auth_otp). */

export const PURPOSE_RESET = 'RESET_PASSWORD';

/**
 * Emails a fresh 6-digit code. key/scope identify who it is for: a login ID and its company, or an email
 * address and "COMPANY_SIGNUP" during company registration.
 */
export async function issueCode(
  key: string,
  scope: string,
  purpose: string,
  email: string,
  displayName: string,
  db: Db = sql
): Promise<void> {
  const resend = authConfig.otpResendSeconds;
  const [last] = await db`
    select created_at from auth_otp where user_id = ${key} and org_id = ${scope}
    order by created_at desc limit 1`;
  if (last) {
    const waited = Math.floor((nowMs() - localMs(last.createdAt)) / 1000);
    if (waited < resend) {
      throw new ApiError(
        429,
        'Please wait ' +
          (resend - waited) +
          ' seconds before requesting another code.'
      );
    }
  }

  const ttl = authConfig.otpTtlMinutes;
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  await invalidateAllOtps(key, scope, db);
  const now = nowLocal();
  await db`
    insert into auth_otp (user_id, org_id, code_hash, purpose, expires_at, attempts, used, created_at)
    values (${key}, ${scope}, ${sha256(code)}, ${purpose}, ${plusMinutes(
      ttl
    )}, 0, false, ${now})`;

  const subject =
    purpose === PURPOSE_RESET
      ? 'E-HRMS password reset code'
      : 'E-HRMS verification code';
  const body =
    'Hello ' +
    displayName +
    ',\n\n' +
    'Your E-HRMS verification code is: ' +
    code +
    '\n\n' +
    'It expires in ' +
    ttl +
    ' minutes. If you did not request it, ignore this email.\n';
  try {
    await sendEmail(email, subject, body);
  } catch (e) {
    console.error(
      `[auth] Failed to email a verification code (${purpose}): ${(e as Error)
        ?.message}`
    );
    throw new ApiError(
      502,
      'Could not send the verification email. Try again later or contact HR.'
    );
  }
}

/** Saves a ready-made proof (SignupService email proof): stored as its SHA-256 like a code. */
export async function saveProof(
  key: string,
  scope: string,
  purpose: string,
  proof: string,
  minutes: number,
  db: Db = sql
) {
  await db`
    insert into auth_otp (user_id, org_id, code_hash, purpose, expires_at, attempts, used, created_at)
    values (${key}, ${scope}, ${sha256(proof)}, ${purpose}, ${plusMinutes(
      minutes
    )}, 0, false, ${nowLocal()})`;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Checks the latest unused code for key/scope; throws with a user-facing message when it is wrong. */
export async function verifyCode(
  key: string,
  scope: string,
  code: string | null | undefined,
  db: Db = sql
): Promise<void> {
  if (isBlank(code)) throw badRequest('The verification code is required.');
  const [otp] = await db`
    select id, code_hash, expires_at, attempts from auth_otp
    where user_id = ${key} and org_id = ${scope} and used = false
    order by created_at desc limit 1`;
  if (!otp) throw badRequest('No active code. Request a new one.');
  if (localMs(otp.expiresAt) < nowMs()) {
    await db`update auth_otp set used = true where id = ${otp.id}`;
    throw badRequest('This code has expired. Request a new one.');
  }
  const attempts = otp.attempts + 1;
  if (!same(otp.codeHash, sha256(String(code).trim()))) {
    if (attempts >= authConfig.otpMaxAttempts) {
      await db`update auth_otp set attempts = ${attempts}, used = true where id = ${otp.id}`;
      throw badRequest('Too many incorrect codes. Request a new one.');
    }
    await db`update auth_otp set attempts = ${attempts} where id = ${otp.id}`;
    throw badRequest('The verification code is incorrect.');
  }
  await db`update auth_otp set attempts = ${attempts}, used = true where id = ${otp.id}`;
}

/** Removes codes that expired more than a day ago (Spring: daily at 03:30). Returns how many. */
export async function purgeExpiredOtps(): Promise<number> {
  const before = fmtLocal(nowMs() - 86_400_000);
  const r = await sql`delete from auth_otp where expires_at < ${before}`;
  if (r.count > 0) console.info(`[auth] Purged ${r.count} expired OTP codes`);
  return r.count;
}
