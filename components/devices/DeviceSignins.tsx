'use client';
/**
 * HR: phones employees sign in with. A new phone waits for approval; HR approves it or rejects it
 * (rejecting removes the request). Approved phones can be removed, one at a time or in bulk, always
 * after a confirmation. Cards on phones, a table from md (components/lists).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Mobile, SearchNormal1 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips } from '@/components/lists/ListControls';
import { confirmAction } from '@/components/ui/confirm';
import {
  deleteDevice,
  fetchAllDevices,
  updateDeviceStatus
} from '@/backend/deviceManage';
import { errorMessage } from '@/backend/management';
import { refreshDevicePendingCount } from '@/lib/deviceRefresh';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type Device = {
  id: number;
  userId: number;
  username?: string;
  internalId?: string;
  model?: string;
  osType?: string;
  osVersion?: string;
  deviceId: string;
  createdAt?: string;
  status: string;
};
type Filter = 'all' | 'PENDING' | 'ACTIVE' | 'INACTIVE';

const pending = (d: Device) =>
  d.status === 'PENDING' || d.status === 'Requested';

export default function DeviceSignins() {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string | number>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r: any = await fetchAllDevices();
      setRows(r?.data?.payload ?? []);
      setSelected(new Set());
    } catch (e) {
      setRows([]);
      toast.error(t('list.loadFailed', { msg: errorMessage(e) }));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const after = () => {
    refreshDevicePendingCount();
    load();
  };

  const statusOf = (d: Device): Exclude<Filter, 'all'> =>
    pending(d) ? 'PENDING' : (d.status as any);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? rows.filter((d) =>
          [d.username, d.internalId, d.model, d.deviceId]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        )
      : rows;
  }, [rows, query]);
  const shown = useMemo(
    () =>
      filter === 'all'
        ? searched
        : searched.filter((d) => statusOf(d) === filter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, filter]
  );

  const approve = async (d: Device) => {
    setBusy(true);
    try {
      await updateDeviceStatus(d.deviceId, Number(d.userId), 'ACTIVE');
      toast.success(t('dev.approved', { name: d.username || '' }));
      after();
    } catch (e) {
      toast.error(t('leaveAct.failed', { msg: errorMessage(e) }));
    } finally {
      setBusy(false);
    }
  };

  /** reject a waiting phone, or remove approved ones: both delete the device record */
  const remove = async (list: Device[], reject = false) => {
    if (!list.length) return;
    const msg = reject
      ? t('dev.rejectConfirm', { name: list[0].username || '' })
      : list.length === 1
      ? t('dev.removeConfirm', { name: list[0].username || '' })
      : t('dev.removeManyConfirm', { n: list.length });
    if (!(await confirmAction(msg, { danger: true }))) return;
    setBusy(true);
    try {
      await deleteDevice(list.map((d) => d.deviceId));
      toast.success(
        reject ? t('dev.rejected') : t('dev.removed', { n: list.length })
      );
      after();
    } catch {
      /* deleteDevice already shows the server's message */
    } finally {
      setBusy(false);
    }
  };

  const when = (iso?: string) =>
    iso
      ? new Date(iso).toLocaleString(lang === 'km' ? 'km-KH' : 'en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '—';

  const badge = (d: Device) => {
    const s = statusOf(d);
    const tone =
      s === 'PENDING'
        ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'
        : s === 'ACTIVE'
        ? 'bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400'
        : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300';
    return (
      <span
        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}
      >
        {t(`dev.s.${s}`)}
      </span>
    );
  };

  const columns: Column<Device>[] = [
    {
      key: 'employee',
      header: t('review.employee'),
      phone: 'title',
      cell: (d) => (
        <div className="min-w-0">
          <div className="font-medium text-gray-900 dark:text-white">
            {d.username || '—'}
          </div>
          {d.internalId && (
            <div className="text-xs font-normal text-gray-500">
              {d.internalId}
            </div>
          )}
        </div>
      )
    },
    { key: 'status', header: t('my.status'), phone: 'aside', cell: badge },
    {
      key: 'device',
      header: t('dev.device'),
      cell: (d) => (
        <div>
          <div>{d.model || '—'}</div>
          <div className="text-xs text-gray-500">
            {[d.osType, d.osVersion].filter(Boolean).join(' ')}
          </div>
        </div>
      )
    },
    {
      key: 'deviceId',
      header: t('dev.deviceId'),
      cell: (d) => (
        <span className="break-all font-mono text-xs text-gray-500">
          {d.deviceId}
        </span>
      )
    },
    {
      key: 'when',
      header: t('dev.requested'),
      className: 'whitespace-nowrap',
      cell: (d) => when(d.createdAt)
    }
  ];

  const counts = {
    all: searched.length,
    PENDING: searched.filter(pending).length,
    ACTIVE: searched.filter((d) => d.status === 'ACTIVE').length,
    INACTIVE: searched.filter((d) => d.status === 'INACTIVE').length
  };
  const selectedRows = rows.filter((d) => selected.has(d.id));

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<Mobile size={22} color="#596AF4" variant="Bold" />}
        title={t('nav.devicems')}
        subtitle={t('dev.subtitle')}
      />

      <label className="relative mb-3 block">
        <span className="sr-only">{t('dev.search')}</span>
        <SearchNormal1
          size={16}
          color="#9CA3AF"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
        />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('dev.search')}
          className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
        />
      </label>

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <FilterChips
          label={t('my.status')}
          options={(['all', 'PENDING', 'ACTIVE', 'INACTIVE'] as Filter[]).map(
            (k) => ({
              key: k,
              label: k === 'all' ? t('list.all') : t(`dev.s.${k}`),
              count: counts[k]
            })
          )}
          value={filter}
          onChange={setFilter}
        />
        <div className="hidden items-center gap-2 md:flex">
          <span className="text-sm text-gray-500">
            {t('review.selected', { n: selected.size })}
          </span>
          <button
            type="button"
            disabled={!selected.size || busy}
            onClick={() => remove(selectedRows)}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('dev.remove')}
          </button>
        </div>
      </div>

      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(d) => d.id}
        loading={loading}
        empty={rows.length ? t('list.noneWithStatus') : t('dev.none')}
        selection={{
          selected,
          onChange: setSelected,
          can: (d) => !pending(d),
          label: (d) => t('dev.selectRow', { name: d.username || d.deviceId })
        }}
        actions={[
          {
            label: t('review.approve'),
            ariaLabel: (d) => t('dev.approveOne', { name: d.username || '' }),
            show: pending,
            onPress: (d) => !busy && approve(d)
          },
          {
            label: t('review.reject'),
            ariaLabel: (d) => t('dev.rejectOne', { name: d.username || '' }),
            danger: true,
            show: pending,
            onPress: (d) => !busy && remove([d], true)
          },
          {
            label: t('dev.remove'),
            ariaLabel: (d) => t('dev.removeOne', { name: d.username || '' }),
            danger: true,
            show: (d) => !pending(d),
            onPress: (d) => !busy && remove([d])
          }
        ]}
      />

      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95 md:hidden">
          <span className="mr-auto text-sm text-gray-600 dark:text-gray-300">
            {t('review.selected', { n: selected.size })}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => remove(selectedRows)}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600"
          >
            {t('dev.remove')}
          </button>
        </div>
      )}
    </div>
  );
}
