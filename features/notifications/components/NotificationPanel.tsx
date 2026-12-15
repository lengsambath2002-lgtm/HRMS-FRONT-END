'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getMyRequestNotifications,
  getDepartmentNotifications,
  getNotificationById
} from '@/features/notifications/api/notification';
import { Bell, BellOff, CheckCheck, X, Search } from 'lucide-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  differenceInSeconds,
  format,
  formatDistanceToNowStrict,
  isToday,
  isValid
} from 'date-fns';
import toast from 'react-hot-toast';
import Image from 'next/image';
import { getAssetPath } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
import LeaveDetail from '@/features/leave/components/leaveDetail';
import { useRouter } from 'next/navigation';
import OverTimeDetail from '@/features/overtime/components/overTimeDetail';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';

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

/** Avoid date-fns "fuzzy" rounding (e.g. ~2.5 min → "3 minutes") and small server/client skew → "in X minutes". */
function formatNotificationRelativeTime(createdDate: string): string {
  const date = new Date(createdDate);
  if (!isValid(date)) return 'No date';

  const now = new Date();
  const secondsAhead = differenceInSeconds(date, now);
  if (secondsAhead >= 0 && secondsAhead <= 300) {
    return 'Just now';
  }

  const secondsAgo = differenceInSeconds(now, date);
  if (secondsAgo >= 0 && secondsAgo < 60) {
    return 'Just now';
  }

  if (!isToday(date)) {
    return format(date, 'dd/MM/yyyy HH:mm');
  }

  return formatDistanceToNowStrict(date, {
    addSuffix: true,
    roundingMethod: 'floor'
  });
}

/** Colour of the status pill on a notification (approved, rejected, reminder, ...). */
function statusPill(status: string) {
  switch (status) {
    case 'APPROVED':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
    case 'REJECTED':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
    case 'CANCELLED':
      return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300';
    case 'REQUEST':
    case 'PENDING':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
    default:
      return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300';
  }
}

export default function NotificationPanel() {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTab, setActiveTab] = useState<'all' | 'unread'>('unread');
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'my-request' | 'department'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [hasUserSelectedTab, setHasUserSelectedTab] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const bellButtonRef = useRef<HTMLButtonElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  //pagination state
  const [currentPage, setCurrentPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // State for LeaveDetail popup
  // Escape closes the panel (clicking outside already does)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);
  const [isOpenViewModel, setIsOpenViewModel] = useState(false);
  const [isOpenleaveModel, setIsOpenleaveViewModel] = useState(false);

  const [paramid, setUid] = useState(null);
  const [leaveData, setLeaveData] = useState<any>(null); // store leave detail
  const [isViewMode, setIsViewMode] = useState(true);
  const router = useRouter();
  const userRoles = useSelector((state: RootState) => state.usersLMS.userRole);
  // Detail modal states
  const [isLeaveDetailOpen, setIsLeaveDetailOpen] = useState(false);
  const [isOvertimeDetailOpen, setIsOvertimeDetailOpen] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(
    null
  );
  const [selectedRequestType, setSelectedRequestType] = useState<string>('');

  const setLeaveDetailOpen = useCallback((open: boolean) => {
    setIsLeaveDetailOpen(open);
    if (!open) {
      setSelectedRequestId(null);
      setSelectedRequestType('');
    }
  }, []);

  const setOvertimeDetailOpen = useCallback((open: boolean) => {
    setIsOvertimeDetailOpen(open);
    if (!open) {
      setSelectedRequestId(null);
      setSelectedRequestType('');
    }
  }, []);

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

      // Request forms: waiting for my decision → Approvals; decided → My requests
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
            : `/requests?type=forms${open ? `&${open}` : ''}`
        );
        return;
      }

      // Check-in / check-out reminders open the Check in page
      if ((notification.type || '').startsWith('REMINDER_')) {
        setIsOpen(false);
        router.push('/checkin');
        return;
      }

      // Fetch full notification details
      const response = await getNotificationById(
        notification.notificationId.toString()
      );

      // Handle different response structures
      let notificationData: any = null;
      if (response.data) {
        if (response.data.payload) {
          notificationData = response.data.payload;
        } else if (response.data.notification) {
          notificationData = response.data.notification;
        } else if (response.data) {
          notificationData = response.data;
        }
      }

      // Extract request ID from notification
      const requestId =
        notificationData?.leaveId ||
        notificationData?.overtimeId ||
        notificationData?.id ||
        notificationData?.requestId ||
        notificationData?.referenceId ||
        notificationData?.reference?.leaveId ||
        notificationData?.reference?.overtimeId ||
        notificationData?.reference?.id ||
        (() => {
          const content = notification.content || '';
          const idMatch = content.match(/(?:id|request|#)\s*:?\s*(\d+)/i);
          return idMatch ? parseInt(idMatch[1]) : null;
        })() ||
        null;

      if (!requestId) {
        toast.error('Unable to find request ID in notification');
        return;
      }

      // Determine if it's a leave or overtime request based on type
      const notificationType = notification.type || '';
      const isOvertimeType =
        notificationType === 'WEEK_DAY' ||
        notificationType === 'Week Day' ||
        notificationType === 'WEEKEND' ||
        notificationType === 'Weekend' ||
        notificationType === 'HOLIDAY' ||
        notificationType === 'Holiday';

      const isLeaveType =
        notificationType === 'ANNUAL_LEAVE' ||
        notificationType === 'Annual Leave' ||
        notificationType === 'SICK_LEAVE' ||
        notificationType === 'Sick Leave' ||
        notificationType === 'SPECIAL_LEAVE' ||
        notificationType === 'Special Leave' ||
        notificationType === 'MATERNITY_LEAVE' ||
        notificationType === 'Maternity Leave' ||
        notificationType === 'WORK_RELATED_LEAVE' ||
        notificationType === 'Work Related Leave';
      // If we can't determine from type, check the notification content or title
      if (!isOvertimeType && !isLeaveType) {
        const content = (notification.content || '').toLowerCase();
        const title = (notification.title || '').toLowerCase();

        if (content.includes('overtime') || title.includes('overtime')) {
          setSelectedRequestId(requestId);
          setSelectedRequestType('overtime');
          setIsOvertimeDetailOpen(true);
          return;
        } else if (
          content.includes('leave') ||
          title.includes('leave') ||
          notification.status === 'REQUEST'
        ) {
          setSelectedRequestId(requestId);
          setSelectedRequestType('leave');
          setIsLeaveDetailOpen(true);
          return;
        } else {
          toast.error('Unable to determine request type');
          return;
        }
      }

      // Navigate first, then open popup
      if (isOvertimeType) {
        setSelectedRequestId(requestId);
        setSelectedRequestType('overtime');
        setIsOvertimeDetailOpen(true);
      } else if (isLeaveType) {
        setSelectedRequestId(requestId);
        setSelectedRequestType('leave');
        setIsLeaveDetailOpen(true);
      } else {
        toast.error('Unknown notification type');
      }
    } catch (error) {
      console.error('Error fetching notification details:', error);
      toast.error('Failed to load notification details');
    }
  };

  const getTypeIcon = (type?: string) => {
    switch (type) {
      case 'ANNUAL_LEAVE':
      case 'Annual Leave':
        return (
          <Image
            src={getAssetPath('/svg/annual.svg')}
            alt="leave"
            width={20}
            height={20}
          />
        );
      case 'SICK_LEAVE':
      case 'Sick Leave':
        return (
          <Image
            src={getAssetPath('/svg/sick.svg')}
            alt="leave"
            width={20}
            height={20}
          />
        );
      case 'SPECIAL_LEAVE':
      case 'Special Leave':
        return (
          <Image
            src={getAssetPath('/svg/spacial.svg')}
            alt="leave"
            width={20}
            height={20}
          />
        );
      case 'MATERNITY_LEAVE':
      case 'Maternity Leave':
        return (
          <Image
            src={getAssetPath('/svg/materity.png')}
            alt="leave"
            width={20}
            height={20}
          />
        );
      case 'WORK_RELATED_LEAVE':
      case 'Work Related Leave':
        return (
          <Image
            src={getAssetPath('/svg/work_related_leave.png')}
            alt="leave"
            width={20}
            height={20}
          />
        );
      case 'WEEK_DAY':
      case 'Week Day':
      case 'WEEKEND':
      case 'Weekend':
      case 'HOLIDAY':
      case 'Holiday':
        return (
          <Image
            src={getAssetPath('/svg/overtime.svg')}
            alt="leave"
            width={20}
            height={20}
          />
        );
      case 'REMINDER_CHECK_IN':
      case 'REMINDER_CHECK_OUT':
        return (
          <span className="text-base leading-none" aria-hidden>
            ⏰
          </span>
        );
      case 'FORM_REQUEST':
      case 'FORM_DECIDED':
        return (
          <span className="text-base leading-none" aria-hidden>
            📝
          </span>
        );
      case 'BOARD_POST':
        return (
          <span className="text-base leading-none" aria-hidden>
            📢
          </span>
        );
      case 'BOARD_MUST_READ':
      case 'BOARD_REMINDER':
        return (
          <span className="text-base leading-none" aria-hidden>
            📌
          </span>
        );
    }
  };
  const getBgColor = (type?: string) => {
    switch (type) {
      case 'ANNUAL_LEAVE':
      case 'Annual Leave':
        return 'bg-[#DFF7FC]';
      case 'SICK_LEAVE':
      case 'Sick Leave':
        return 'bg-[#FDF4E6]';
      case 'SPECIAL_LEAVE':
      case 'Special Leave':
        return 'bg-[#FBE9F1]';
      case 'MATERNITY_LEAVE':
      case 'Maternity Leave':
        return 'bg-purple-100';
      case 'WORK_RELATED_LEAVE':
      case 'Work Related Leave':
        return 'bg-[#F8B6FFFF]';
      case 'WEEK_DAY':
      case 'Week Day':
      case 'WEEKEND':
      case 'Weekend':
      case 'HOLIDAY':
      case 'Holiday':
        return 'bg-[#CCFBF1]';
      case 'REMINDER_CHECK_IN':
      case 'REMINDER_CHECK_OUT':
        return 'bg-amber-50';
      default:
        return 'bg-gray-100';
    }
  };
  // for format type status
  const formatTypeStatus = (type?: string) => {
    switch (type) {
      case 'ANNUAL_LEAVE':
        return 'Annual Leave';
      case 'SICK_LEAVE':
        return 'Sick Leave';
      case 'SPECIAL_LEAVE':
        return 'Special Leave';
      case 'MATERNITY_LEAVE':
        return 'Maternity Leave';
      case 'WORK_RELATED_LEAVE':
        return 'Work Related Leave';
      case 'WEEK_DAY':
        return 'Week Day';
      case 'WEEKEND':
        return 'Weekend';
      case 'HOLIDAY':
        return 'Holiday';
      case 'REMINDER_CHECK_IN':
        return 'Check-in reminder';
      case 'REMINDER_CHECK_OUT':
        return 'Check-out reminder';
      default:
        return type;
    }
  };

  const getTextColor = (type?: string) => {
    switch (type) {
      case 'ANNUAL_LEAVE':
        return 'text-blue-600';
      case 'SICK_LEAVE':
        return 'text-yellow-600';
      case 'SPECIAL_LEAVE':
        return 'text-pink-600';
      case 'MATERNITY_LEAVE':
        return 'text-purple-600';
      case 'WORK_RELATED_LEAVE':
        return 'text-yellow-600';
      case 'WEEK_DAY':
        return 'text-blue-600';
    }
    return 'text-gray-600';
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

      toast.success('You have read all notifications');
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setIsSearchOpen(false);
  };

  const loadMoreNotifications = useCallback(async () => {
    if (!hasMore || isLoadingMore || loading) return;

    const nextPage = currentPage + 1;
    setCurrentPage(nextPage);
    await fetchNotifications(activeFilter, nextPage, true);
  }, [hasMore, isLoadingMore, loading, currentPage, activeFilter]);

  // Handle scroll to load more (works during search too)
  useEffect(() => {
    const scrollContainer = scrollContainerRef.current;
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
  }, [isOpen, loadMoreNotifications]);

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

    const scrollContainer = scrollContainerRef.current;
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
    loadMoreNotifications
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

  // Handle click outside to close panel
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        isOpen &&
        panelRef.current &&
        bellButtonRef.current &&
        !panelRef.current.contains(event.target as Node) &&
        !bellButtonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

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

  return (
    <div className="relative">
      {/* Bell Icon */}
      <button
        ref={bellButtonRef}
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notifications"
        aria-expanded={isOpen}
        className="relative z-10 p-2 text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          fill="currentColor"
          className="h-5 w-5"
          viewBox="0 0 16 16"
        >
          <path d="M8 16a2 2 0 0 0 2-2H6a2 2 0 0 0 2 2M8 1.918l-.797.161A4 4 0 0 0 4 6c0 .628-.134 2.197-.459 3.742-.16.767-.376 1.566-.663 2.258h10.244c-.287-.692-.502-1.49-.663-2.258C12.134 8.197 12 6.628 12 6a4 4 0 0 0-3.203-3.92zM14.22 12c.223.447.481.801.78 1H1c.299-.199.557-.553.78-1C2.68 10.2 3 6.88 3 6c0-2.42 1.72-4.44 4.005-4.901a1 1 0 1 1 1.99 0A5 5 0 0 1 13 6c0 .88.32 4.2 1.22 6" />
        </svg>

        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white">
            {unreadCount > 99 ? <span className="w-7">99+</span> : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Panel. Rendered in <body>: inside the header it was trapped in the header's
          stacking context, so the phone tab bar (z-20) covered it. z-40 = above the tab bar, below
          the leave / overtime detail dialogs (z-50) that open from a notification. */}
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
            ></div>
            <div
              ref={panelRef}
              role="dialog"
              aria-label="Notifications"
              // phones: full screen over the top bar and tab bar; larger screens: a panel under the header
              className="fixed inset-0 z-40 flex h-[100dvh] w-full flex-col bg-white pt-[env(safe-area-inset-top)] transition-transform duration-300 dark:bg-background dark:text-white sm:inset-auto sm:right-0 sm:top-10 sm:mt-6 sm:h-[calc(100vh-4rem)] sm:w-[450px] sm:border-1 sm:border-gray-200 sm:pt-0 sm:shadow-lg sm:dark:border-gray-700"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header: title, then search / mark all read / close */}
              <div className="flex items-center gap-1 px-4 pb-2 pt-3">
                <h3 className="flex-1 text-xl font-semibold tracking-tight">
                  {t('notif.title')}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    isSearchOpen ? clearSearch() : setIsSearchOpen(true)
                  }
                  aria-label={t('notif.search')}
                  className={`rounded-full p-2 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800 ${
                    isSearchOpen ? 'bg-gray-100 dark:bg-gray-800' : ''
                  }`}
                >
                  <Search className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={markAllAsRead}
                  disabled={unreadCount === 0}
                  aria-label={t('notif.markAllRead')}
                  title={t('notif.markAllRead')}
                  className="rounded-full p-2 text-gray-600 hover:bg-gray-100 disabled:pointer-events-none disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <CheckCheck className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label={t('notif.close')}
                  className="rounded-full p-2 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Search, or one row of filter pills */}
              <div className="border-b border-gray-100 px-4 pb-3 dark:border-gray-800">
                {isSearchOpen ? (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('notif.searchPlaceholder')}
                      autoFocus
                      className="w-full rounded-full bg-gray-100 py-2 pl-9 pr-4 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:bg-gray-800 dark:text-white"
                    />
                  </div>
                ) : (
                  <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {/* read state: works with every category */}
                    <div
                      role="tablist"
                      className="flex shrink-0 rounded-full bg-gray-100 p-0.5 dark:bg-gray-800"
                    >
                      {(['unread', 'all'] as const).map((tab) => {
                        const on = activeTab === tab;
                        return (
                          <button
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            onClick={() => {
                              setActiveTab(tab);
                              setHasUserSelectedTab(true);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium transition ${
                              on
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-white'
                                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
                            }`}
                          >
                            {tab === 'unread'
                              ? t('notif.unread')
                              : t('notif.all')}
                            {tab === 'unread' && !!unreadHere && (
                              <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-semibold leading-[18px] text-white">
                                {unreadHere > 99 ? '99+' : unreadHere}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <span
                      className="h-5 w-px shrink-0 bg-gray-200 dark:bg-gray-700"
                      aria-hidden
                    />
                    {/* category: tap again to show everything */}
                    {(
                      [
                        { key: 'my-request', label: t('notif.myRequests') },
                        { key: 'department', label: t('notif.department') }
                      ] as const
                    ).map((c) => {
                      const on = activeFilter === c.key;
                      return (
                        <button
                          key={c.key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setActiveFilter(on ? 'all' : c.key)}
                          className={`shrink-0 rounded-full border px-3 py-1 text-sm font-medium transition ${
                            on
                              ? 'border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900'
                              : 'border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800'
                          }`}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* List, grouped into Today and Earlier */}
              <div
                ref={scrollContainerRef}
                className="custom-scroll flex-1 overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-0"
              >
                {loading ? (
                  // same shape as a notification row: icon, title + time, two text lines, status pill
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
                ) : filteredNotifications.length === 0 ? (
                  <div className="flex min-h-[260px] flex-col items-center justify-center px-8 text-center">
                    <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-800">
                      {searchQuery ? (
                        <Search className="h-6 w-6" />
                      ) : (
                        <BellOff className="h-6 w-6" />
                      )}
                    </span>
                    <p className="font-medium text-gray-900 dark:text-white">
                      {searchQuery
                        ? t('notif.noResults')
                        : activeTab === 'unread'
                        ? t('notif.caughtUp')
                        : t('notif.empty')}
                    </p>
                    {!searchQuery && activeTab === 'unread' && (
                      <p className="mt-1 text-sm text-gray-500">
                        {t('notif.caughtUpHint')}
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    {(['today', 'earlier'] as const).map((group) => {
                      const items = filteredNotifications.filter((n) => {
                        const d = n.createdDate
                          ? new Date(n.createdDate)
                          : null;
                        const today = !!d && isValid(d) && isToday(d);
                        return group === 'today' ? today : !today;
                      });
                      if (!items.length) return null;
                      return (
                        <section key={group}>
                          <h4 className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                            {group === 'today'
                              ? t('notif.today')
                              : t('notif.earlier')}
                          </h4>
                          {items.map((n) => {
                            const when = n.createdDate
                              ? formatNotificationRelativeTime(n.createdDate)
                              : '';
                            const dept = activeFilter === 'department';
                            const heading = dept
                              ? n.sender?.fullName || '—'
                              : n.status === 'REQUEST'
                              ? formatTypeStatus(n.type) ||
                                n.type?.toLowerCase().replace(/_/g, ' ')
                              : n.title;
                            const body = dept
                              ? [
                                  formatTypeStatus(n.type),
                                  n.startDate && n.endDate
                                    ? `${format(
                                        new Date(n.startDate),
                                        'dd MMM'
                                      )} – ${format(
                                        new Date(n.endDate),
                                        'dd MMM yyyy'
                                      )}`
                                    : ''
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : n.content;
                            const showPhoto = dept || n.status === 'REQUEST';
                            return (
                              <button
                                key={n.notificationId}
                                type="button"
                                // also marks it as read
                                onClick={() => handleNotificationClick(n)}
                                className={`relative flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-gray-50 dark:hover:bg-gray-800/60 ${
                                  !n.isRead
                                    ? 'bg-indigo-50/60 dark:bg-indigo-500/10'
                                    : ''
                                }`}
                              >
                                <span className="relative shrink-0">
                                  {showPhoto ? (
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
                                      className={`flex h-11 w-11 items-center justify-center rounded-full ${getBgColor(
                                        n.type
                                      )} dark:bg-gray-800`}
                                    >
                                      {getTypeIcon(n.type) || (
                                        <Bell className="h-5 w-5 text-gray-500" />
                                      )}
                                    </span>
                                  )}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-start gap-2">
                                    <span
                                      className={`min-w-0 flex-1 text-sm leading-snug ${
                                        n.isRead
                                          ? 'text-gray-700 dark:text-gray-300'
                                          : 'font-semibold text-gray-900 dark:text-white'
                                      }`}
                                    >
                                      {heading}
                                    </span>
                                    <span className="shrink-0 pt-0.5 text-xs text-gray-400">
                                      {when}
                                    </span>
                                  </span>
                                  {body && (
                                    <span className="mt-0.5 line-clamp-2 block text-sm text-gray-500 dark:text-gray-400">
                                      {body}
                                    </span>
                                  )}
                                  {n.status && !dept && (
                                    <span
                                      className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusPill(
                                        n.status
                                      )}`}
                                    >
                                      {t(`notif.status.${n.status}`) ===
                                      `notif.status.${n.status}`
                                        ? n.status.charAt(0) +
                                          n.status.slice(1).toLowerCase()
                                        : t(`notif.status.${n.status}`)}
                                    </span>
                                  )}
                                </span>
                                {/* unread shows as the tinted row; no dot (screen readers still hear it) */}
                                {!n.isRead && (
                                  <span className="sr-only">
                                    {t('notif.unread')}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </section>
                      );
                    })}
                    {isLoadingMore && (
                      <div className="flex items-center justify-center py-4">
                        <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-indigo-600"></div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </>,
          document.body
        )}
      {/* Leave Detail Modal - type="leavems" so Approve/Reject buttons show for managers */}
      {selectedRequestId && selectedRequestType === 'leave' && (
        <LeaveDetail
          isOpen={isLeaveDetailOpen}
          setIsOpen={setLeaveDetailOpen}
          param={selectedRequestId}
          mode="view"
          setIsReload={() => {}}
          refreshData={() => {}}
          type="leavems"
        />
      )}

      {/* Overtime Detail Modal - type="otms" so Approve/Reject buttons show for managers */}
      {selectedRequestId && selectedRequestType === 'overtime' && (
        <OverTimeDetail
          isOpen={isOvertimeDetailOpen}
          setIsOpen={setOvertimeDetailOpen}
          param={selectedRequestId}
          refreshData={() => {}}
          type="otms"
        />
      )}
    </div>
  );
}
