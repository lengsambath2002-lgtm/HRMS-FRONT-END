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
 *
 * Look (docs/UI_REVIEW.md §3.5): desktop table with a gray-50 header (uppercase only in English),
 * 52px rows, selected rows bg-primary-soft, sticky header; phone cards are Cards with the title,
 * the status on the right, a label/value list and 40px action buttons.
 * Optional `emptyHint`, `emptyIcon`, `emptyAction` turn the empty text into a full EmptyState.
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
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  phone?: 'title' | 'aside' | 'line' | 'hide';
  /** extra classes for the desktop cell */
  className?: string;
  /** desktop table: only from this width up (still on phone cards and in the detail) */
  wideOnly?: boolean;
  /** only on phone cards (e.g. a richer card body); never a table column */
  phoneOnly?: boolean;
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
  /** shown but not pressable for this row (e.g. while a decision on it is running) */
  disabled?: (row: T) => boolean;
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
  selection,
  emptyHint,
  emptyIcon,
  emptyAction,
  onRowKey
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  /** text shown when there are no rows */
  empty: string;
  /** second line under the empty text */
  emptyHint?: React.ReactNode;
  /** decorative icon above the empty text */
  emptyIcon?: React.ReactNode;
  /** call to action in the empty state (e.g. "New request") */
  emptyAction?: React.ReactNode;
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
  /**
   * Keyboard work on the desktop table: rows become focusable, ↑/↓ (or k/j) move between them,
   * Enter opens one, and any other key is handed to this function (e.g. A approves).
   */
  onRowKey?: (key: string, row: T) => void;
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
  const tableColumns = columns.filter((c) => !c.phoneOnly);
  const title = columns.find((c) => c.phone === 'title');
  const aside = columns.find((c) => c.phone === 'aside');
  const lines = columns.filter((c) => (c.phone ?? 'line') === 'line');
  const rowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>, r: T) => {
    if (!onRowKey || e.target !== e.currentTarget) return; // keys typed in a control of the row
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const move = (dir: 1 | -1) => {
      e.preventDefault();
      const rows = Array.from(
        e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
          'tr[data-row]'
        ) ?? []
      );
      const i = rows.indexOf(e.currentTarget);
      rows[Math.min(rows.length - 1, Math.max(0, i + dir))]?.focus();
    };
    if (e.key === 'ArrowDown' || e.key === 'j') return move(1);
    if (e.key === 'ArrowUp' || e.key === 'k') return move(-1);
    if (e.key === 'Enter') {
      e.preventDefault();
      onOpen?.(r);
      return;
    }
    if (e.key.length === 1) onRowKey(e.key.toLowerCase(), r);
  };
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
          className="h-5 w-5 cursor-pointer accent-primary md:h-4 md:w-4"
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
      <EmptyState
        title={empty}
        hint={emptyHint}
        icon={emptyIcon}
        action={emptyAction}
      />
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
              className={cn(
                'rounded-2xl border bg-background p-4',
                selection?.selected.has(rowKey(r))
                  ? 'border-primary/40 bg-primary-soft'
                  : 'border-border'
              )}
            >
              <div className="flex items-start gap-3">
                {canSelect(r) && (
                  <span className="pt-0.5">
                    <Check r={r} />
                  </span>
                )}
                {(() => {
                  const body = (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 break-words text-sm font-semibold text-foreground">
                          {title?.cell(r)}
                        </div>
                        {aside && (
                          <div className="shrink-0">{aside.cell(r)}</div>
                        )}
                      </div>
                      {lines.length > 0 && (
                        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                          {lines.map((c) => (
                            <React.Fragment key={c.key}>
                              <dt className="text-xs text-muted-foreground">
                                {c.header}
                              </dt>
                              <dd className="min-w-0 break-words text-sm text-secondary-fg">
                                {c.cell(r)}
                              </dd>
                            </React.Fragment>
                          ))}
                        </dl>
                      )}
                    </>
                  );
                  // a card that opens nothing is a plain block, so controls in its cells are not nested in a button
                  return onOpen ? (
                    <button
                      type="button"
                      onClick={() => onOpen(r)}
                      className="block w-full min-w-0 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="block w-full min-w-0">{body}</div>
                  );
                })()}
              </div>
              {(() => {
                const own = acts.filter((a) => a.onPress !== onOpen);
                // a plain danger action (Delete) is not one tap away: it waits under "⋯";
                // main buttons (Approve, Reject: inline) stay on the card
                const tucked = own.filter((a) => a.danger && !a.inline);
                const shownActs = own.filter((a) => !tucked.includes(a));
                return own.length > 0 ? (
                  <div
                    className={cn(
                      'mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3',
                      // one or two buttons share the full width
                      shownActs.length <= 2 &&
                        tucked.length === 0 &&
                        '[&>*]:flex-1'
                    )}
                  >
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
      <div className="hidden overflow-x-auto rounded-2xl border border-border bg-background md:block">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-[1]">
            <tr className="border-b border-border bg-gray-50 text-xs text-secondary-fg dark:bg-white/5 [&:lang(en)]:uppercase">
              {selection && (
                <th
                  scope="col"
                  className="w-10 px-2.5 py-3 min-[1400px]:px-3 2xl:px-4"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer accent-primary"
                    checked={allOn}
                    disabled={selectable.length === 0}
                    onChange={toggleAll}
                    aria-label={t('list.selectAll')}
                  />
                </th>
              )}
              {tableColumns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`px-3 py-3 font-medium min-[1400px]:px-4 ${
                    c.wideOnly ? 'hidden min-[1400px]:table-cell' : ''
                  }`}
                >
                  {c.header}
                </th>
              ))}
              {allActions.length > 0 && (
                <th scope="col" className="px-3 py-3 min-[1400px]:px-4">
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
                data-row={onRowKey ? '' : undefined}
                tabIndex={onRowKey ? 0 : undefined}
                onKeyDown={onRowKey ? (e) => rowKeyDown(e, r) : undefined}
                className={cn(
                  'h-[52px] border-b border-border last:border-0',
                  onRowKey &&
                    'focus-visible:bg-primary-soft/60 outline-none focus-visible:shadow-[inset_3px_0_0_hsl(var(--primary))]',
                  selection?.selected.has(rowKey(r)) && 'bg-primary-soft',
                  onOpen &&
                    'cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5'
                )}
              >
                {selection && (
                  <td className="w-10 px-3 py-3 align-top min-[1400px]:px-4">
                    <Check r={r} />
                  </td>
                )}
                {tableColumns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-3 py-3 align-top min-[1400px]:px-4 ${
                      c.className ?? ''
                    } ${c.wideOnly ? 'hidden min-[1400px]:table-cell' : ''}`}
                  >
                    {c.cell(r)}
                  </td>
                ))}
                {allActions.length > 0 && (
                  <td className="whitespace-nowrap px-3 py-2 text-right align-top min-[1400px]:px-4">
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
          <Button
            variant="secondary"
            onClick={() => setShown((s) => s + pageSize)}
          >
            {t('list.showMore', { n: rows.length - shown })}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * A list that could not be loaded: what went wrong and a Retry button.
 * Kept for existing imports; it is ErrorState (components/ui/error-state).
 */
export function ListError({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  return <ErrorState message={message} onRetry={onRetry} />;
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
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-secondary-fg hover:bg-gray-100 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5 md:h-9 md:w-9"
        >
          <More size="18" color="currentColor" />
        </button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={label}
        onAction={(k) => actions[Number(k)]?.onPress(row)}
        disabledKeys={actions
          .map((a, i) => (a.disabled?.(row) ? String(i) : null))
          .filter((k): k is string => k !== null)}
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
  // 44px on phones (main Approve / Reject controls), 36px on desktop rows
  return (
    <button
      type="button"
      onClick={() => action.onPress(row)}
      disabled={action.disabled?.(row)}
      aria-label={action.ariaLabel?.(row)}
      className={cn(
        'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 md:px-3',
        action.inline === 'solid'
          ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
          : action.inline === 'outline'
          ? action.danger
            ? 'border border-red-200 bg-background text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10'
            : 'border border-input bg-background text-foreground hover:bg-gray-50 dark:hover:bg-white/5'
          : action.danger
          ? 'text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/10'
          : 'text-primary-text hover:bg-primary-soft'
      )}
    >
      {action.label}
    </button>
  );
}
