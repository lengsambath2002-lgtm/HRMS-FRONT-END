import { Skeleton } from '@/components/ui/skeleton';

/** Same size as the Settings profile card, so nothing jumps when the details arrive. */
export function ProfileCardSkeleton() {
  return (
    <div
      aria-hidden
      className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
    >
      <Skeleton className="h-14 w-14 flex-shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    </div>
  );
}
