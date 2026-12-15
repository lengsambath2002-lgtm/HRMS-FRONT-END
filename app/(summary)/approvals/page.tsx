'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSidebar } from '@/hooks/useSidebar';
import { firstApprovalPath } from '@/features/requests/approvalKinds';
import { ListSkeleton } from '@/components/ui/skeletons';

/** /approvals: opens the first Approvals tab this person may use (leave, overtime, …). */
export default function ApprovalsPage() {
  const router = useRouter();
  const allowed = useSidebar((s) => s.allowedLabels);
  useEffect(() => {
    if (allowed) router.replace(firstApprovalPath(allowed) ?? '/');
  }, [allowed, router]);
  return (
    <div className="p-4">
      <ListSkeleton rows={4} />
    </div>
  );
}
