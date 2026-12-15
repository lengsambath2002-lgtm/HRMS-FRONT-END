'use client';
/**
 * The one approvals inbox: leave (/admin/leavems) and overtime (/admin/otms) requests waiting for the
 * signed-in approver, with a Leave | Overtime switch on top. The side menu's "Leave requests" and
 * "Overtime requests" and the phone's "Approval" tab all open it; /approvals forwards here.
 */
import { useRouter } from 'next/navigation';
import RequestReview from '@/features/requests/components/RequestReview';
import { useSidebar } from '@/hooks/useSidebar';
import { useApprovalCounts } from '@/features/requests/hooks/useApprovalCounts';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { ListSkeleton } from '@/components/ui/skeletons';

type Kind = 'leave' | 'overtime';

const PATH: Record<Kind, string> = {
  leave: '/admin/leavems',
  overtime: '/admin/otms'
};

export default function ApprovalsHub({ kind: wanted }: { kind: Kind }) {
  const { t } = useI18n();
  const router = useRouter();
  const allowed = useSidebar((s) => s.allowedLabels);
  const counts = useApprovalCounts(allowed);

  const canLeave = !!allowed?.has('leavems');
  const canOt = !!allowed?.has('otms');
  const kind: Kind =
    wanted === 'overtime' && !canOt
      ? 'leave'
      : wanted === 'leave' && !canLeave && canOt
      ? 'overtime'
      : wanted;

  if (allowed === null) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-11 rounded-xl" />
        <ListSkeleton rows={4} />
      </div>
    );
  }
  if (!canLeave && !canOt) {
    return (
      <div className="p-4">
        <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500 dark:border-gray-700">
          {t('appr.none')}
        </div>
      </div>
    );
  }

  const options: { key: Kind; label: string; n?: number }[] = [
    ...(canLeave
      ? [{ key: 'leave' as Kind, label: t('nav.leave'), n: counts.leavems }]
      : []),
    ...(canOt
      ? [{ key: 'overtime' as Kind, label: t('nav.overtime'), n: counts.otms }]
      : [])
  ];

  const switcher =
    options.length > 1 ? (
      <div
        role="tablist"
        aria-label={t('nav.approval')}
        className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800"
      >
        {options.map((o) => {
          const on = o.key === kind;
          return (
            <button
              key={o.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => router.replace(PATH[o.key], { scroll: false })}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition',
                on
                  ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-white'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
              )}
            >
              {o.label}
              {!!o.n && (
                <span className="min-w-[20px] rounded-full bg-red-500 px-1.5 text-center text-[11px] font-semibold leading-5 text-white">
                  {o.n > 99 ? '99+' : o.n}
                </span>
              )}
            </button>
          );
        })}
      </div>
    ) : null;

  // key: a fresh list (and filters) when switching between leave and overtime
  return <RequestReview key={kind} kind={kind} above={switcher} />;
}
