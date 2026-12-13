'use client';

import { calendarOfDepartment } from '@/features/leave/api/leave';
import { useEffect, useState, useRef, useCallback } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import { useSidebar } from '@/hooks/useSidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
import { useTheme } from 'next-themes';
import { showToast } from '@/features/leave/api/leaveManage';
import { errorMessage } from '@/features/employees/api/management';

const getStatusColor = (status: string) => {
  switch (status) {
    case 'REJECTED':
      return '#FFEBEB';
    case 'APPROVED':
    case 'ACCEPTED':
      return '#e6f3ec';
    case 'PENDING':
      return '#fff4e8';
    case 'REQUEST':
      return '#E6F3FF';
    default:
      return '#fff4e8'; // Default color of requested
  }
};
const getTextColor = (status: string) => {
  switch (status) {
    case 'REJECTED':
      return '#E92C2C';
    case 'APPROVED':
    case 'ACCEPTED':
      return '#00BA34';
    case 'PENDING':
      return '#FF9F2D';
    case 'REQUEST':
      return '#0085FF';
    default:
      return '#FF9F2D'; // Default color of requested
  }
};

interface CalendarDepartmentProps {
  onDateChange?: (date: Date) => void;
  currentDate?: Date;
  calendarRef?: React.MutableRefObject<FullCalendar | null>;
  departmentCode?: string;
}

const CalendarDepartment = ({
  onDateChange,
  currentDate,
  calendarRef: externalRef,
  departmentCode
}: CalendarDepartmentProps = {}) => {
  const [events, setEvents] = useState<any>([]); // Store fetched events
  const [isLoadingFetchData, setIsisLoadingFetchData] =
    useState<boolean>(false);
  const [calendarHeight, setCalendarHeight] = useState<number>(600);
  const [currentViewDate, setCurrentViewDate] = useState<Date>(
    currentDate || new Date()
  );
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const internalCalendarRef = useRef<FullCalendar | null>(null);
  const calendarRef = externalRef || internalCalendarRef;

  // Function to update weekend cell background colors dynamically
  const updateWeekendColors = () => {
    document.querySelectorAll('.fc-daygrid-day').forEach((cell) => {
      const element = cell as HTMLElement; // Type cast to HTMLElement
      const dateStr = cell.getAttribute('data-date');
      if (!dateStr) return;

      const date = new Date(dateStr);
      const day = date.getDay(); // 0 = Sunday, 6 = Saturday

      if (day === 0 || day === 6) {
        element.style.backgroundColor =
          theme === 'dark' ? '#2a2a2a' : '#f4f4f5';
      }
    });
  };
  // Run color update when the theme changes
  useEffect(() => {
    updateWeekendColors();
  }, [theme]);

  // Calculate responsive calendar height based on viewport
  const calculateCalendarHeight = useCallback(() => {
    if (containerRef.current) {
      const container = containerRef.current;
      const rect = container.getBoundingClientRect();

      // Get viewport height
      const viewportHeight = window.innerHeight;

      // Calculate available height (viewport - container top position - padding)
      const topOffset = rect.top;
      const padding = 40; // Top and bottom padding
      const availableHeight = viewportHeight - topOffset - padding;

      // Set minimum and maximum heights
      const minHeight = 400;
      const maxHeight = 700;
      const calculatedHeight = Math.max(
        minHeight,
        Math.min(maxHeight, availableHeight)
      );

      setCalendarHeight(calculatedHeight);

      // Update calendar size after height calculation
      if (calendarRef.current) {
        setTimeout(() => {
          calendarRef.current?.getApi().updateSize();
        }, 50);
      }
    }
  }, []);

  // Calculate height on mount and resize
  useEffect(() => {
    // Initial calculation with delay to ensure DOM is ready
    const timer = setTimeout(() => {
      calculateCalendarHeight();
    }, 100);

    window.addEventListener('resize', calculateCalendarHeight);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', calculateCalendarHeight);
    };
  }, [calculateCalendarHeight]);

  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  });

  useEffect(() => {
    const fetchCalendarData = async ({ startDate, endDate }: any) => {
      setIsisLoadingFetchData(true);
      const request = {
        startDate,
        endDate,
        dvsn_CD: departmentCode || undefined
      };
      try {
        const response = await calendarOfDepartment(request);
        // showToast(`Calendar Data: ${JSON.stringify(response.data)}`);
        // console.log('Calendar Data response:', response.data);
        // Extract leaveList and map to FullCalendar event format
        const leaveList = response.data?.payload || [];
        const formattedEvents = leaveList.map((leave: any) => ({
          title: leave.user.fullName,
          start: leave.startDate,
          end:
            leave.startDate === leave.endDate
              ? leave.endDate // Same-day event: Keep the same date
              : new Date(
                  new Date(leave.endDate).setDate(
                    new Date(leave.endDate).getDate() + 1
                  )
                )
                  .toISOString()
                  .split('T')[0],
          textColor: getTextColor(leave.status),
          color: getStatusColor(leave.status),
          extendedProps: {
            startShift: leave.startShift,
            endShift: leave.endShift,
            startDate: leave.startDate,
            endDate: leave.endDate
          }
        }));
        setEvents(formattedEvents);
      } catch (error) {
        showToast(`Error fetching calendar department: ${errorMessage(error)}`);
        // console.error(`Error fetching calendar department:`, error);
      } finally {
        setIsisLoadingFetchData(false);
      }
    };
    if (dateRange.startDate && dateRange.endDate) {
      fetchCalendarData({
        startDate: dateRange.startDate,
        endDate: dateRange.endDate
      });
    }
  }, [dateRange, departmentCode]);

  const { isMinimized } = useSidebar(); // Get sidebar state

  // Recalculate height when sidebar state changes
  useEffect(() => {
    const timer = setTimeout(() => {
      calculateCalendarHeight();
    }, 300);
    return () => clearTimeout(timer);
  }, [isMinimized, calculateCalendarHeight]);

  // Function to modify the today button
  const updateTodayButton = () => {
    let todayButton = document.querySelector('.fc-today-button');
    if (todayButton) {
      let today = new Date();
      let month = today
        .toLocaleString('en-US', { month: 'short' })
        .toUpperCase();
      let day = today.getDate();

      // Remove any existing text nodes (like "today")
      todayButton.childNodes.forEach((node) => {
        if (node.nodeType === 3) {
          // Text node
          node.remove();
        }
      });

      // Set custom content with smaller size
      todayButton.innerHTML = `
        <div style="display: flex; flex-direction: column; height: 100%; justify-content: center; align-items: center; padding: 4px;">
          <div style="font-size: 9px; font-weight: 600; line-height: 1.2; color: #71717a;">${month}</div>
          <div style="font-size: 16px; font-weight: 600; line-height: 1.2; color: #18181b;">${day}</div>
        </div>`;
    }
  };

  // Run on first mount - ensure calendar shows current month
  useEffect(() => {
    // Navigate to current date on mount (datesSet will handle the date update and API call)
    const timer = setTimeout(() => {
      if (calendarRef.current) {
        const today = new Date();
        calendarRef.current.getApi().gotoDate(today);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  // Function to update calendar size and force events redraw
  const updateCalendarSize = useCallback(() => {
    if (calendarRef.current) {
      const calendarApi = calendarRef.current.getApi();

      // First update the size
      calendarApi.updateSize();

      // Force events to redraw without refetching from API
      const events = calendarApi.getEvents();
      calendarApi.removeAllEvents();
      setTimeout(() => {
        events.forEach((event: any) => calendarApi.addEvent(event));
      }, 10);
    }
  }, []);

  // Run update when sidebar state changes
  useEffect(() => {
    // Small delay to ensure the DOM has updated
    const timer = setTimeout(() => {
      updateCalendarSize();
    }, 300);

    return () => clearTimeout(timer);
  }, [isMinimized, updateCalendarSize]);

  // Function to get all dates between segmentDate and endDate
  const getAllDatesBetween = (segmentDate: any, endDate: any) => {
    const dates = [];
    let currentDate = new Date(segmentDate);
    const lastDate = new Date(endDate);

    // Include the start date
    dates.push(new Date(currentDate));

    // Get all dates in between
    while (currentDate < lastDate) {
      currentDate.setDate(currentDate.getDate() + 1);
      dates.push(new Date(currentDate));
    }

    return dates;
  };

  // Function to check if a date is on a weekend
  const isWeekendDate = (date: any) => {
    const day = date.getDay();
    return day === 0 || day === 6; // 0 is Sunday, 6 is Saturday
  };

  // This function determines if an event element is the first or last part of a split event
  const getEventSegmentInfo = (info: any) => {
    const eventEl = info.el;
    const eventStart = new Date(info.event.extendedProps.startDate);
    const eventEnd = new Date(info.event.extendedProps.endDate);
    const nbDays =
      (eventEnd.getTime() - eventStart.getTime()) / (1000 * 60 * 60 * 24); // Difference in days

    // Get the date that this particular segment represents
    const fcDayEl = eventEl.closest('.fc-daygrid-day');
    if (!fcDayEl) return { isFirst: false, isLast: false };

    const segmentDate = new Date(fcDayEl.dataset.date);

    // Get all dates between segmentDate and endDate
    const allDates = getAllDatesBetween(segmentDate, eventEnd);
    // Filter to just weekend dates
    const weekendDates = allDates.filter((date) => isWeekendDate(date)).length;

    // Determine if this segment is the first or last part
    const isFirst =
      segmentDate.getDate() === eventStart.getDate() &&
      segmentDate.getMonth() === eventStart.getMonth() &&
      segmentDate.getFullYear() === eventStart.getFullYear();

    const isLast =
      segmentDate.getDate() === eventEnd.getDate() &&
      segmentDate.getMonth() === eventEnd.getMonth() &&
      segmentDate.getFullYear() === eventEnd.getFullYear();

    return { isFirst, isLast, nbDays, weekendDates };
  };

  // Get the width of a single day cell
  const getDayCellWidth = () => {
    const dayCells = document.querySelectorAll('.fc-daygrid-day');
    if (dayCells.length === 0) return 0;

    // Calculate the average width of day cells (they should all be the same)
    let totalWidth = 0;
    dayCells.forEach((cell) => {
      totalWidth += (cell as HTMLElement).offsetWidth;
    });

    return totalWidth / dayCells.length;
  };

  return (
    <div
      ref={containerRef}
      className="calendar-container relative w-full"
      style={{ height: `${calendarHeight}px` }}
    >
      {isLoadingFetchData && (
        // the month grid (weekday names, then 5 weeks) while events load
        <Loading className="absolute inset-0 z-10 bg-white p-1 dark:bg-background">
          <div className="grid h-full grid-cols-7 grid-rows-[auto_repeat(5,1fr)] gap-1.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={`h${i}`} className="mx-auto my-1 h-3 w-8" />
            ))}
            {Array.from({ length: 35 }).map((_, i) => (
              <Skeleton key={i} className="h-full w-full rounded-lg" />
            ))}
          </div>
        </Loading>
      )}
      <div className="holiday-calendar h-full w-full dark:bg-background">
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin]}
          initialView="dayGridMonth"
          initialDate={currentDate || new Date()}
          firstDay={0} // Sunday as the first day of the week (matching UI)
          height={calendarHeight}
          aspectRatio={undefined}
          handleWindowResize={true}
          fixedWeekCount={false}
          showNonCurrentDates={true}
          dayMaxEvents={false}
          headerToolbar={false}
          events={events}
          eventClassNames={() => 'select-none'} // Tailwind's way of preventing text selection
          dayCellClassNames={() => 'select-none'} // Tailwind way of preventing selection
          datesSet={(dateInfo) => {
            // Use the actual visible date range from the calendar view
            // dateInfo.start and dateInfo.end represent the actual visible dates in the UI
            // This includes dates from previous/next months that are shown in the grid
            const viewStart = new Date(dateInfo.start);
            const viewEnd = new Date(dateInfo.end);

            // Subtract 1 day from end date because FullCalendar's end is exclusive (one day after the last visible date)
            viewEnd.setDate(viewEnd.getDate() - 1);

            // Format dates for API call (YYYY-MM-DD) using local time to avoid timezone issues
            const formatDateToLocal = (date: Date): string => {
              const year = date.getFullYear();
              const month = String(date.getMonth() + 1).padStart(2, '0');
              const day = String(date.getDate()).padStart(2, '0');
              return `${year}-${month}-${day}`;
            };

            const startDate = formatDateToLocal(viewStart);
            const endDate = formatDateToLocal(viewEnd);

            // Get the first day of the actual month being viewed for display purposes
            const viewCurrentStart = new Date(dateInfo.view.currentStart);
            const currentMonth = viewCurrentStart.getMonth();
            const currentYear = viewCurrentStart.getFullYear();
            const firstDayOfMonth = new Date(currentYear, currentMonth, 1);

            // Update current view date (use the first day of the month for display)
            setCurrentViewDate(firstDayOfMonth);
            if (onDateChange) {
              onDateChange(firstDayOfMonth);
            }

            setDateRange({
              startDate: startDate, // First visible date in the UI
              endDate: endDate // Last visible date in the UI
            });
            setTimeout(() => {
              // Recalculate height and update calendar size after dates change
              calculateCalendarHeight();
            }, 200);
          }}
          viewDidMount={() => {
            // Recalculate height when view is mounted
            setTimeout(() => {
              calculateCalendarHeight();
            }, 150);
          }}
          windowResize={() => {
            // Recalculate height on window resize
            calculateCalendarHeight();
          }}
          // Add a button click handler to update the button immediately when clicked
          buttonText={{
            today: ' ' // This helps to prevent "today" from showing as text
          }}
          eventDidMount={(info) => {
            // When the today button is clicked
            if (info.event.title === 'today') {
              updateTodayButton();
            }
            // set style to event when hover on it
            info.el.setAttribute('data-title', info.event.title);

            // Check if it's a half-day event
            if (
              info.event.extendedProps.endShift === 'MORNING' ||
              info.event.extendedProps.startShift === 'EVENING'
            ) {
              const { isFirst, isLast, nbDays, weekendDates } =
                getEventSegmentInfo(info);
              const eventEl = info.el;

              // Important: Get the width of a single day cell instead of using event width
              const dayCellWidth = getDayCellWidth();
              const halfdayLength = Math.round(dayCellWidth / 2);

              if (
                nbDays != null &&
                nbDays > 0 &&
                info.event.extendedProps.endShift === 'MORNING' &&
                weekendDates === 0
              ) {
                eventEl.style.marginRight = `${halfdayLength}px`;
              }

              //1. Only modify the first and last parts of split events
              //2. if half day event
              if (
                isFirst &&
                info.event.extendedProps.startShift === 'EVENING'
              ) {
                // First day with evening shift
                eventEl.style.marginLeft = `${halfdayLength}px`;
              } else if (
                isLast &&
                info.event.extendedProps.endShift === 'MORNING'
              ) {
                // Last day with morning shift
                eventEl.style.width = `${halfdayLength}px`;
              }
            }
          }}
          dayCellDidMount={() => updateWeekendColors()} // Ensures colors are set initially
        />
      </div>
    </div>
  );
};

// Export navigation functions
export const useCalendarNavigation = (
  calendarRef: React.RefObject<FullCalendar | null>
) => {
  const goToPrevMonth = () => {
    if (calendarRef.current) {
      calendarRef.current.getApi().prev();
    }
  };

  const goToNextMonth = () => {
    if (calendarRef.current) {
      calendarRef.current.getApi().next();
    }
  };

  const goToToday = () => {
    if (calendarRef.current) {
      calendarRef.current.getApi().today();
    }
  };

  return { goToPrevMonth, goToNextMonth, goToToday };
};

export default CalendarDepartment;
