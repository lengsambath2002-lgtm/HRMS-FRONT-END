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
import { cn } from '@/lib/utils';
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
    // one row of tabs; on a phone it scrolls sideways, with a fade showing there is more
    <div className="relative mb-4">
      <div
        role="tablist"
        aria-label={t('nav.approvals')}
        className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1 dark:bg-gray-800 sm:inline-flex sm:overflow-visible"
      >
        {options.map((o) => {
          const on = o.key === kind;
          const n = counts[o.count];
          return (
            <button
              key={o.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => router.replace(o.path, { scroll: false })}
              className={cn(
                'flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition sm:px-5',
                on
                  ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-white'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
              )}
            >
              {t(o.label)}
              {!!n && (
                <span className="min-w-[20px] rounded-full bg-red-500 px-1.5 text-center text-[11px] font-semibold leading-5 text-white">
                  {n > 99 ? '99+' : n}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-xl bg-gradient-to-l from-gray-100 to-transparent dark:from-gray-800 sm:hidden" />
    </div>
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
