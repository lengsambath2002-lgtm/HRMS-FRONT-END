'use client';
/**
 * One list for every screen size: a table from md up, cards on phones (the mobile app is the
 * website in a WebView, so phones are a first-class layout, not a squeezed table).
 *
 * Each column says how it shows on a phone card: 'title' (bold first line), 'aside' (right of the
 * title, e.g. a status badge), 'line' (a "Label: value" line) or 'hide'.
 *
 * A list that failed to load passes `error` (and `onRetry`): it shows the error with a Retry button
 * instead of the empty-state text, so a failure never looks like "nothing here".
 */
import React, { useState } from 'react';
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger
} from '@nextui-org/react';
import { More } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { ListSkeleton } from '@/components/ui/skeletons';

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  phone?: 'title' | 'aside' | 'line' | 'hide';
  /** extra classes for the desktop cell */
  className?: string;
  /** desktop table: only from this width up (still on phone cards and in the detail) */
  wideOnly?: boolean;
};

export type RowAction<T> = {
  label: string;
  onPress: (row: T) => void;
  danger?: boolean;
  show?: (row: T) => boolean;
  /** fuller accessible name, e.g. with the person's name */
  ariaLabel?: (row: T) => string;
  /**
   * A button on the desktop row (e.g. Approve, Reject). Once any action of a list sets this, every
   * other action (View included) goes under the row's "⋯" menu, so the column lines up.
   */
  inline?: 'solid' | 'outline';
};

export default function ResponsiveList<T>({
  rows,
  columns,
  rowKey,
  loading,
  empty,
  error,
  onRetry,
  onOpen,
  openLabel,
  actions = [],
  pageSize = 20,
  selection
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  /** text shown when there are no rows */
  empty: string;
  /** the list could not be loaded: this message is shown instead of `empty` */
  error?: string | null;
  /** shows a Retry button with the error */
  onRetry?: () => void;
  /** opening a row (its detail); adds a "View" action too */
  onOpen?: (row: T) => void;
  openLabel?: string;
  actions?: RowAction<T>[];
  pageSize?: number;
  /** checkboxes for bulk actions; rows where can() is false get none */
  selection?: {
    selected: Set<string | number>;
    onChange: (next: Set<string | number>) => void;
    can?: (row: T) => boolean;
    /** accessible name of a row's checkbox */
    label: (row: T) => string;
  };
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
  /**
   * Desktop row: up to INLINE_ACTIONS buttons. With more, the row's own actions come first (two of
   * them) and View goes under "More" with the rest: clicking the row opens it anyway.
   */
  const pinned = allActions.some((a) => a.inline);
  const deskSplit = (r: T) => {
    const all = actionsOf(r);
    if (pinned)
      return {
        inline: all.filter((a) => a.inline),
        more: all.filter((a) => !a.inline)
      };
    if (all.length <= INLINE_ACTIONS) return { inline: all, more: [] };
    const view = onOpen ? all.slice(0, 1) : [];
    const own = onOpen ? all.slice(1) : all;
    const inline = own.slice(0, INLINE_ACTIONS - 1);
    return { inline, more: [...view, ...own.slice(INLINE_ACTIONS - 1)] };
  };
  const title = columns.find((c) => c.phone === 'title');
  const aside = columns.find((c) => c.phone === 'aside');
  const lines = columns.filter((c) => (c.phone ?? 'line') === 'line');
  const canSelect = (r: T) =>
    !!selection && (!selection.can || selection.can(r));
  const toggle = (r: T) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    const k = rowKey(r);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    selection.onChange(next);
  };
  const selectable = rows.filter(canSelect);
  const allOn =
    selectable.length > 0 &&
    selectable.every((r) => selection?.selected.has(rowKey(r)));
  const toggleAll = () =>
    selection?.onChange(allOn ? new Set() : new Set(selectable.map(rowKey)));
  const Check = ({ r }: { r: T }) =>
    canSelect(r) ? (
      // The padded label gives a finger-sized (40px) target around the small box.
      <label
        className="-m-2.5 flex shrink-0 cursor-pointer p-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="checkbox"
          className="h-5 w-5 cursor-pointer accent-indigo-600 md:h-4 md:w-4"
          checked={!!selection?.selected.has(rowKey(r))}
          onChange={() => toggle(r)}
          aria-label={selection!.label(r)}
        />
      </label>
    ) : null;

  if (loading) {
    // shaped like the cards / table that are coming
    return (
      <ListSkeleton
        rows={5}
        columns={Math.min(columns.length + (allActions.length ? 1 : 0), 7)}
      />
    );
  }

  if (error) return <ListError message={error} onRetry={onRetry} />;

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
              className={`rounded-xl border bg-white p-3 shadow-sm dark:bg-gray-900 ${
                selection?.selected.has(rowKey(r))
                  ? 'border-indigo-300 ring-1 ring-indigo-200 dark:border-indigo-500/50'
                  : 'border-gray-100 dark:border-gray-800'
              }`}
            >
              <div className="flex items-start gap-3">
                {canSelect(r) && (
                  <span className="pt-0.5">
                    <Check r={r} />
                  </span>
                )}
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
              </div>
              {(() => {
                const own = acts.filter((a) => a.onPress !== onOpen);
                // a plain danger action (Delete) is not one tap away: it waits under "⋯";
                // main buttons (Approve, Reject: inline) stay on the card
                const tucked = own.filter((a) => a.danger && !a.inline);
                const shownActs = own.filter((a) => !tucked.includes(a));
                return own.length > 0 ? (
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-gray-50 pt-2 dark:border-gray-800">
                    {shownActs.map((a) => (
                      <ActionButton key={a.label} action={a} row={r} />
                    ))}
                    {tucked.length > 0 && (
                      <MoreActions
                        actions={tucked}
                        row={r}
                        label={t('list.moreActions')}
                      />
                    )}
                  </div>
                ) : null;
              })()}
            </li>
          );
        })}
      </ul>

      {/* larger screens: a table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900 md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50/80 text-[11px] uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/40">
              {selection && (
                <th
                  scope="col"
                  className="w-10 px-2.5 py-3 min-[1400px]:px-3 2xl:px-4"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer accent-indigo-600"
                    checked={allOn}
                    disabled={selectable.length === 0}
                    onChange={toggleAll}
                    aria-label={t('list.selectAll')}
                  />
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`whitespace-nowrap px-2.5 py-3 font-semibold min-[1400px]:px-3 2xl:px-4 ${
                    c.wideOnly ? 'hidden min-[1400px]:table-cell' : ''
                  }`}
                >
                  {c.header}
                </th>
              ))}
              {allActions.length > 0 && (
                <th
                  scope="col"
                  className="px-2.5 py-3 min-[1400px]:px-3 2xl:px-4"
                >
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
                {selection && (
                  <td className="w-10 px-2.5 py-3 align-top min-[1400px]:px-3 2xl:px-4">
                    <Check r={r} />
                  </td>
                )}
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-2.5 py-3 align-top min-[1400px]:px-3 2xl:px-4 ${
                      c.className ?? ''
                    } ${c.wideOnly ? 'hidden min-[1400px]:table-cell' : ''}`}
                  >
                    {c.cell(r)}
                  </td>
                ))}
                {allActions.length > 0 && (
                  <td className="whitespace-nowrap px-3 py-3 text-right align-top 2xl:px-4">
                    <div
                      className="inline-flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* the first few on the row, the rest under "More", so the table fits the page */}
                      {deskSplit(r).inline.map((a) => (
                        <ActionButton key={a.label} action={a} row={r} />
                      ))}
                      {deskSplit(r).more.length > 0 && (
                        <MoreActions
                          actions={deskSplit(r).more}
                          row={r}
                          label={t('list.moreActions')}
                        />
                      )}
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

/** A list that could not be loaded: what went wrong and a Retry button. */
export function ListError({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-red-200 bg-red-50/40 px-6 py-10 text-center dark:border-red-500/30 dark:bg-red-500/5"
    >
      <p className="text-sm text-red-700 dark:text-red-300">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 dark:border-red-500/40 dark:bg-gray-900 dark:text-red-300"
        >
          {t('list.retry')}
        </button>
      )}
    </div>
  );
}

/** Row actions shown as buttons on a desktop row; any more go in a "More" menu. */
const INLINE_ACTIONS = 3;

function MoreActions<T>({
  actions,
  row,
  label
}: {
  actions: RowAction<T>[];
  row: T;
  label: string;
}) {
  return (
    <Dropdown placement="bottom-end">
      <DropdownTrigger>
        <button
          type="button"
          aria-label={label}
          className="rounded-lg px-1.5 py-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <More size="16" color="currentColor" />
        </button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={label}
        onAction={(k) => actions[Number(k)]?.onPress(row)}
      >
        {actions.map((a, i) => (
          <DropdownItem
            key={i}
            aria-label={a.ariaLabel?.(row) || a.label}
            className={a.danger ? 'text-danger' : ''}
            color={a.danger ? 'danger' : 'default'}
          >
            {a.label}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
}

function ActionButton<T>({ action, row }: { action: RowAction<T>; row: T }) {
  return (
    <button
      type="button"
      onClick={() => action.onPress(row)}
      aria-label={action.ariaLabel?.(row)}
      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
        action.inline === 'solid'
          ? 'bg-indigo-600 px-3 text-white hover:bg-indigo-700'
          : action.inline === 'outline'
          ? `border px-3 ${
              action.danger
                ? 'border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-500/10'
                : 'border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200'
            }`
          : action.danger
          ? 'text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10'
          : 'text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10'
      }`}
    >
      {action.label}
    </button>
  );
}
