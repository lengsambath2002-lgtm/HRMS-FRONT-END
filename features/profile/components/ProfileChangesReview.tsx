'use client';
/** HR: employees' requests to change personal details. Approve applies the new value; reject needs a reason. */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { UserEdit } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips } from '@/components/lists/ListControls';
import {
  approveProfileChange,
  listProfileChanges,
  ProfileChange,
  rejectProfileChange
} from '@/features/profile/api/profile';
import { errorMessage } from '@/features/employees/api/management';
import { confirmAction } from '@/components/ui/confirm';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fmtDay } from '@/lib/listFormat';

type Filter = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

const refreshBadges = () =>
  typeof window !== 'undefined' &&
  window.dispatchEvent(new Event('cohr:hr-badges'));

/** title / above: when shown as a tab of the Approvals page (its name, and the tab switch). */
export default function ProfileChangesReview({
  title,
  above
}: { title?: string; above?: React.ReactNode } = {}) {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [rows, setRows] = useState<ProfileChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejecting, setRejecting] = useState<ProfileChange | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r: any = await listProfileChanges(filter === 'ALL' ? '' : filter);
      setRows(r.data.payload || []);
    } catch (e) {
      toast.error(t('list.loadFailed', { msg: errorMessage(e) }));
    } finally {
      setLoading(false);
    }
  }, [filter, t]);

  useEffect(() => {
    load();
  }, [load]);

  const show = useCallback(
    (field: string, v?: string | null) => {
      if (v === null || v === undefined || v === '') return '—';
      if (field === 'dateOfBirth') return fmtDay(v, lang);
      if (field === 'topikLevel') return v.replace('LEVEL_', 'TOPIK ');
      return v;
    },
    [lang]
  );

  const approve = async (c: ProfileChange) => {
    if (
      !(await confirmAction(
        t('pc.approveConfirm', {
          name: c.employee?.name || '',
          field: t(`profile.f.${c.field}`),
          v: show(c.field, c.newValue)
        })
      ))
    )
      return;
    try {
      await approveProfileChange(c.id);
      toast.success(t('pc.approved'));
      refreshBadges();
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const reject = async () => {
    if (!rejecting) return;
    if (!reason.trim()) return toast.error(t('pc.reasonNeeded'));
    setBusy(true);
    try {
      await rejectProfileChange(rejecting.id, reason.trim());
      toast.success(t('pc.rejected'));
      setRejecting(null);
      setReason('');
      refreshBadges();
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<ProfileChange>[] = useMemo(
    () => [
      {
        key: 'who',
        header: t('pc.employee'),
        phone: 'title',
        cell: (c) => (
          <div className="min-w-0">
            <div className="truncate font-medium">{c.employee?.name}</div>
            <div className="truncate text-xs text-gray-500">
              {[c.employee?.department, c.employee?.position]
                .filter((x) => x && x !== '-')
                .join(' · ')}
            </div>
          </div>
        )
      },
      {
        key: 'status',
        header: t('my.status'),
        phone: 'aside',
        cell: (c) => (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
              c.status === 'PENDING'
                ? 'bg-amber-50 text-amber-700'
                : c.status === 'APPROVED'
                ? 'bg-green-50 text-green-700'
                : c.status === 'REJECTED'
                ? 'bg-red-50 text-red-700'
                : 'bg-gray-100 text-gray-500'
            }`}
          >
            {t(`profile.s.${c.status}`)}
          </span>
        )
      },
      {
        key: 'field',
        header: t('pc.detail'),
        phone: 'line',
        cell: (c) => t(`profile.f.${c.field}`)
      },
      {
        key: 'change',
        header: t('pc.change'),
        phone: 'line',
        cell: (c) => (
          <span className="break-words">
            <span className="text-gray-400 line-through">
              {show(c.field, c.oldValue)}
            </span>{' '}
            → <b>{show(c.field, c.newValue)}</b>
          </span>
        )
      },
      {
        key: 'note',
        header: t('pc.note'),
        phone: 'line',
        cell: (c) =>
          c.status === 'REJECTED' && c.decisionNote
            ? t('profile.hrNote', { note: c.decisionNote })
            : c.note || '—'
      },
      {
        key: 'when',
        header: t('pc.sent'),
        phone: 'line',
        cell: (c) => fmtDay(c.createdAt?.slice(0, 10), lang)
      }
    ],
    [t, lang, show]
  );

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<UserEdit size={22} color="#596AF4" variant="Bold" />}
        title={title ?? t('nav.profilechanges')}
        subtitle={t('pc.subtitle')}
      />
      {above}
      <div className="mb-3">
        <FilterChips
          label={t('my.status')}
          value={filter}
          onChange={setFilter}
          options={(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as Filter[]).map(
            (k) => ({
              key: k,
              label: k === 'ALL' ? t('list.all') : t(`profile.s.${k}`),
              count: k === filter && !loading ? rows.length : undefined
            })
          )}
        />
      </div>
      <ResponsiveList
        rows={rows}
        columns={columns}
        rowKey={(c) => c.id}
        loading={loading}
        empty={filter === 'PENDING' ? t('pc.nonePending') : t('pc.none')}
        actions={[
          {
            label: t('pc.approve'),
            show: (c) => c.status === 'PENDING',
            onPress: approve,
            ariaLabel: (c) => `${t('pc.approve')}: ${c.employee?.name}`
          },
          {
            label: t('pc.reject'),
            danger: true,
            show: (c) => c.status === 'PENDING',
            onPress: (c) => {
              setReason('');
              setRejecting(c);
            },
            ariaLabel: (c) => `${t('pc.reject')}: ${c.employee?.name}`
          }
        ]}
      />

      {rejecting && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={t('pc.reject')}
        >
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl dark:bg-gray-900 sm:rounded-2xl">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              {t('pc.rejectTitle', { name: rejecting.employee?.name || '' })}
            </h2>
            <p className="mb-3 text-xs text-gray-500">
              {t(`profile.f.${rejecting.field}`)}:{' '}
              {show(rejecting.field, rejecting.newValue)}
            </p>
            <textarea
              autoFocus
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('pc.reasonPh')}
              className="h-24 w-full rounded-xl border border-gray-200 p-3 text-sm focus:border-indigo-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejecting(null)}
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm dark:border-gray-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busy || !reason.trim()}
                onClick={reject}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
              >
                {t('pc.reject')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
