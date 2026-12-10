'use client';

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import { useSidebar } from '@/hooks/useSidebar';
import {
  Button,
  Card,
  CardBody,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Spinner
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { CalendarAdd } from 'iconsax-react';
import { useTheme } from 'next-themes';
import { getAllHolidays, syncPublicHoliday } from '@/backend/publicHoliday';
import { getAllAnnouncementsForUser } from '@/backend/announcements';
import { Loader2 } from 'lucide-react';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { useSearchParams } from 'next/navigation';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 8 }, (_, i) => CURRENT_YEAR - 3 + i);
const CALENDAR_HEADER_HEIGHT = 48;

export default function HolidayPage() {
  const searchParams = useSearchParams();
  const startParam = searchParams.get('start');

  const [selectedYear, setSelectedYear] = useState<string>(() => {
    if (startParam) {
      const year = new Date(startParam).getFullYear();
      if (!Number.isNaN(year)) return String(year);
    }
    return String(CURRENT_YEAR);
  });
  const [events, setEvents] = useState<any[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [calendarHeight, setCalendarHeight] = useState(600);
  const [headerTitle, setHeaderTitle] = useState('');
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncYear, setSyncYear] = useState<string>(String(CURRENT_YEAR));
  const { theme } = useTheme();
  const userRoles = useSelector((state: RootState) => state.usersLMS.userRole);

  const { isMinimized } = useSidebar();
  const containerRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<FullCalendar | null>(null);

  const updateWeekendColors = useCallback(() => {
    document.querySelectorAll('.fc-daygrid-day').forEach((cell) => {
      const el = cell as HTMLElement;
      const dateStr = cell.getAttribute('data-date');
      if (!dateStr) return;
      const date = new Date(dateStr);
      const day = date.getDay();
      if (day === 0 || day === 6) {
        el.style.backgroundColor = theme === 'dark' ? '#2a2a2a' : '#f4f4f5';
      }
    });
  }, [theme]);

  useEffect(() => {
    updateWeekendColors();
  }, [updateWeekendColors]);

  const calculateCalendarHeight = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const topOffset = rect.top;
    const padding = 40;
    const availableHeight = viewportHeight - topOffset - padding;
    const minHeight = 400;
    const maxHeight = 700;
    setCalendarHeight(
      Math.max(minHeight, Math.min(maxHeight, availableHeight))
    );
    setTimeout(() => calendarRef.current?.getApi().updateSize(), 50);
  }, []);

  useEffect(() => {
    const t = setTimeout(calculateCalendarHeight, 100);
    window.addEventListener('resize', calculateCalendarHeight);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', calculateCalendarHeight);
    };
  }, [calculateCalendarHeight]);

  useEffect(() => {
    const t = setTimeout(calculateCalendarHeight, 300);
    return () => clearTimeout(t);
  }, [isMinimized, calculateCalendarHeight]);

  const fetchData = useCallback(
    async (year: number) => {
      const start = `${year}-01-01`;
      const end = `${year}-12-31`;
      setIsLoadingList(true);
      try {
        const [res, announcementsRes] = await Promise.all([
          getAllHolidays(start, end),
          getAllAnnouncementsForUser()
        ]);
        const list = res?.data?.payload ?? [];
        const raw = Array.isArray(list) ? list : [];
        const formatted = raw.map((h: any) => {
          const date = h.date ?? h.start_date;
          const nextDay = new Date(date);
          nextDay.setDate(nextDay.getDate() + 1);
          return {
            title: h.name || h.description || 'Public Holiday',
            start: date,
            end: nextDay.toISOString().split('T')[0],
            color: theme === 'dark' ? '#3f3f46' : '#fef2f2',
            textColor: theme === 'dark' ? '#ffe6e6' : '#ff0000',
            extendedProps: { isHoliday: true }
          };
        });
        const announcementList = announcementsRes?.data?.payload || [];
        const formattedAnnouncements = announcementList.map((a: any) => ({
          id: `a-${a.id}`,
          title: a.title,
          start: a.createdAt,
          allDay: true,
          extendedProps: { isAnnouncement: true }
        }));

        setEvents([...formatted, ...formattedAnnouncements]);
      } catch {
        toast.error('Failed to load holidays');
        setEvents([]);
      } finally {
        setIsLoadingList(false);
      }
    },
    [theme]
  );

  useEffect(() => {
    fetchData(parseInt(selectedYear, 10) || CURRENT_YEAR);
  }, []);

  // When theme changes, update event colors only (no API refetch)
  useEffect(() => {
    setEvents((prev) =>
      prev.map((e) => ({
        ...e,
        color: theme === 'dark' ? '#3f3f46' : '#fef2f2',
        textColor: theme === 'dark' ? '#ffe6e6' : '#ff0000'
      }))
    );
  }, [theme]);

  const handleSyncClick = () => {
    setSyncYear(selectedYear);
    setIsSyncModalOpen(true);
  };

  const handleSyncConfirm = async () => {
    const year = parseInt(syncYear, 10);
    if (Number.isNaN(year)) {
      toast.error('Please select a year');
      return;
    }
    setIsSyncing(true);
    try {
      const response = await syncPublicHoliday(year);
      toast.success(response?.data?.message);
      setIsSyncModalOpen(false);
      setSelectedYear(String(year));
      calendarRef.current?.getApi().gotoDate(new Date(year, 0, 1));
      fetchData(year);
    } catch {
      toast.error('Failed to sync holidays');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncModalClose = () => {
    if (!isSyncing) setIsSyncModalOpen(false);
  };

  const handleYearChange = (keys: Iterable<unknown>) => {
    const v = Array.from(keys)[0];
    if (v) {
      setSelectedYear(String(v));
      const y = parseInt(String(v), 10);
      if (!Number.isNaN(y)) {
        setTimeout(() => {
          calendarRef.current?.getApi().gotoDate(new Date(y, 0, 1));
        }, 50);
      }
    }
  };

  const yearItems = useMemo(
    () => YEARS.map((y) => ({ key: String(y), label: String(y) })),
    []
  );

  const initialDate = useMemo(() => {
    if (startParam) {
      const d = new Date(startParam);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  }, [startParam]);

  return (
    <div className="h-full flex-1 px-5 pt-5 dark:bg-background">
      <div
        ref={containerRef}
        className="calendar-container relative flex w-full flex-col"
        style={{ height: `${calendarHeight}px` }}
      >
        {/* Custom header: today | prev/next | title | status pills */}
        <div className="flex shrink-0 items-start justify-between border-default-200 px-1 dark:border-default-100">
          <div className="flex items-center justify-between">
            <h2 className="mb-4 flex items-center gap-2 text-2xl font-bold text-[#596AF4] dark:text-white">
              <CalendarAdd variant="Bold" size={28} />
              Khmer Holiday
            </h2>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1">
              <div className="px-3 text-base font-semibold text-foreground">
                {headerTitle || ' '}
              </div>
              <button
                type="button"
                onClick={() => calendarRef.current?.getApi().today()}
                className="rounded border px-2 py-1 text-sm font-medium text-foreground hover:bg-default-100"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => calendarRef.current?.getApi().prev()}
                className="rounded-full px-2 text-foreground hover:bg-default-100"
                aria-label="Previous"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => calendarRef.current?.getApi().next()}
                className="rounded-full px-2 text-foreground hover:bg-default-100"
                aria-label="Next"
              >
                ›
              </button>
            </div>
            <div className="flex items-center gap-2">
              {userRoles?.includes('HR_ADMIN') && (
                <Button
                  color="primary"
                  onPress={handleSyncClick}
                  className="flex h-7 items-center gap-2 rounded-lg bg-[#596AF4] text-white"
                >
                  Syncs
                </Button>
              )}
            </div>
          </div>
        </div>
        <Modal
          isOpen={isSyncModalOpen}
          onClose={handleSyncModalClose}
          placement="center"
        >
          <ModalContent>
            <ModalHeader className="flex flex-col gap-1">
              Sync public holidays
            </ModalHeader>
            <ModalBody className="py-0">
              <Select
                label="Year"
                placeholder="Select year"
                selectedKeys={syncYear ? [syncYear] : []}
                onSelectionChange={(keys) => {
                  const v = Array.from(keys)[0];
                  if (v) setSyncYear(String(v));
                }}
              >
                {yearItems.map((item) => (
                  <SelectItem key={item.key}>{item.label}</SelectItem>
                ))}
              </Select>
            </ModalBody>
            <ModalFooter>
              <Button
                variant="light"
                onPress={handleSyncModalClose}
                className="h-8 rounded-lg border text-black dark:text-white"
              >
                Cancel
              </Button>
              <Button
                color="primary"
                onPress={handleSyncConfirm}
                className="h-8 rounded-lg bg-[#596AF4] dark:text-white"
              >
                {isSyncing ? (
                  <Loader2 className="size-[18px] shrink-0 animate-spin" />
                ) : (
                  'Sync'
                )}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
        {isLoadingList && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white dark:bg-background">
            <div
              className="h-6 w-6 animate-spin rounded-full border-b-2 border-blue-600"
              aria-hidden
            />
          </div>
        )}
        <div
          className="holiday-calendar w-full"
          style={{
            height: `${Math.max(
              300,
              calendarHeight - CALENDAR_HEADER_HEIGHT
            )}px`
          }}
        >
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin]}
            initialView="dayGridMonth"
            initialDate={initialDate}
            firstDay={0}
            height={Math.max(300, calendarHeight - CALENDAR_HEADER_HEIGHT)}
            aspectRatio={undefined}
            handleWindowResize
            fixedWeekCount={false}
            showNonCurrentDates
            dayMaxEvents={false}
            headerToolbar={false}
            events={events}
            eventClassNames={(info) =>
              info.event.extendedProps?.isHoliday
                ? 'select-none holiday-event'
                : 'select-none'
            }
            eventDidMount={(info) => {
              info.el.setAttribute('data-title', info.event.title);
            }}
            dayCellClassNames={() => 'select-none'}
            datesSet={(dateInfo) => {
              const viewStart = new Date(dateInfo.view.currentStart);
              setHeaderTitle(
                viewStart.toLocaleDateString('en-US', {
                  month: 'long',
                  year: 'numeric'
                })
              );
              const viewYear = viewStart.getFullYear();
              if (selectedYear !== String(viewYear)) {
                setSelectedYear(String(viewYear));
                fetchData(viewYear);
              }
              setTimeout(calculateCalendarHeight, 200);
            }}
            viewDidMount={() => {
              setTimeout(calculateCalendarHeight, 150);
            }}
            windowResize={() => calculateCalendarHeight()}
            dayCellDidMount={() => updateWeekendColors()}
          />
        </div>
      </div>
    </div>
  );
}
