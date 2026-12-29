import 'server-only';
import { ensureDefaultRolesForAllCompanies } from '../core/role-service';
import { backfillExistingCompanies } from '../platform/company-service';
import { provisionMissingAccounts } from './account-admin-service';
import { announceIfSetupRequired } from './setup-service';

/**
 * Port of auth/service/AuthAccountBootstrap (an ApplicationRunner at Spring startup). There is no startup
 * hook on Vercel, so it runs once per server instance on first use (sign-in and setup routes call it) and
 * never fails the request: companies get a code and status, built-in roles, and every employee without a
 * login account gets one (approved, no password yet). LocalAuthService.resolve also creates a missing
 * account on the fly, so a sign-in never depends on this having finished.
 */
let done: Promise<void> | null = null;

export function ensureAuthBootstrap(): Promise<void> {
  if (!done) {
    done = run().catch((e) => {
      console.error('[auth] bootstrap failed:', (e as Error)?.message);
      done = null; // try again on the next request
    });
  }
  return done ?? Promise.resolve();
}

async function run(): Promise<void> {
  const companies = await backfillExistingCompanies();
  if (companies > 0)
    console.info(
      `[auth] Gave ${companies} existing companies a company code and ACTIVE status.`
    );
  const roleSets = await ensureDefaultRolesForAllCompanies();
  if (roleSets > 0)
    console.info(
      `[auth] Created the built-in roles for ${roleSets} companies.`
    );
  const created = await provisionMissingAccounts();
  if (created > 0)
    console.info(
      `[auth] Created ${created} login accounts for existing employees (no password yet).`
    );
  await announceIfSetupRequired();
}
