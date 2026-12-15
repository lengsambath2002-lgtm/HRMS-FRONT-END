'use client';
import ApprovalsHub from '@/features/requests/components/ApprovalsHub';

/** Profile changes to review (HR), as the Profile changes tab of the Approvals page. */
export default function Page() {
  return <ApprovalsHub kind="profile" />;
}
