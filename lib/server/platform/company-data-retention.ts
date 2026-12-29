import 'server-only';
import { sql } from '../db';
import { nowLocal } from '../time';
import { planConfig } from '../account/config';
import { localMs, nowMs } from '../account/auth-time';
import { STATUS_REMOVED } from '../account/auth-account-repo';
import * as activity from './platform-activity-service';

/**
 * Port of platform/service/CompanyDataRetention: once a company has been closed for app.company.retention-days,
 * the personal data of its people is anonymised (names, contacts, photos, birthdays, addresses, emergency
 * contacts, leave reasons and attachments, every sign-in). Non-personal records stay. Each company in its own
 * transaction. Leave requests are form_request rows of kind LEAVE now (docs/REQUESTS_DESIGN.md).
 */
function isDue(
  o: {
    status: string | null;
    closedAt: string | null;
    dataDeletedAt: string | null;
  },
  now: number,
  days: number
) {
  return (
    o.status === 'CLOSED' &&
    o.closedAt != null &&
    o.dataDeletedAt == null &&
    localMs(o.closedAt) + days * 86_400_000 < now
  );
}

export async function run(): Promise<{ anonymised: number; failed: number }> {
  const days = planConfig.retentionDays;
  const due = (
    await sql`select id, status, closed_at, data_deleted_at from organization where status = 'CLOSED'`
  ).filter((o) => isDue(o as never, nowMs(), days));
  let anonymised = 0;
  let failed = 0;
  for (const o of due) {
    try {
      if (await anonymise(o.id, days)) anonymised++;
    } catch (e) {
      failed++;
      console.error(
        `[retention] Could not anonymise closed company ${o.id}: ${(e as Error)
          ?.message}`
      );
    }
  }
  return { anonymised, failed };
}

async function anonymise(orgId: string, days: number): Promise<boolean> {
  return sql.begin(async (tx) => {
    const [company] =
      await tx`select id, status, closed_at, data_deleted_at from organization where id = ${orgId} for update`;
    if (!company || !isDue(company as never, nowMs(), days)) return false; // reopened or done meanwhile

    const leaves = await tx`
      update form_request set values_json = ((values_json::jsonb - 'reason') - 'file')::text, file = null
      where form_kind = 'LEAVE' and user_id in (select u.id from users u where u.organization_id = ${orgId})`;
    const people = await tx`
      update users set
        full_name = 'Former employee ' || id::text, name = null, khmer_name = null, korean_name = null,
        login_id = 'deleted-u' || id::text, email = null, phone = null, profile_photo = null, date_of_birth = null,
        address = null, emergency_contact_name = null, emergency_contact_phone = null, remark = null, active_status = 'N'
      where organization_id = ${orgId}`;
    const accounts = await tx`
      update auth_account set
        user_id = 'deleted-a' || id::text, email = null, full_name = null, phone = null, phone_country_code = null,
        profile_photo = null, emp_no = null, password_hash = null, totp_secret = null, totp_pending_secret = null,
        totp_last_step = null, enabled = false, locked = true, platform_admin = false, request_status = ${STATUS_REMOVED},
        updated_at = ${nowLocal()}
      where org_id = ${orgId}`;
    await tx`
      update organization set contact_email = null, contact_phone = null, address = null, logo = null, icon = null,
             data_deleted_at = ${nowLocal()}
      where id = ${orgId}`;
    await activity.record(
      null,
      orgId,
      activity.DATA_DELETED,
      null,
      null,
      'retention of ' +
        days +
        ' days ended: ' +
        people.count +
        ' employees, ' +
        accounts.count +
        ' sign-ins and ' +
        leaves.count +
        ' leave requests anonymised',
      tx
    );
    console.info(
      `[retention] Closed company ${orgId} anonymised: ${people.count} employees, ${accounts.count} accounts`
    );
    return true;
  });
}
