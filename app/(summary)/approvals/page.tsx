import { Suspense } from 'react';
import ApprovalsHub from '@/components/requests/ApprovalsHub';

export default function ApprovalsPage() {
  // ApprovalsHub reads ?type=, which Next.js needs inside a Suspense boundary
  return (
    <Suspense fallback={null}>
      <ApprovalsHub />
    </Suspense>
  );
}
