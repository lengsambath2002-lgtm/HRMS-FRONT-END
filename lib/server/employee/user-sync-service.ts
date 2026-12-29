import 'server-only';
import type { Principal } from '../auth';
import { provisionMissingAccountsForMyCompany } from './account-bridge';

/**
 * Port of employee/service/UserSyncService. Employee data lives only in HRMS; "Sync" makes sure every
 * employee of my company has a login account (approved, no password yet).
 */
export async function syncLocalAccounts(p: Principal): Promise<number> {
  const created = await provisionMissingAccountsForMyCompany(p);
  console.info(`Local account sync: ${created} account(s) created`);
  return created;
}
