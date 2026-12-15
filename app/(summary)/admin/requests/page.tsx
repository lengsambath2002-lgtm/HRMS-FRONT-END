'use client';
import { Suspense } from 'react';
import ApprovalsHub from '@/features/requests/components/ApprovalsHub';

/** Request forms (allowance, trip, attendance correction, ...) to decide: the Requests tab of Approvals. */
export default function Page() {
  // the list reads ?open=<id> (a notification link), which Next.js needs inside a Suspense boundary
  return (
    <Suspense fallback={null}>
      <ApprovalsHub kind="forms" />
    </Suspense>
  );
}
