'use client';
/**
 * Pagination for long tables (same props as before).
 *
 * How to use:
 *   <Pagination page={page} pages={pages} rowsPerPage={rpp} totalRecords={total}
 *     setPage={setPage} onRowsPerPageChange={setRpp} />
 *
 * Real buttons (current page: aria-current="page"; prev/next disabled at the ends), a "…" button
 * that jumps 5 pages, a native select for rows per page (10 / 25 / 50 / 100) and a
 * "1–20 of 134" summary. Feeds keep ResponsiveList's "Show more" instead.
 */
import React from 'react';
import { ArrowLeft2, ArrowRight2 } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { NativeSelect } from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface PaginationProps {
  page: number;
  pages: number;
  rowsPerPage: number;
  totalRecords: number;
  setPage: (page: number) => void;
  onRowsPerPageChange: (rows: number) => void;
}

const ROWS = [10, 25, 50, 100];

const btn =
  'inline-flex h-10 min-w-10 items-center justify-center rounded-lg px-2 text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40';

export const Pagination: React.FC<PaginationProps> = ({
  page,
  pages,
  rowsPerPage,
  totalRecords,
  setPage,
  onRowsPerPageChange
}) => {
  const { t } = useI18n();
  const last = Math.max(pages, 1);
  const go = (p: number) => setPage(Math.min(Math.max(p, 1), last));

  const items: (number | 'back' | 'forward')[] = (() => {
    if (last <= 5) return Array.from({ length: last }, (_, i) => i + 1);
    if (page <= 4) return [1, 2, 3, 4, 5, 'forward', last];
    if (page >= last - 3)
      return [1, 'back', last - 4, last - 3, last - 2, last - 1, last];
    return [1, 'back', page - 1, page, page + 1, 'forward', last];
  })();

  const from = totalRecords === 0 ? 0 : (page - 1) * rowsPerPage + 1;
  const to = Math.min(page * rowsPerPage, totalRecords);
  const rowsId = React.useId();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm tabular-nums text-muted-foreground">
        {t('list.range', { from, to, total: totalRecords })}
      </p>

      <nav aria-label={t('list.pagination')}>
        <ul className="flex flex-wrap items-center gap-1">
          <li>
            <button
              type="button"
              className={cn(
                btn,
                'text-secondary-fg hover:bg-gray-100 dark:hover:bg-white/5'
              )}
              onClick={() => go(page - 1)}
              disabled={page <= 1}
              aria-label={t('download.previousPage')}
            >
              <ArrowLeft2 size={16} color="currentColor" aria-hidden />
            </button>
          </li>
          {items.map((item, i) =>
            typeof item === 'number' ? (
              <li key={`${item}-${i}`}>
                <button
                  type="button"
                  onClick={() => go(item)}
                  aria-current={item === page ? 'page' : undefined}
                  aria-label={t('list.pageN', { n: item })}
                  className={cn(
                    btn,
                    item === page
                      ? 'bg-primary text-primary-foreground'
                      : 'text-foreground hover:bg-gray-100 dark:hover:bg-white/5'
                  )}
                >
                  {item}
                </button>
              </li>
            ) : (
              <li key={`${item}-${i}`}>
                <button
                  type="button"
                  onClick={() =>
                    go(
                      item === 'back'
                        ? page > 5
                          ? page - 5
                          : page - 4
                        : page + 5
                    )
                  }
                  aria-label={
                    item === 'back' ? t('list.back5') : t('list.forward5')
                  }
                  className={cn(
                    btn,
                    'text-muted-foreground hover:bg-gray-100 dark:hover:bg-white/5'
                  )}
                >
                  <span aria-hidden>…</span>
                </button>
              </li>
            )
          )}
          <li>
            <button
              type="button"
              className={cn(
                btn,
                'text-secondary-fg hover:bg-gray-100 dark:hover:bg-white/5'
              )}
              onClick={() => go(page + 1)}
              disabled={page >= pages}
              aria-label={t('download.nextPage')}
            >
              <ArrowRight2 size={16} color="currentColor" aria-hidden />
            </button>
          </li>
        </ul>
      </nav>

      <div className="flex items-center gap-2">
        <label htmlFor={rowsId} className="text-sm text-muted-foreground">
          {t('list.rowsPerPage')}
        </label>
        <NativeSelect
          id={rowsId}
          value={rowsPerPage}
          onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
          wrapperClassName="w-24"
        >
          {(ROWS.includes(rowsPerPage)
            ? ROWS
            : [...ROWS, rowsPerPage].sort((a, b) => a - b)
          ).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
};

export default Pagination;
