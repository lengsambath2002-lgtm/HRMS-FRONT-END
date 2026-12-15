'use client';
import ApprovalsHub from '@/features/requests/components/ApprovalsHub';

/** Overtime requests to review (HR and managers), in the approvals inbox with its Leave | Overtime switch. */
export default function Page() {
  return <ApprovalsHub kind="overtime" />;
}
