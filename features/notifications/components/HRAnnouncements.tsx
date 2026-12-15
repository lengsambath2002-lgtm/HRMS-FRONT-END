'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import type { Preload } from '@/lib/preload';
import { DateRangePicker } from '@nextui-org/react';
import { DateValue, parseDate } from '@internationalized/date';
import { RangeValue } from '@react-types/shared';
import { format } from 'date-fns';
import Image from 'next/image';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/pagination/Pagination';
import {
  getAllAnnouncements,
  getAllAnnouncementsForUser,
  deleteAnnouncement
} from '@/features/notifications/api/announcements';
import { API_URL } from '@/lib/api/ihttp';
import no_data from '@/public/no_data.svg';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
import { PlusIcon } from '@/components/tables/table/PlusIcon';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import AnnouncementDetailModal from '@/features/notifications/components/AnnouncementDetailModal';
import AnnouncementFormDialog from '@/features/notifications/components/AnnouncementFormDialog';
import { Calendar, PencilIcon, Route, Trash2 } from 'lucide-react';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { useRouter } from 'next/navigation';

export interface AnnouncementItem {
  id: string;
  title: string;
  date: string;
  description: string;
  attachment?: { name: string; url: string };
  attachments?: { name: string; url: string }[];
  isPinned?: boolean;
}

const DEFAULT_ITEMS_PER_PAGE = 10;

const dateToDateValue = (date: Date): DateValue => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return parseDate(`${y}-${m}-${d}`);
};

function mapApiToItem(a: Record<string, unknown>): AnnouncementItem {
  const rawDate =
    (a.createdAt as string) ||
    (a.createdDate as string) ||
    (a.created_at as string) ||
    (a.created_date as string);
  const dateStr = rawDate ? new Date(rawDate).toISOString().slice(0, 10) : '';
  const baseUrl = (API_URL || '').replace(/\/$/, '');
  const buildEntry = (path: string) => ({
    name: path.split('/').pop() || path,
    url: (path || '').startsWith('http')
      ? path
      : `${baseUrl}/${(path || '').replace(/^\//, '')}`
  });
  const fileUrls = Array.isArray(a.attachmentsFileUrl)
    ? a.attachmentsFileUrl
    : [];
  const imageUrls = Array.isArray(a.attachmentsImageUrl)
    ? a.attachmentsImageUrl
    : [];
  const legacyList = Array.isArray(a.attachments) ? a.attachments : [];
  const urlList =
    fileUrls.length > 0 || imageUrls.length > 0
      ? [...fileUrls, ...imageUrls]
      : legacyList;
  const attachments =
    urlList.length > 0
      ? urlList.map((path: string) => buildEntry(path))
      : undefined;
  const singleAttachment =
    attachments && attachments.length > 0 ? attachments[0] : undefined;
  return {
    id: String(a.id ?? ''),
    title: (a.title as string) || '',
    date: dateStr,
    description:
      (a.content as string) ||
      (a.body as string) ||
      (a.description as string) ||
      '',
    attachment: singleAttachment,
    attachments,
    isPinned:
      a.isPinned === true ||
      String((a as any)?.isPinned) === 'true' ||
      (a as any)?.is_pinned === true ||
      String((a as any)?.is_pinned) === 'true'
  };
}

const formatDisplayDate = (dateStr: string) => {
  if (!dateStr) return '—';
  try {
    return format(new Date(dateStr), 'MMM dd, yyyy');
  } catch {
    return dateStr;
  }
};

export default function HRAnnouncements({
  preload
}: {
  /** the list from the dashboard's GET /v1/me/home (first load only; same rule for who sees what) */
  preload?: Preload<Record<string, unknown>[]>;
} = {}) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_ITEMS_PER_PAGE);
  const [dateValue, setDateValue] = useState<RangeValue<DateValue> | undefined>(
    () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1); // first day of current month
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0); // last day of current month
      return { start: dateToDateValue(start), end: dateToDateValue(end) };
    }
  );

  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formId, setFormId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const userRoles = useSelector((state: RootState) => state.usersLMS.userRole);
  const initialFetchDone = useRef(false);
  const router = useRouter();

  const fetchAnnouncements = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      // Use user/summary API for USER, Manager (MANAGER_ADMIN), or when roles not loaded; admin API only for HR_ADMIN to avoid 403
      const isHrAdminOnly =
        Array.isArray(userRoles) &&
        userRoles.includes('HR_ADMIN') &&
        !userRoles.includes('MANAGER_ADMIN');
      const response = isHrAdminOnly
        ? await getAllAnnouncements()
        : await getAllAnnouncementsForUser();
      const payload = response?.data?.payload;
      const content = (response?.data as any)?.content;
      const data = Array.isArray(payload)
        ? payload
        : Array.isArray(content)
        ? content
        : Array.isArray(response?.data)
        ? response.data
        : [];
      setItems(
        (data || []).map((x: Record<string, unknown>) => mapApiToItem(x))
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to load announcements');
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [userRoles]);

  useEffect(() => {
    if (initialFetchDone.current) return;
    if (preload) {
      if (!preload.ready) return; // the page is still loading it
      if (Array.isArray(preload.value)) {
        initialFetchDone.current = true;
        setItems(preload.value.map((x) => mapApiToItem(x)));
        setIsLoading(false);
        return;
      }
    }
    if (!userRoles || userRoles.length === 0) return;
    initialFetchDone.current = true;
    fetchAnnouncements();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userRoles, fetchAnnouncements, preload?.ready]);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteId) return;
    setIsDeleting(true);
    try {
      await deleteAnnouncement(deleteId);
      setDeleteConfirmOpen(false);
      setDeleteId(null);
      fetchAnnouncements();
    } catch {
      // Error could be shown via toast or state
    } finally {
      setIsDeleting(false);
    }
  }, [deleteId, fetchAnnouncements]);

  const handleDateRangeChange = useCallback(
    (newRange: RangeValue<DateValue> | null) => {
      if (newRange?.start && newRange?.end) {
        setDateValue(newRange);
        setPage(1);
      }
    },
    []
  );

  // open the company calendar at the month the chosen range starts in
  const handleClickCalendarButton = useCallback(() => {
    router.push(
      dateValue?.start
        ? `/calendar?date=${dateValue.start.toString()}`
        : '/calendar'
    );
  }, [dateValue, router]);

  const filtered = useMemo(() => {
    let list = [...items];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q)
      );
    }
    if (dateValue?.start && dateValue?.end) {
      const startStr = `${dateValue.start.year}-${String(
        dateValue.start.month
      ).padStart(2, '0')}-${String(dateValue.start.day).padStart(2, '0')}`;
      const endStr = `${dateValue.end.year}-${String(
        dateValue.end.month
      ).padStart(2, '0')}-${String(dateValue.end.day).padStart(2, '0')}`;
      list = list.filter(
        (a) => !a.date || (a.date >= startStr && a.date <= endStr)
      );
    }
    return list;
  }, [items, search, dateValue]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [filtered, currentPage, rowsPerPage]);

  const contentMinHeight = 'min-h-[16rem]';

  const filter = (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-3 dark:border-gray-800">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
          {t('sump.announcements')}
        </h2>
        <Button
          variant="outline"
          className="border-none"
          onClick={handleClickCalendarButton}
          size="icon"
          aria-label={t('a11y.openCalendar')}
        >
          {/* calendar icon */}
          <Calendar className="h-5 w-5 text-gray-500 dark:text-gray-400" />
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <Input
          type="text"
          placeholder={t('sump.search')}
          aria-label={t('sump.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 min-w-0 flex-1 rounded-lg border-gray-200 text-sm dark:border-gray-700 dark:bg-gray-800/50 sm:max-w-[200px]"
        />
        <DateRangePicker
          className="relative w-[20px] bg-transparent text-center text-sm dark:text-white"
          fullWidth
          visibleMonths={2}
          granularity="day"
          variant="bordered"
          value={dateValue as any}
          onChange={handleDateRangeChange}
          classNames={{
            input: 'hidden',
            segment: 'hidden',
            separator: 'hidden',
            inputWrapper: 'w-0 border-none px-0'
          }}
        />
        {userRoles?.includes('HR_ADMIN') && (
          <button
            type="button"
            onClick={() => {
              setFormId(null);
              setFormOpen(true);
            }}
            className="flex items-center justify-center rounded-full bg-[#596AF4] p-1 text-white hover:bg-[#4956d4] dark:bg-[#7B8CF7] dark:hover:bg-[#8b9af8]"
            aria-label={t('a11y.createAnnouncement')}
          >
            <PlusIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col rounded-2xl bg-white p-4 shadow-md dark:border dark:bg-transparent lg:p-5">
        {filter}
        {/* rows like the loaded list: title, then date */}
        <Loading className={`mt-3 flex-1 space-y-5 ${contentMinHeight}`}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="space-y-2 border-b border-gray-100 pb-3 last:border-0 dark:border-gray-800"
            >
              <Skeleton className={i % 2 ? 'h-4 w-1/2' : 'h-4 w-3/4'} />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </Loading>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col rounded-2xl bg-white p-4 shadow-md dark:border dark:bg-transparent lg:p-5">
        {filter}
        <div
          className={`flex flex-1 flex-col items-center justify-center gap-3 py-12 ${contentMinHeight}`}
        >
          <p className="text-center text-sm text-gray-500 dark:text-red-400">
            {error}
          </p>
        </div>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col rounded-2xl bg-white p-4 shadow-md dark:border dark:bg-transparent lg:p-5">
        {filter}
        <div
          className={`flex flex-1 flex-col items-center justify-center py-12 ${contentMinHeight}`}
        >
          <Image
            width={120}
            height={120}
            alt="No Record"
            src={no_data}
            className="opacity-70"
          />
          <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
            {t('sump.noAnnouncements')}
          </p>
        </div>
        {/* the "+" button lives in the filter row, so the form must exist here too */}
        <AnnouncementFormDialog
          id={formId}
          open={formOpen}
          onOpenChange={(open) => {
            setFormOpen(open);
            if (!open) setFormId(null);
          }}
          onSuccess={fetchAnnouncements}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col rounded-2xl bg-white p-4 shadow-md dark:border dark:bg-transparent lg:p-5">
      {filter}

      <div
        className="custom-scroll mt-3 max-h-[32rem] min-h-0 flex-1 space-y-5 overflow-y-auto pr-1"
        style={{ minHeight: '14rem' }}
      >
        {paginated.map((item) => (
          <article
            key={item.id}
            className="group relative flex gap-2 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800"
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setDetailId(item.id);
                setDetailOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetailId(item.id);
                  setDetailOpen(true);
                }
              }}
              className="min-w-0 flex-1 cursor-pointer transition-colors"
            >
              <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                {item.title}
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {formatDisplayDate(item.date)}
              </p>
              {/* <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                {item.description}
              </p>
              {(item.attachments?.length
                ? item.attachments
                : item.attachment
                ? [item.attachment]
                : []
              ).map((att, i) => (
                <a
                  key={i}
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="mr-3 mt-2 inline-block text-sm text-[#596AF4] underline hover:text-[#4956d4] dark:text-[#7B8CF7] dark:hover:text-[#8b9af8]"
                >
                  {att.name}
                </a>
              ))} */}
            </div>
            {item.isPinned && (
              <span
                className="shrink-0 pt-2 text-blue-500"
                title={t('a11y.pinned')}
                aria-label={t('a11y.pinned')}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                </svg>
              </span>
            )}
            {userRoles?.includes('HR_ADMIN') && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                    aria-label={t('common.actions')}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <circle cx="12" cy="6" r="1.5" />
                      <circle cx="12" cy="12" r="1.5" />
                      <circle cx="12" cy="18" r="1.5" />
                    </svg>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      setFormId(item.id);
                      setFormOpen(true);
                    }}
                  >
                    <PencilIcon className="mr-2 h-4 w-4" />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteId(item.id);
                      setDeleteConfirmOpen(true);
                    }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </article>
        ))}
      </div>

      <AnnouncementDetailModal
        id={detailId ?? ''}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />

      <AnnouncementFormDialog
        id={formId}
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setFormId(null);
        }}
        onSuccess={fetchAnnouncements}
      />

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent className="py-3 sm:max-w-[400px]">
          <AlertDialogHeader className="gap-2 text-center">
            <div className="mx-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-gray-800 dark:text-red-400">
              <Trash2 className="h-6 w-6" />
            </div>
            <AlertDialogTitle className="text-center text-lg font-semibold text-black dark:text-gray-100">
              Delete announcement?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-gray-500 dark:text-gray-400">
              This will permanently delete this announcement. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-3 sm:justify-center">
            <AlertDialogCancel
              disabled={isDeleting}
              className="mt-0 min-w-[100px] rounded-lg bg-white font-medium text-black shadow-sm hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(e) => {
                e.preventDefault();
                handleDeleteConfirm();
              }}
              className="min-w-[100px] rounded-lg bg-red-50 font-semibold text-red-600 hover:bg-red-100 hover:text-red-700 focus:ring-red-200 dark:bg-red-950/50 dark:text-red-400 dark:hover:bg-red-900/50 dark:hover:text-red-300"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="mt-3 flex shrink-0 justify-center border-t border-gray-100 pt-4 dark:border-gray-800">
        <Pagination
          page={currentPage}
          pages={totalPages}
          rowsPerPage={rowsPerPage}
          totalRecords={filtered.length}
          setPage={setPage}
          onRowsPerPageChange={(rows) => {
            setRowsPerPage(rows);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}
