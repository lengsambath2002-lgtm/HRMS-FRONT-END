'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSidebar } from '@/hooks/useSidebar';
import { firstApprovalPath } from '@/features/requests/approvalKinds';
import { ListSkeleton } from '@/components/ui/skeletons';
import PageShell from '@/components/layout/PageShell';

/** /approvals: opens the first Approve tab this person may use (requests, profile changes, sign-ups). */
export default function ApprovalsPage() {
  const router = useRouter();
  const allowed = useSidebar((s) => s.allowedLabels);
  useEffect(() => {
    if (allowed) router.replace(firstApprovalPath(allowed) ?? '/');
  }, [allowed, router]);
  return (
    <PageShell width="full">
      <ListSkeleton rows={4} />
    </PageShell>
  );
}
