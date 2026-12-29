'use client';
import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDateTime } from '@/lib/i18n/tableKm';
import { ListSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { Activity } from 'iconsax-react';
import {
  PlatformActivity,
  errorMessage,
  listPlatformActivity
} from '@/features/employees/api/management';

/**
 * What platform admins did (approve, suspend, edit, password resets, admin changes), newest first.
 * For one company with orgId, or for every company. Reloads when `version` changes.
 */
export default function PlatformActivityList({
  orgId,
  limit = 50,
  version = 0,
  showCompany = false
}: {
  orgId?: string;
  limit?: number;
  version?: number;
  showCompany?: boolean;
}) {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<PlatformActivity[] | null>(null);
  const [error, setError] = useState('');
  // Retry asks again without waiting for the parent's `version`
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    listPlatformActivity(orgId, limit)
      .then((r) => !cancelled && setRows(r.data?.payload || []))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [orgId, limit, version, retry]);

  if (error)
    return (
      <ErrorState message={error} onRetry={() => setRetry((n) => n + 1)} />
    );
  if (!rows) return <ListSkeleton rows={3} columns={1} />;
  if (rows.length === 0)
    return (
      <EmptyState
        icon={<Activity size={36} color="currentColor" />}
        title={t('plat.noActivity')}
      />
    );

  return (
    <ol className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background">
      {rows.map((a) => (
        <li key={a.id} className="px-4 py-3 text-sm text-foreground">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <p>
              <span className="font-medium">
                {a.actorName || a.actorUserId || '-'}
              </span>{' '}
              {t(`plat.act.${a.action}`, { user: a.targetUserId || '' })}
              {showCompany && a.companyName && (
                <span className="text-muted-foreground">
                  {' '}
                  · {a.companyName}
                </span>
              )}
            </p>
            <time
              className="whitespace-nowrap text-xs tabular-nums text-muted-foreground"
              dateTime={a.createdAt}
            >
              {formatDateTime(new Date(a.createdAt), lang)}
            </time>
          </div>
          {a.reason && (
            <p className="mt-0.5 break-words text-xs text-secondary-fg">
              {t('plat.reasonLabel', { reason: a.reason })}
            </p>
          )}
          {a.detail && (
            <p className="mt-0.5 break-words font-mono text-xs text-muted-foreground">
              {a.detail}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
