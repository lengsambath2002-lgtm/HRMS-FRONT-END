'use client';
/**
 * The one approvals inbox: everything waiting for a decision, one tab per kind, each with its count.
 *   Leave            /admin/leavems         (menu 'leavems')
 *   Overtime         /admin/otms            (menu 'otms')
 *   Requests         /admin/requests        (request forms; menu 'leavems' or 'otms')
 *   Profile changes  /admin/profile-changes (menu 'profilechanges')
 *   Sign-ups         /admin/signups         (menu 'employees')
 * Only the tabs the person may use are shown. The side menu's "Approvals" item and the phone's
 * Approvals tab open it; /approvals forwards to the first tab.
 */
import { useRouter } from 'next/navigation';
import RequestReview from '@/features/requests/components/RequestReview';
import SignupRequests from '@/features/requests/components/SignupRequests';
import FormRequestsReview from '@/features/requests/components/forms/FormRequestsReview';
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
import { Skeleton } from '@/components/ui/skeleton';
import { ListSkeleton } from '@/components/ui/skeletons';

export default function ApprovalsHub({ kind: wanted }: { kind: ApprovalKind }) {
  const { t } = useI18n();
  const router = useRouter();
  const allowed = useSidebar((s) => s.allowedLabels);
  const counts = useApprovalCounts(allowed);

  if (allowed === null) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-11 rounded-xl" />
        <ListSkeleton rows={4} />
      </div>
    );
  }

  const options = APPROVAL_KINDS.filter((k) => kindAllowed(k, allowed));
  if (!options.length) {
    return (
      <div className="p-4">
        <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500 dark:border-gray-700">
          {t('appr.none')}
        </div>
      </div>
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
  if (kind === 'forms')
    return <FormRequestsReview title={title} above={switcher} />;
  if (kind === 'signup')
    return <SignupRequests title={title} above={switcher} />;
  // key: a fresh list (and filters) when switching between leave and overtime
  return (
    <RequestReview key={kind} kind={kind} title={title} above={switcher} />
  );
}
