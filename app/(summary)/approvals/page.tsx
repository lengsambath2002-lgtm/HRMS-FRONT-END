import { Suspense } from 'react';
import ApprovalsHub from '@/features/requests/components/ApprovalsHub';
import { PageSkeleton } from '@/components/ui/skeletons';

export default function ApprovalsPage() {
  // ApprovalsHub reads ?type=, which Next.js needs inside a Suspense boundary
  return (
    <Suspense fallback={<PageSkeleton kind="list" />}>
      <ApprovalsHub />
    </Suspense>
  );
}
