'use client';
/**
 * PersonPicker: a searchable, single-choice list of people (used by ManagerModal and
 * UpdateEmplModal; docs/UI_REVIEW.md D6/D16).
 *
 * How to use:
 *   <PersonPicker
 *     people={filtered} loading={loading} query={q} onQueryChange={setQ}
 *     selectedKey={sel?.loginId ?? null} onSelect={setSel}
 *     page={page} onPageChange={setPage} rowsPerPage={6}
 *     listLabel={t('empxPeople.pick.managers')} searchPlaceholder={t('empxPeople.pick.search')}
 *   />
 *
 * Filtering stays with the caller (each picker searches its own fields); the picker only shows the
 * rows, pages them and reports the choice. Rows are real buttons with aria-pressed. Phones: avatar,
 * name and a second line (department · email). From md up: name / department / email columns.
 */
import React from 'react';
import Image from 'next/image';
import { Pagination } from '@nextui-org/react';
import { TickCircle, Profile2User } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { SearchBox } from '@/components/lists/RequestFilters';
import { EmptyState } from '@/components/ui/empty-state';
import { ListSkeleton } from '@/components/ui/skeletons';
import { cn } from '@/lib/utils';

export interface PickPerson {
  loginId: string;
  name: string;
  profilePhoto?: string;
  department?: any;
  email?: string;
}

export function departmentName(d: any): string {
  return typeof d === 'string' ? d : d?.name || '';
}

export default function PersonPicker<T extends PickPerson>({
  people,
  loading,
  query,
  onQueryChange,
  selectedKey,
  onSelect,
  page,
  onPageChange,
  rowsPerPage = 6,
  listLabel,
  searchPlaceholder
}: {
  people: T[];
  loading?: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  selectedKey: string | null;
  onSelect: (p: T) => void;
  page: number;
  onPageChange: (p: number) => void;
  rowsPerPage?: number;
  listLabel: string;
  searchPlaceholder: string;
}) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil(people.length / rowsPerPage));
  const shown = people.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  return (
    <div className="space-y-3">
      <SearchBox
        value={query}
        onChange={onQueryChange}
        placeholder={searchPlaceholder}
      />
      {loading ? (
        <ListSkeleton rows={5} columns={3} />
      ) : people.length === 0 ? (
        <EmptyState
          compact
          icon={<Profile2User size={40} color="currentColor" />}
          title={t('empxPeople.pick.none')}
          hint={t('empxPeople.pick.noneHint')}
        />
      ) : (
        <>
          <div
            aria-hidden
            className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,2fr)_1.5rem] gap-3 border-b border-border px-3 pb-2 text-xs font-medium text-muted-foreground md:grid"
          >
            <span className="pl-[52px]">{t('empxPeople.pick.name')}</span>
            <span>{t('empxPeople.pick.department')}</span>
            <span>{t('empxPeople.pick.email')}</span>
            <span />
          </div>
          <ul aria-label={listLabel} className="space-y-1">
            {shown.map((p) => {
              const selected = selectedKey === p.loginId;
              const dept = departmentName(p.department);
              return (
                <li key={p.loginId}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelect(p)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,2fr)_1.5rem]',
                      selected
                        ? 'border-primary bg-primary-soft'
                        : 'border-transparent hover:bg-gray-50 dark:hover:bg-white/5'
                    )}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                        <Image
                          src={p.profilePhoto || '/default_profile.png'}
                          alt=""
                          width={40}
                          height={40}
                          className="h-full w-full object-cover"
                          unoptimized={!!p.profilePhoto}
                        />
                      </span>
                      <span className="min-w-0">
                        <span
                          className={cn(
                            'block break-words text-sm text-foreground',
                            selected ? 'font-semibold' : 'font-medium'
                          )}
                        >
                          {p.name}
                        </span>
                        <span className="block break-words text-xs text-muted-foreground md:hidden">
                          {[dept, p.email].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </span>
                    <span className="hidden min-w-0 break-words text-sm text-secondary-fg md:block">
                      {dept || '—'}
                    </span>
                    <span className="hidden min-w-0 break-all text-sm text-secondary-fg md:block">
                      {p.email || '—'}
                    </span>
                    <span className="flex w-6 shrink-0 justify-end text-primary-text">
                      {selected && (
                        <>
                          <TickCircle
                            size={20}
                            color="currentColor"
                            variant="Bold"
                            aria-hidden
                          />
                          <span className="sr-only">
                            {t('empxPeople.pick.selected')}
                          </span>
                        </>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <div className="flex justify-center pt-1">
              <Pagination
                isCompact
                showControls
                total={pages}
                page={page}
                onChange={onPageChange}
                aria-label={t('list.pagination')}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
