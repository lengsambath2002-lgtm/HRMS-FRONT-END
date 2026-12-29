'use client';
import { Suspense } from 'react';
import ApprovalsHub from '@/features/requests/components/ApprovalsHub';

/** Approve → Requests: leave, overtime and HR forms waiting for a decision (?doc=leave|overtime|forms). */
export default function Page() {
  // the list reads ?doc= and ?open=<id> (a notification link), which Next.js needs inside a Suspense boundary
  return (
    <Suspense fallback={null}>
      <ApprovalsHub kind="requests" />
    </Suspense>
  );
}
