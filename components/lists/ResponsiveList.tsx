'use client';
/**
 * One list for every screen size: a table from md up, cards on phones (the mobile app is the
 * website in a WebView, so phones are a first-class layout, not a squeezed table).
 *
 * Each column says how it shows on a phone card: 'title' (bold first line), 'aside' (right of the
 * title, e.g. a status badge), 'line' (a "Label: value" line) or 'hide'.
 */
import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  phone?: 'title' | 'aside' | 'line' | 'hide';
  /** extra classes for the desktop cell */
  className?: string;
};

export type RowAction<T> = {
  label: string;
  onPress: (row: T) => void;
  danger?: boolean;
  show?: (row: T) => boolean;
};

export default function ResponsiveList<T>({
  rows,
  columns,
  rowKey,
  loading,
  empty,
  onOpen,
  openLabel,
  actions = [],
  pageSize = 20
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  /** text shown when there are no rows */
  empty: string;
  /** opening a row (its detail); adds a "View" action too */
  onOpen?: (row: T) => void;
  openLabel?: string;
  actions?: RowAction<T>[];
  pageSize?: number;
}) {
  const { t } = useI18n();
  const [shown, setShown] = useState(pageSize);
  const visible = rows.slice(0, shown);
  const allActions: RowAction<T>[] = [
    ...(onOpen
      ? [{ label: openLabel || t('list.view'), onPress: onOpen }]
      : []),
    ...actions
  ];
  const actionsOf = (r: T) => allActions.filter((a) => !a.show || a.show(r));
  const title = columns.find((c) => c.phone === 'title');
  const aside = columns.find((c) => c.phone === 'aside');
  const lines = columns.filter((c) => (c.phone ?? 'line') === 'line');

  if (loading) {
    return (
      <div
        className="space-y-2"
        aria-busy="true"
        aria-label={t('list.loading')}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800"
          />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 px-6 py-12 text-center text-sm text-gray-500 dark:border-gray-800">
        {empty}
      </div>
    );
  }

  return (
    <div>
      {/* phones: cards */}
      <ul className="space-y-2 md:hidden">
        {visible.map((r) => {
          const acts = actionsOf(r);
          return (
            <li
              key={rowKey(r)}
              className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-900"
            >
              <button
                type="button"
                disabled={!onOpen}
                onClick={() => onOpen?.(r)}
                className="block w-full text-left disabled:cursor-default"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-sm font-semibold text-gray-900 dark:text-white">
                    {title?.cell(r)}
                  </div>
                  {aside && <div className="shrink-0">{aside.cell(r)}</div>}
                </div>
                {lines.length > 0 && (
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    {lines.map((c) => (
                      <React.Fragment key={c.key}>
                        <dt className="text-gray-400">{c.header}</dt>
                        <dd className="min-w-0 break-words text-gray-700 dark:text-gray-300">
                          {c.cell(r)}
                        </dd>
                      </React.Fragment>
                    ))}
                  </dl>
                )}
              </button>
              {acts.filter((a) => a.onPress !== onOpen).length > 0 && (
                <div className="mt-2 flex flex-wrap justify-end gap-2 border-t border-gray-50 pt-2 dark:border-gray-800">
                  {acts
                    .filter((a) => a.onPress !== onOpen)
                    .map((a) => (
                      <ActionButton key={a.label} action={a} row={r} />
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* larger screens: a table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900 md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50/80 text-[11px] uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/40">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 font-semibold"
                >
                  {c.header}
                </th>
              ))}
              {allActions.length > 0 && (
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">{t('list.actions')}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr
                key={rowKey(r)}
                onClick={() => onOpen?.(r)}
                className={`border-b border-gray-50 last:border-0 dark:border-gray-800 ${
                  onOpen
                    ? 'cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-gray-800/50'
                    : ''
                }`}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-4 py-3 align-top ${c.className ?? ''}`}
                  >
                    {c.cell(r)}
                  </td>
                ))}
                {allActions.length > 0 && (
                  <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                    <div
                      className="inline-flex gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {actionsOf(r).map((a) => (
                        <ActionButton key={a.label} action={a} row={r} />
                      ))}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length > shown && (
        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={() => setShown((s) => s + pageSize)}
            className="rounded-full bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200"
          >
            {t('list.showMore', { n: rows.length - shown })}
          </button>
        </div>
      )}
    </div>
  );
}

function ActionButton<T>({ action, row }: { action: RowAction<T>; row: T }) {
  return (
    <button
      type="button"
      onClick={() => action.onPress(row)}
      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
        action.danger
          ? 'text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10'
          : 'text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10'
      }`}
    >
      {action.label}
    </button>
  );
}
