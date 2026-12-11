'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getMyRequestNotifications,
  getDepartmentNotifications,
  getNotificationById
} from '@/backend/notification';
import { Bell, X, Search } from 'lucide-react';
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
import LeaveDetail from '../leave/leaveDetail';
import { useRouter } from 'next/navigation';
import OverTimeDetail from '../overTime/overTimeDetail';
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

export default function NotificationPanel() {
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

  // Department view: single "All" list, no unread filter
  useEffect(() => {
    if (activeFilter === 'department') {
      setActiveTab('all');
    }
  }, [activeFilter]);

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

      {/* Notification Panel */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-[9998]"
            onClick={() => setIsOpen(false)}
          ></div>
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Notifications"
            className="border-top fixed right-0 top-10 z-[9999] mt-6 flex h-[calc(100vh-4rem)] w-[450px] flex-col border-1 border-gray-200 bg-white shadow-lg transition-transform duration-300 dark:border-gray-700 dark:bg-background dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
              <h3 className="text-lg font-semibold">Notifications</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsOpen(false)}
                  aria-label="Close notifications"
                  className="rounded-full p-1 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tabs — department filter: All only */}
            <div className="flex justify-between border-b border-gray-200 dark:border-gray-700">
              <div>
                {(activeFilter === 'department'
                  ? ['all']
                  : ['unread', 'all']
                ).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => {
                      setActiveTab(tab as 'unread' | 'all');
                      setHasUserSelectedTab(true);
                    }}
                    className={`px-4 py-2 text-sm font-medium ${
                      activeTab === tab
                        ? 'border-b-2 border-blue-600 text-blue-600'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {tab === 'unread' ? 'Unread' : 'All'}
                  </button>
                ))}
              </div>
              <button
                onClick={markAllAsRead}
                className="px-4 py-2 text-sm text-blue-600 hover:text-blue-700"
              >
                Read All
              </button>
            </div>

            {/* Filters */}
            <div className="flex h-[60px] items-center border-b border-gray-200 p-3 dark:border-gray-700">
              {!isSearchOpen ? (
                <>
                  <div className="flex w-full items-center justify-between">
                    <div className="flex items-center gap-2">
                      {[
                        { key: 'my-request', label: 'My Request' },
                        { key: 'department', label: 'Department' }
                      ].map(({ key, label }) => (
                        <button
                          key={key}
                          onClick={() =>
                            setActiveFilter(
                              activeFilter === key ? 'all' : (key as any)
                            )
                          }
                          className={`rounded-full px-3 py-1 text-sm ${
                            activeFilter === key
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => setIsSearchOpen(true)}
                      className="rounded-full p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <Search className="h-4 w-4 text-gray-600 dark:text-gray-300" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex w-full items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search"
                      autoFocus
                      className="w-full rounded-md border border-gray-300 bg-white py-2 pl-10 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder:text-gray-400"
                    />
                  </div>
                  <button
                    onClick={clearSearch}
                    className="text-sm font-medium text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable list area */}
            <div
              ref={scrollContainerRef}
              className="custom-scroll flex-1 overflow-y-auto"
            >
              {loading ? (
                <div className="flex h-full min-h-[200px] items-center justify-center">
                  <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-blue-600"></div>
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-gray-500">
                  <Search className="mb-2 h-6 w-6" />
                  <p className="text-sm">
                    {searchQuery
                      ? 'No result found'
                      : activeTab === 'unread'
                      ? 'No unread notifications'
                      : 'No notifications'}
                  </p>
                </div>
              ) : (
                <>
                  {filteredNotifications.map((n) => {
                    const formattedDate = n.createdDate
                      ? formatNotificationRelativeTime(n.createdDate)
                      : 'No date';
                    return activeFilter === 'department' ? (
                      <div
                        key={n.notificationId}
                        className={`cursor-pointer px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700 ${
                          !n.isRead ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                        }`}
                        onClick={() => {
                          if (!n.isRead) markAsRead(n.notificationId);
                          handleNotificationClick(n);
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-full">
                            <Image
                              src={
                                n.sender?.profilePhoto &&
                                n.sender.profilePhoto.trim() !== ''
                                  ? n.sender.profilePhoto
                                  : getAssetPath('/default_profile.png')
                              }
                              alt="Profile"
                              width={40}
                              height={40}
                              className="rounded-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                {/* <p className="text-sm font-semibold text-gray-900 dark:text-white">
                                  {n.sender?.fullName || 'Unknown'}
                                </p> */}
                                <span
                                  className={`text-sm font-medium ${getTextColor(
                                    n.type
                                  )} dark:text-white`}
                                >
                                  {formatTypeStatus(n.type) || 'Unknown'}
                                </span>
                                <p className="ml-1 whitespace-nowrap text-xs text-gray-400 dark:text-white">
                                  {formattedDate}
                                </p>
                              </div>
                              <p className="text-sm font-medium text-gray-900 dark:text-white">
                                {n.sender?.fullName || 'Unknown'}
                              </p>
                              <p className="mt-0.5 text-sm text-gray-600 dark:text-white">
                                {/* {n.duration ? `${n.duration} Days off` : ''} ·{' '} */}
                                Request Date :{' '}
                                {n.startDate && n.endDate
                                  ? `${format(
                                      new Date(n.startDate),
                                      'dd MMM'
                                    )} - ${format(
                                      new Date(n.endDate),
                                      'dd MMM yyyy'
                                    )}`
                                  : ''}
                              </p>
                              {/* <p className="mt-1 line-clamp-2 text-sm font-medium text-gray-600 dark:text-white">
                                {n.content
                                  .split('\n')[1]
                                  .split(' ')
                                  .slice(2)
                                  .join(' ')}
                              </p> */}
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        key={n.notificationId}
                        className={`cursor-pointer p-4 hover:bg-gray-50 dark:hover:bg-gray-700 ${
                          !n.isRead ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                        }`}
                        onClick={() =>
                          !n.isRead && markAsRead(n.notificationId)
                        }
                      >
                        <div
                          className="flex items-start gap-3"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNotificationClick(n);
                          }}
                        >
                          <div
                            className={`flex h-10 w-10 items-center justify-center rounded-full ${getBgColor(
                              n.type
                            )} dark:bg-gray-700 dark:text-white`}
                          >
                            {n?.status === 'REQUEST' ? (
                              <img
                                src={
                                  n?.sender?.profilePhoto !== ''
                                    ? n?.sender?.profilePhoto
                                    : getAssetPath('/default_profile.png')
                                }
                                alt={n?.sender?.fullName}
                                className="h-10 w-10 rounded-full object-cover"
                              />
                            ) : (
                              getTypeIcon(n.type)
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex justify-between">
                              <h4
                                className={`text-sm font-semibold ${
                                  n.isRead
                                    ? 'text-gray-600 dark:text-white'
                                    : 'text-gray-900 dark:text-white'
                                }`}
                              >
                                {n.status === 'REQUEST' ? (
                                  <>
                                    {n.type?.toLowerCase().replace(/_/g, ' ')}
                                  </>
                                ) : (
                                  n.title
                                )}{' '}
                                {n.status && (
                                  <span
                                    className={`ml-1 font-semibold ${
                                      n.status === 'REJECTED'
                                        ? 'text-red-600 dark:text-white'
                                        : n.status === 'APPROVED'
                                        ? 'text-green-600 dark:text-white'
                                        : n.status === 'CANCELLED'
                                        ? 'text-gray-500 dark:text-white'
                                        : n.status === 'REQUEST'
                                        ? 'text-yellow-600 dark:text-white'
                                        : 'text-blue-600 dark:text-white'
                                    }`}
                                  >
                                    | {n.status}
                                  </span>
                                )}
                              </h4>
                              <div className="flex items-center gap-3">
                                <p className="ml-1 whitespace-nowrap text-xs text-gray-400 dark:text-white">
                                  {formattedDate}
                                </p>
                                {!n.isRead && (
                                  <span className="h-2 w-2 rounded-full bg-blue-500 dark:bg-white"></span>
                                )}
                              </div>
                            </div>
                            {/* {(userRoles.includes('MANAGER_ADMIN') ||
                              userRoles.includes('HR_ADMIN')) && (
                              <p className="text-sm font-medium text-gray-900 dark:text-white">
                                {n.sender?.fullName}
                              </p>
                            )} */}
                            <p className="mt-1 line-clamp-2 text-sm text-blue-700 dark:text-white">
                              {n.content}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {isLoadingMore && (
                    <div className="flex items-center justify-center py-4">
                      <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-blue-600"></div>
                    </div>
                  )}
                  {/* {!hasMore && filteredNotifications.length > 0 && searchQuery.trim() === '' && (
                    <div className="py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                      No more notifications
                    </div>
                  )} */}
                </>
              )}
            </div>
          </div>
        </>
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
