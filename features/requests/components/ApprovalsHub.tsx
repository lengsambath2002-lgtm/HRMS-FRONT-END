'use client';
/**
 * Approve: everything waiting for a decision, one tab per kind, each with its count.
 *   Requests         /admin/requests        (leave, overtime and HR forms, filtered by kind inside;
 *                                            menu 'leavems' or 'otms')
 *   Profile changes  /admin/profile-changes (menu 'profilechanges')
 *   Sign-ups         /admin/signups         (menu 'employees')
 * Only the tabs the person may use are shown. The side menu's "Approvals" item and the phone's
 * Approvals tab open it; /approvals forwards to the first tab.
 */
import { useRouter } from 'next/navigation';
import SignupRequests from '@/features/requests/components/SignupRequests';
import ApprovalsInbox from '@/features/requests/components/ApprovalsInbox';
import ProfileChangesReview from '@/features/profile/components/ProfileChangesReview';
import { useSidebar } from '@/hooks/useSidebar';
import { useApprovalCounts } from '@/features/requests/hooks/useApprovalCounts';
import {
  APPROVAL_KINDS,
  ApprovalKind,
  kindAllowed
} from '@/features/requests/approvalKinds';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { RequestTabs } from '@/components/lists/RequestFilters';
import { TaskSquare } from 'iconsax-react';
import PageShell from '@/components/layout/PageShell';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ListSkeleton } from '@/components/ui/skeletons';

export default function ApprovalsHub({ kind: wanted }: { kind: ApprovalKind }) {
  const { t } = useI18n();
  const router = useRouter();
  const allowed = useSidebar((s) => s.allowedLabels);
  const counts = useApprovalCounts(allowed);

  if (allowed === null) {
    return (
      <PageShell width="full">
        <Skeleton className="h-11 rounded-lg" />
        <ListSkeleton rows={4} />
      </PageShell>
    );
  }

  const options = APPROVAL_KINDS.filter((k) => kindAllowed(k, allowed));
  if (!options.length) {
    return (
      <PageShell width="full">
        <EmptyState
          icon={<TaskSquare size={40} color="currentColor" />}
          title={t('appr.none')}
        />
      </PageShell>
    );
  }
  // a kind this person may not use: show their first one instead
  const kind = options.some((o) => o.key === wanted) ? wanted : options[0].key;
  const many = options.length > 1;

  const switcher = many ? (
    <RequestTabs
      label={t('nav.approvals')}
      options={options.map((o) => ({
        key: o.key,
        label: t(o.label),
        count: counts[o.count]
      }))}
      value={kind}
      onChange={(k) =>
        router.replace(options.find((o) => o.key === k)!.path, {
          scroll: false
        })
      }
    />
  ) : null;

  // one page for all of them is "Approvals"; someone with a single kind keeps that kind's name
  const title = many ? t('nav.approvals') : undefined;

  if (kind === 'profile')
    return <ProfileChangesReview title={title} above={switcher} />;
  if (kind === 'signup')
    return <SignupRequests title={title} above={switcher} />;
  return <ApprovalsInbox title={title} above={switcher} counts={counts} />;
}
