import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { sql } from '../db';
import { ApiError, badRequest, conflict, forbidden } from '../http';
import { env } from '../env';
import { nowLocal } from '../time';
import { authConfig } from './config';
import { EMAIL_PATTERN, USER_ID_PATTERN, str } from './auth-text';
import {
  findByPlatformAdminTrue,
  findByUserIdAndOrgId,
  updateAccount
} from './auth-account-repo';
import { validatePasswordStrength } from './local-auth-service';
import { assertLoginIdAvailable } from './signup-service';
import { createCompanyWithAdmin } from '../platform/company-service';

/**
 * Port of auth/service/SetupService: first-run setup. While no platform admin exists, the setup page creates
 * the platform's own company and its first platform admin, protected by a one-time setup code.
 *
 * Spring made a random code at startup and printed it in the log. Serverless instances do not share memory,
 * so the code is SETUP_CODE when set, otherwise derived from JWT_SECRET (the same on every instance); it is
 * printed in the function log whenever /v1/setup/status reports that setup is needed.
 */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function setupCode(): string {
  const configured = authConfig.setupCode.toUpperCase().replace(/[\s-]/g, '');
  if (configured) return configured;
  const h = createHmac('sha256', env.jwtSecret)
    .update('e-hrms first-run setup')
    .digest();
  let code = '';
  for (let i = 0; i < 8; i++) code += CODE_CHARS[h[i] % CODE_CHARS.length];
  return code;
}

export async function setupRequired(): Promise<boolean> {
  return (await findByPlatformAdminTrue()).length === 0;
}

/** Prints where to finish setup and the code (Spring: at startup). */
export async function announceIfSetupRequired(): Promise<void> {
  if (!(await setupRequired())) return;
  const code = setupCode();
  console.warn(
    '\n==============================================================\n' +
      ' E-HRMS first-run setup: no platform admin exists yet.\n' +
      ` Open  ${env.frontendUrl}setup\n` +
      ` Setup code: ${code.substring(0, 4)}-${code.substring(4)}\n` +
      '=============================================================='
  );
}

export async function status() {
  const required = await setupRequired();
  if (required) await announceIfSetupRequired();
  return { setupRequired: required };
}

const trimmed = (s: string | null) => (s == null ? '' : s.trim());

function required(value: string | null, label: string): string {
  const v = trimmed(value);
  if (v === '') throw badRequest(label + ' is required.');
  return v;
}

export async function complete(body: Record<string, unknown>) {
  if (!(await setupRequired()))
    throw conflict('Setup is already done. Sign in instead.');
  const given = trimmed(str(body, 'setupCode'))
    .toUpperCase()
    .replace(/ /g, '')
    .replace(/-/g, '');
  const expected = setupCode();
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw forbidden('The setup code is wrong. Find it in the server log.');
  }
  const companyName = required(str(body, 'companyName'), 'Company name');
  const userId = required(str(body, 'userId'), 'Login ID');
  const fullName = required(str(body, 'flnm'), 'Full name');
  const email = required(str(body, 'eml'), 'Email').toLowerCase();
  const password = str(body, 'password');
  if (companyName.length > 120) throw badRequest('Company name is too long.');
  if (!USER_ID_PATTERN.test(userId))
    throw badRequest('ID must be 3-100 characters: letters, numbers, . _ - @');
  if (!EMAIL_PATTERN.test(email))
    throw badRequest('Enter a valid email address.');
  validatePasswordStrength(password);
  await assertLoginIdAvailable(userId, '');

  const company = await sql.begin(async (tx) => {
    // one setup at a time (Java: synchronized); re-check inside the lock
    await tx`select pg_advisory_xact_lock(hashtext('e-hrms-first-run-setup'))`;
    const [admin] =
      await tx`select 1 from auth_account where platform_admin = true limit 1`;
    if (admin)
      throw new ApiError(409, 'Setup is already done. Sign in instead.');
    const c = await createCompanyWithAdmin(
      companyName,
      null,
      null,
      userId,
      fullName,
      email,
      null,
      password!,
      false,
      tx
    );
    // The platform's own company: nobody above to approve it.
    const approvedAt = nowLocal();
    await tx`update organization set status = 'ACTIVE', approved_at = ${approvedAt} where id = ${c.id}`;
    const account = await findByUserIdAndOrgId(userId, c.id, tx);
    await updateAccount(account!.id, { platformAdmin: true }, tx);
    return c;
  });
  console.info(
    `[setup] First-run setup done: platform admin ${userId} in company ${company.name} (${company.id}).`
  );
  return { userId, companyName: company.name, companyCode: company.code };
}
