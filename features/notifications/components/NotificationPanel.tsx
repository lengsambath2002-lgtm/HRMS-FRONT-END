'use client';
/**
 * The bell in the top bar and the notifications panel (a Radix Sheet: right side on computers,
 * full screen on phones). The Sheet traps focus, closes on Escape or a click outside, and gives
 * focus back to the bell. Status chips use statusTone('request', …), the same colours as the
 * request lists and the request dialog.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getMyRequestNotifications,
  getDepartmentNotifications,
  getNotificationById
} from '@/features/notifications/api/notification';
import {
  Clock,
  DocumentText,
  Notification as BellIcon,
  NotificationBing,
  SearchNormal1,
  Speaker,
  TickCircle,
  Bookmark
} from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import type { Lang } from '@/lib/i18n/messages';
import { differenceInSeconds, isToday, isValid } from 'date-fns';
import { toast } from '@/components/ui/toast';
import Image from 'next/image';
import { cn, getAssetPath } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading, Spinner } from '@/components/ui/skeletons';
import RequestDialog from '@/features/requests/components/RequestDialog';
import { useRouter } from 'next/navigation';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle
} from '@/components/ui/sheet';
import { IconButton } from '@/components/ui/icon-button';
import { Badge, CountBadge, UnreadDot } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FilterChips } from '@/components/lists/ListControls';
import { SearchBox } from '@/components/lists/RequestFilters';
import { statusTone, TONE_CLASSES, type Tone } from '@/lib/ui/status';
import { fmtRange } from '@/lib/listFormat';
import { formatDateTime } from '@/lib/i18n/tableKm';

interface Notification {
  notificationId: number;
  title: string;
  content: string;
  isRead: boolean;
  createdDate: string;
  type?: string;
  status?: string;
  /** for board notifications: the post's id */
  requestId?: number;
  duration?: string;
  startDate?: string;
  endDate?: string;
  sender?: {
    name: string;
    fullName: string;
    profilePhoto?: string;
    department?: {
      name: string;
    };
  };
}

type T = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Relative time in the app language. Avoids "fuzzy" rounding (2.5 min → "3 minutes") and small
 * server/client clock skew ("in 2 minutes"): both read "Just now".
 */
function formatNotificationRelativeTime(
  createdDate: string,
  t: T,
  lang: Lang
): string {
  const date = new Date(createdDate);
  if (!isValid(date)) return t('notif.noDate');

  const now = new Date();
  const secondsAhead = differenceInSeconds(date, now);
  if (secondsAhead >= 0 && secondsAhead <= 300) return t('notif.justNow');

  const secondsAgo = differenceInSeconds(now, date);
  if (secondsAgo >= 0 && secondsAgo < 60) return t('notif.justNow');

  if (!isToday(date)) return formatDateTime(date, lang);
  if (secondsAgo < 0) return t('notif.justNow');

  const minutes = Math.floor(secondsAgo / 60);
  if (minutes < 60) return t('notif.minutesAgo', { n: minutes });
  return t('notif.hoursAgo', { n: Math.floor(minutes / 60) });
}

/** "Annual Leave" / "ANNUAL_LEAVE" / "Week Day" → ANNUAL_LEAVE / WEEK_DAY. */
function kindKey(type?: string) {
  return (type || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

/** Soft tile colour per notification kind (one map, tokens only). */
const KIND_TONE: Record<string, Tone> = {
  ANNUAL_LEAVE: 'info',
  SICK_LEAVE: 'warning',
  SPECIAL_LEAVE: 'must',
  MATERNITY_LEAVE: 'brand',
  WORK_RELATED_LEAVE: 'success',
  WEEK_DAY: 'brand',
  WEEKEND: 'brand',
  HOLIDAY: 'brand',
  REMINDER_CHECK_IN: 'warning',
  REMINDER_CHECK_OUT: 'warning',
  FORM_REQUEST: 'brand',
  FORM_DECIDED: 'brand',
  BOARD_POST: 'info',
  BOARD_MUST_READ: 'must',
  BOARD_REMINDER: 'must'
};

const KIND_IMAGE: Record<string, string> = {
  ANNUAL_LEAVE: '/svg/annual.svg',
  SICK_LEAVE: '/svg/sick.svg',
  SPECIAL_LEAVE: '/svg/spacial.svg',
  MATERNITY_LEAVE: '/svg/materity.png',
  WORK_RELATED_LEAVE: '/svg/work_related_leave.png',
  WEEK_DAY: '/svg/overtime.svg',
  WEEKEND: '/svg/overtime.svg',
  HOLIDAY: '/svg/overtime.svg'
};

function KindIcon({ type }: { type?: string }) {
  const k = kindKey(type);
  const img = KIND_IMAGE[k];
  if (img)
    return (
      <Image
        src={getAssetPath(img)}
        alt=""
        width={20}
        height={20}
        aria-hidden
      />
    );
  const props = {
    size: 20,
    color: 'currentColor',
    variant: 'Bulk' as const,
    'aria-hidden': true
  };
  if (k.startsWith('REMINDER_')) return <Clock {...props} />;
  if (k.startsWith('FORM_')) return <DocumentText {...props} />;
  if (k === 'BOARD_POST') return <Speaker {...props} />;
  if (k === 'BOARD_MUST_READ' || k === 'BOARD_REMINDER')
    return <Bookmark {...props} />;
  return <BellIcon {...props} />;
}

export default function NotificationPanel() {
  const { t, lang } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTab, setActiveTab] = useState<'all' | 'unread'>('unread');
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'my-request' | 'department'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hasUserSelectedTab, setHasUserSelectedTab] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  // the list's scroll box (a state, not a ref: the Sheet mounts it after it opens)
  const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(
    null
  );
  //pagination state
  const [currentPage, setCurrentPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const router = useRouter();
  // A request (leave, overtime, any form) opened from its notification: request_id is the request's id
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(
    null
  );

  const handleNotificationClick = async (notification: Notification) => {
    try {
      // Mark as read if unread
      if (!notification.isRead) {
        await markAsRead(notification.notificationId);
      }

      // Board posts open the post on the Board page
      if ((notification.type || '').startsWith('BOARD_')) {
        setIsOpen(false);
        router.push(
          notification.requestId
            ? `/board?post=${notification.requestId}`
            : '/board'
        );
        return;
      }

      // HR forms: waiting for my decision → Approve; decided → Request
      if (
        notification.type === 'FORM_REQUEST' ||
        notification.type === 'FORM_DECIDED'
      ) {
        setIsOpen(false);
        const open = notification.requestId
          ? `open=${notification.requestId}`
          : '';
        router.push(
          notification.type === 'FORM_REQUEST'
            ? `/admin/requests${open ? `?${open}` : ''}`
            : `/requests${open ? `?${open}` : ''}`
        );
        return;
      }

      // Check-in / check-out reminders open the Check in page
      if ((notification.type || '').startsWith('REMINDER_')) {
        setIsOpen(false);
        router.push('/checkin');
        return;
      }

      // Leave and overtime: the notification's request_id is the request; open it here
      let requestId: number | null = Number(notification.requestId) || null;
      if (!requestId) {
        const response = await getNotificationById(
          notification.notificationId.toString()
        );
        const data: any =
          response?.data?.payload ?? response?.data?.notification ?? null;
        requestId = Number(data?.requestId ?? data?.request_id) || null;
      }
      if (!requestId) {
        toast.error(t('req.notFoundFromNotification'));
        return;
      }
      // close the sheet first: its focus trap would otherwise keep the request dialog out of reach
      setIsOpen(false);
      setSelectedRequestId(requestId);
    } catch (error) {
      console.error('Error fetching notification details:', error);
      toast.error(t('notif.openFailed'));
    }
  };

  /** Translated kind name, or the raw type in words when there is no key for it. */
  const kindLabel = (type?: string) => {
    if (!type) return '';
    const key = `notif.kind.${kindKey(type)}`;
    const label = t(key);
    return label === key ? type.toLowerCase().replace(/_/g, ' ') : label;
  };

  const statusLabel = (status: string) => {
    const key = `notif.status.${status}`;
    const label = t(key);
    return label === key
      ? status.charAt(0) + status.slice(1).toLowerCase()
      : label;
  };

  const fetchAllNotificationsForCount = async () => {
    try {
      const response = await getNotifications(0, 50, 'DESC');
      // Get unreadCount directly from API response
      if (response.data?.payload?.unreadCount !== undefined) {
        setUnreadCount(response.data.payload.unreadCount);
      }
    } catch (error) {
      console.error('Error fetching all notifications for count:', error);
    }
  };

  const fetchNotifications = async (
    filterType: 'all' | 'my-request' | 'department' = 'all',
    page: number = 0,
    append: boolean = false
  ) => {
    try {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setLoading(true);
        setLoadFailed(false);
      }
      let response;

      switch (filterType) {
        case 'my-request':
          response = await getMyRequestNotifications(page, 50, 'DESC');
          break;
        case 'department':
          response = await getDepartmentNotifications(page, 50, 'DESC');
          break;
        default:
          response = await getNotifications(page, 50, 'DESC');
          break;
      }

      // Handle different possible response structures
      // New structure: { status, statusCode, message, payload: { readCount, unreadCount, items: [...] }, date }
      let data = [];
      if (response.data) {
        // New structure: items are in payload.items
        if (
          response.data.payload?.items &&
          Array.isArray(response.data.payload.items)
        ) {
          data = response.data.payload.items;
        } else if (
          response.data.payload &&
          Array.isArray(response.data.payload)
        ) {
          data = response.data.payload;
        } else if (Array.isArray(response.data)) {
          data = response.data;
        } else if (
          response.data.notifications &&
          Array.isArray(response.data.notifications)
        ) {
          data = response.data.notifications;
        } else if (response.data.data && Array.isArray(response.data.data)) {
          data = response.data.data;
        } else {
          console.log('No valid array found in response structure');
        }
      } else {
        console.log('No response.data found');
      }
      // Normalize items: handle both new flat structure and legacy nested structure
      const normalized: Notification[] = (data as any[]).map((item: any) => {
        // New structure: flat notification objects in payload
        // Legacy structure: nested notification objects
        if (item && item.notification) {
          const n = item.notification;
          // Prefer nested values, fallback to top-level if necessary
          return {
            notificationId: n.notificationId ?? item.notificationId ?? item.id,
            title: n.title ?? item.title ?? '',
            content: n.content ?? item.content ?? '',
            isRead: n.isRead ?? item.isRead ?? false,
            createdDate: n.createdDate ?? item.createdDate ?? '',
            type: n.type ?? item.type,
            status: n.status ?? item.status,
            duration: n.duration ?? item.duration,
            startDate: n.startDate ?? item.startDate,
            endDate: n.endDate ?? item.endDate,
            sender: n.sender ?? item.sender
          } as Notification;
        }
        // New flat structure - return item directly
        return {
          notificationId: item.notificationId ?? item.id,
          title: item.title ?? '',
          content: item.content ?? '',
          isRead: item.isRead ?? false,
          createdDate: item.createdDate ?? '',
          type: item.type,
          status: item.status,
          duration: item.duration,
          startDate: item.startDate,
          endDate: item.endDate,
          sender: item.sender
        } as Notification;
      });

      // Check if there's more data (if returned data is less than page size, no more data)
      if (normalized.length < 50) {
        setHasMore(false);
      } else {
        setHasMore(true);
      }

      if (append) {
        // Append new notifications to existing ones
        setNotifications((prev) => [...prev, ...normalized]);
      } else {
        // Replace notifications for initial load or filter change
        setNotifications(normalized);
        // Get unreadCount directly from API response
        if (
          filterType === 'all' &&
          response.data?.payload?.unreadCount !== undefined
        ) {
          setUnreadCount(response.data.payload.unreadCount);
        } else {
          // Fetch all notifications in background to update count
          fetchAllNotificationsForCount();
        }
      }
    } catch (error) {
      // console.error('Error fetching notifications:', error);
      if (!append) {
        setNotifications([]);
        setLoadFailed(true);
        if (filterType === 'all') {
          setUnreadCount(0);
        }
      }
      setHasMore(false);
    } finally {
      setLoading(false);
      setIsLoadingMore(false);
    }
  };

  const markAsRead = async (notificationId: number) => {
    try {
      await markNotificationRead(notificationId.toString());
      setNotifications((prev) => {
        const updated = prev.map((n) =>
          n.notificationId === notificationId ? { ...n, isRead: true } : n
        );
        return updated;
      });
      // Refresh unread count from all notifications
      fetchAllNotificationsForCount();
    } catch (error) {
      // console.error('Error marking notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      // Refresh unread count from all notifications to ensure accuracy
      fetchAllNotificationsForCount();

      toast.success(t('notif.allRead'));
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  const loadMoreNotifications = useCallback(async () => {
    if (!hasMore || isLoadingMore || loading) return;

    const nextPage = currentPage + 1;
    setCurrentPage(nextPage);
    await fetchNotifications(activeFilter, nextPage, true);
  }, [hasMore, isLoadingMore, loading, currentPage, activeFilter]);

  // Handle scroll to load more (works during search too)
  useEffect(() => {
    if (!scrollContainer || !isOpen) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
      // Load more when user is within 100px of bottom
      if (scrollHeight - scrollTop - clientHeight < 100) {
        loadMoreNotifications();
      }
    };

    scrollContainer.addEventListener('scroll', handleScroll);
    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll);
    };
  }, [isOpen, loadMoreNotifications, scrollContainer]);

  // Auto-load more pages when searching if filtered results don't fill the container
  useEffect(() => {
    if (
      !isOpen ||
      searchQuery.trim() === '' ||
      loading ||
      isLoadingMore ||
      !hasMore
    )
      return;

    if (!scrollContainer) return;

    // Check if we need to load more (if filtered results are less than container height)
    const checkAndLoadMore = () => {
      const { scrollHeight, clientHeight } = scrollContainer;
      // If content doesn't fill the container and we have more data, load more pages
      // This ensures search works across all loaded pages
      if (scrollHeight <= clientHeight + 50 && hasMore && !isLoadingMore) {
        loadMoreNotifications();
      }
    };

    // Small delay to let the DOM update after filtering
    const timeoutId = setTimeout(checkAndLoadMore, 300);
    return () => clearTimeout(timeoutId);
  }, [
    notifications.length,
    activeTab,
    searchQuery,
    isOpen,
    loading,
    isLoadingMore,
    hasMore,
    loadMoreNotifications,
    scrollContainer
  ]);

  useEffect(() => {
    if (isOpen) {
      // Reset pagination when opening panel or changing filter
      setCurrentPage(0);
      setHasMore(true);
      fetchNotifications(activeFilter, 0, false);
    } else {
      // Reset the user selection flag and initial load flag when panel closes
      setHasUserSelectedTab(false);
      setIsInitialLoad(true);
      // Reset pagination when closing
      setCurrentPage(0);
      setHasMore(true);
    }
  }, [isOpen, activeFilter]);

  // Fetch notifications on mount so unreadCount shows immediately after login
  useEffect(() => {
    setCurrentPage(0);
    setHasMore(true);
    fetchNotifications(activeFilter, 0, false);
  }, []);

  // Set initial tab based on unread count only on first load (not for department)
  useEffect(() => {
    if (
      isOpen &&
      !loading &&
      isInitialLoad &&
      !hasUserSelectedTab &&
      notifications.length > 0 &&
      activeFilter !== 'department'
    ) {
      const hasUnread = notifications.some((n: Notification) => !n.isRead);
      if (hasUnread) {
        setActiveTab('unread');
      } else {
        setActiveTab('all');
      }
      setIsInitialLoad(false); // Mark that initial load is complete
    } else if (
      isOpen &&
      !loading &&
      isInitialLoad &&
      !hasUserSelectedTab &&
      notifications.length > 0 &&
      activeFilter === 'department'
    ) {
      setIsInitialLoad(false);
    }
  }, [
    isOpen,
    loading,
    isInitialLoad,
    hasUserSelectedTab,
    notifications.length,
    activeFilter
  ]);

  // Filter notifications based on search query and active tab
  // This filters all loaded notifications (from all pages), so search works across paginated data
  // unread in the category shown (the bell's total covers everything)
  const unreadHere =
    activeFilter === 'all'
      ? unreadCount
      : notifications.filter((n) => !n.isRead).length;

  const filteredNotifications = notifications.filter((notification) => {
    const matchesTab = activeTab === 'all' || !notification.isRead;
    const matchesSearch =
      searchQuery === '' ||
      notification.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      notification.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      notification.sender?.name
        ?.toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      notification.sender?.fullName
        ?.toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      notification.status?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const retry = () => {
    setCurrentPage(0);
    setHasMore(true);
    fetchNotifications(activeFilter, 0, false);
  };

  return (
    <>
      {/* Bell: 40px, with the unread count */}
      <span className="relative inline-flex">
        <IconButton
          label={
            unreadCount > 0
              ? t('notif.bellUnread', {
                  n: unreadCount > 99 ? '99+' : unreadCount
                })
              : t('notif.title')
          }
          tooltip={false}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          icon={<BellIcon size={22} color="currentColor" aria-hidden />}
          className="text-secondary-fg"
        />
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="pointer-events-none absolute -right-0.5 -top-0.5"
          >
            <CountBadge
              count={unreadCount}
              className="ring-2 ring-background"
            />
          </span>
        )}
      </span>

      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent
          side="right"
          // phones: full screen (over the top bar and tab bar); larger screens: a 448px side panel
          className="gap-0 p-0 pt-[env(safe-area-inset-top)] sm:pt-0"
        >
          {/* Header: title + mark all read (the Sheet adds the close button top-right) */}
          <div className="flex min-h-14 items-center gap-2 py-2 pl-4 pr-14">
            <SheetTitle className="min-w-0 flex-1 text-xl font-bold">
              {t('notif.title')}
            </SheetTitle>
            <SheetDescription className="sr-only">
              {t('notif.caughtUpHint')}
            </SheetDescription>
            <IconButton
              label={t('notif.markAllRead')}
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
              icon={<TickCircle size={20} color="currentColor" aria-hidden />}
              tooltipSide="bottom"
            />
          </div>

          {/* Search, read state, category */}
          <div className="space-y-2 border-b border-border px-4 pb-2">
            <SearchBox
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder={t('notif.searchPlaceholder')}
              label={t('notif.search')}
            />
            <Tabs
              value={activeTab}
              onValueChange={(v) => {
                setActiveTab(v as 'all' | 'unread');
                setHasUserSelectedTab(true);
              }}
            >
              <TabsList
                variant="underline"
                aria-label={t('notif.readState')}
                className="border-b-0"
              >
                <TabsTrigger
                  value="unread"
                  count={unreadHere || undefined}
                  countLabel={
                    unreadHere
                      ? t('notif.bellUnread', { n: unreadHere })
                      : undefined
                  }
                >
                  {t('notif.unread')}
                </TabsTrigger>
                <TabsTrigger value="all">{t('notif.all')}</TabsTrigger>
              </TabsList>
            </Tabs>
            <FilterChips
              label={t('notif.category')}
              value={activeFilter}
              onChange={setActiveFilter}
              options={[
                { key: 'all', label: t('notif.all') },
                { key: 'my-request', label: t('notif.myRequests') },
                { key: 'department', label: t('notif.department') }
              ]}
            />
          </div>

          {/* List, grouped into Today and Earlier */}
          <div
            ref={setScrollContainer}
            className="custom-scroll min-h-0 flex-1 overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-2"
          >
            {loading ? (
              // same shape as a notification row: icon, title + time, two text lines, status chip
              <Loading className="pt-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3 px-4 py-3">
                    <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-2">
                        <Skeleton
                          className={`h-4 ${i % 2 ? 'w-1/2' : 'w-2/3'}`}
                        />
                        <Skeleton className="ml-auto h-3 w-10 shrink-0" />
                      </div>
                      <Skeleton className="mt-2 h-3 w-full" />
                      <Skeleton className="mt-1.5 h-3 w-4/5" />
                      <Skeleton className="mt-2 h-5 w-16 rounded-full" />
                    </div>
                  </div>
                ))}
              </Loading>
            ) : loadFailed ? (
              <div className="p-4">
                <ErrorState
                  compact
                  message={t('notif.loadFailed')}
                  onRetry={retry}
                />
              </div>
            ) : filteredNotifications.length === 0 ? (
              <EmptyState
                compact
                className="min-h-[260px]"
                icon={
                  searchQuery ? (
                    <SearchNormal1 size={40} color="currentColor" />
                  ) : (
                    <NotificationBing size={40} color="currentColor" />
                  )
                }
                title={
                  searchQuery
                    ? t('notif.noResults')
                    : activeTab === 'unread'
                    ? t('notif.caughtUp')
                    : t('notif.empty')
                }
                hint={
                  !searchQuery && activeTab === 'unread'
                    ? t('notif.caughtUpHint')
                    : undefined
                }
              />
            ) : (
              <>
                {(['today', 'earlier'] as const).map((group) => {
                  const items = filteredNotifications.filter((n) => {
                    const d = n.createdDate ? new Date(n.createdDate) : null;
                    const today = !!d && isValid(d) && isToday(d);
                    return group === 'today' ? today : !today;
                  });
                  if (!items.length) return null;
                  return (
                    <section key={group} aria-labelledby={`notif-${group}`}>
                      <h3
                        id={`notif-${group}`}
                        className="px-4 pb-1 pt-3 text-xs font-semibold text-muted-foreground"
                      >
                        {group === 'today'
                          ? t('notif.today')
                          : t('notif.earlier')}
                      </h3>
                      <ul>
                        {items.map((n) => {
                          const when = n.createdDate
                            ? formatNotificationRelativeTime(
                                n.createdDate,
                                t,
                                lang
                              )
                            : '';
                          const dept = activeFilter === 'department';
                          const heading = dept
                            ? n.sender?.fullName || '—'
                            : n.status === 'REQUEST'
                            ? kindLabel(n.type)
                            : n.title;
                          const body = dept
                            ? [
                                kindLabel(n.type),
                                n.startDate && n.endDate
                                  ? fmtRange(n.startDate, n.endDate, lang)
                                  : ''
                              ]
                                .filter(Boolean)
                                .join(' · ')
                            : n.content;
                          const showPhoto = dept || n.status === 'REQUEST';
                          return (
                            <li key={n.notificationId}>
                              <button
                                type="button"
                                // also marks it as read
                                onClick={() => handleNotificationClick(n)}
                                className={cn(
                                  'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                                  n.isRead
                                    ? 'hover:bg-gray-50 dark:hover:bg-white/5'
                                    : 'bg-primary-soft hover:bg-indigo-100 dark:hover:bg-indigo-500/20'
                                )}
                              >
                                <span className="relative shrink-0">
                                  {showPhoto ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={
                                        n.sender?.profilePhoto &&
                                        n.sender.profilePhoto.trim() !== ''
                                          ? n.sender.profilePhoto
                                          : getAssetPath('/default_profile.png')
                                      }
                                      alt=""
                                      className="h-11 w-11 rounded-full object-cover"
                                    />
                                  ) : (
                                    <span
                                      className={cn(
                                        'flex h-11 w-11 items-center justify-center rounded-full',
                                        TONE_CLASSES[
                                          KIND_TONE[kindKey(n.type)] ??
                                            'neutral'
                                        ]
                                      )}
                                    >
                                      <KindIcon type={n.type} />
                                    </span>
                                  )}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-start gap-2">
                                    <span
                                      className={cn(
                                        'min-w-0 flex-1 text-sm',
                                        n.isRead
                                          ? 'text-secondary-fg'
                                          : 'font-semibold text-foreground'
                                      )}
                                    >
                                      {heading}
                                    </span>
                                    {when && (
                                      <time
                                        dateTime={n.createdDate}
                                        className="shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground"
                                      >
                                        {when}
                                      </time>
                                    )}
                                  </span>
                                  {body && (
                                    <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">
                                      {body}
                                    </span>
                                  )}
                                  {n.status && !dept && (
                                    <Badge
                                      tone={statusTone('request', n.status)}
                                      className="mt-1.5"
                                    >
                                      {statusLabel(n.status)}
                                    </Badge>
                                  )}
                                </span>
                                {/* unread: tinted row + indigo dot (and its name for screen readers) */}
                                {!n.isRead && (
                                  <UnreadDot
                                    label={t('notif.unread')}
                                    className="mt-2"
                                  />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
                {isLoadingMore && (
                  <div className="flex items-center justify-center py-4">
                    <Spinner label={t('notif.loadingMore')} />
                  </div>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* The request a notification is about: approvers decide, senders follow it */}
      <RequestDialog
        id={selectedRequestId}
        onClose={() => setSelectedRequestId(null)}
      />
    </>
  );
}
