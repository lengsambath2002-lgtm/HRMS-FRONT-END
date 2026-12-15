'use client';
import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDateTime } from '@/lib/i18n/tableKm';
import { ListSkeleton } from '@/components/ui/skeletons';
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

  useEffect(() => {
    let cancelled = false;
    listPlatformActivity(orgId, limit)
      .then((r) => !cancelled && setRows(r.data?.payload || []))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [orgId, limit, version]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!rows) return <ListSkeleton rows={3} columns={1} />;
  if (rows.length === 0)
    return <p className="text-sm text-gray-500">{t('plat.noActivity')}</p>;

  return (
    <ol className="divide-y rounded-xl border border-gray-200 dark:divide-white/10 dark:border-white/10">
      {rows.map((a) => (
        <li key={a.id} className="px-4 py-3 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <p>
              <span className="font-medium">
                {a.actorName || a.actorUserId || '-'}
              </span>{' '}
              {t(`plat.act.${a.action}`, { user: a.targetUserId || '' })}
              {showCompany && a.companyName && (
                <span className="text-gray-500"> · {a.companyName}</span>
              )}
            </p>
            <time
              className="whitespace-nowrap text-xs text-gray-500"
              dateTime={a.createdAt}
            >
              {formatDateTime(new Date(a.createdAt), lang)}
            </time>
          </div>
          {a.reason && (
            <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
              {t('plat.reasonLabel', { reason: a.reason })}
            </p>
          )}
          {a.detail && (
            <p className="mt-0.5 break-words font-mono text-[11px] text-gray-500">
              {a.detail}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
