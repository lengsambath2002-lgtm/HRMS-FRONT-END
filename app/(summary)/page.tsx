'use client';
import {
  getSummary,
  getOvertimeBalance,
  calculateAnnualLeavePenalty,
  getHome,
  HomeData
} from '@/features/summary/api/summary';
import { useUserSession } from '@/features/auth/api/UserSession';
import { format } from 'date-fns';

import AttendanceCard from '@/features/attendance/components/AttendanceCard';
import PageShell from '@/components/layout/PageShell';
import { ErrorState } from '@/components/ui/error-state';
import { IconButton } from '@/components/ui/icon-button';
import { ArrowLeft2, ArrowRight2 } from 'iconsax-react';
import { cn } from '@/lib/utils';
import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import CalendarListComponent from '@/features/calendar/components/CalendarListComponent';
import BoardPreview from '@/features/board/components/BoardPreview';
import TodayCheckIn from '@/features/attendance/components/TodayCheckIn';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import toast from 'react-hot-toast';
import { getRules } from '@/features/policies/api/rules';

const Page = () => {
  const { t } = useI18n();
  // "2 h 30 min" (or "2 h") in the selected language (the API's own text is English only)
  const fmtHours = (hours: any, fallback?: string) => {
    const n = Number(hours);
    if (hours == null || !isFinite(n)) return fallback ?? 0;
    const total = Math.round(n * 60);
    const h = Math.floor(total / 60),
      m = total % 60;
    return m ? t('sumc.hm', { h, m }) : t('sumc.h', { h });
  };
  // Show success message on first load after login
  useEffect(() => {
    // Check if user just logged in by checking if there's a fresh login session
    const checkForFreshLogin = () => {
      if (typeof window !== 'undefined') {
        const justLoggedIn = sessionStorage.getItem('justLoggedIn');
        if (justLoggedIn === 'true') {
          toast.success(t('sump.signedIn'));
          sessionStorage.removeItem('justLoggedIn'); // Remove flag so it doesn't show again
        }
      }
    };

    checkForFreshLogin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // const [totalAttend, setTotalAttend] = useState<any>(0);
  const [totalSickLeave, setSickLeave] = useState<any>(0);
  const [totalSickLeaveTaken, setTotalSickLeaveTaken] = useState<any>(0);
  const [totalSpecial, setTotalSpecial] = useState<any>(0);
  const [totalSpecialTaken, setTotalSpecialTaken] = useState<any>(0);
  const [totalAnnualLeave, setAnnualLeave] = useState<any>(0);
  const [totalAnnualLeaveTaken, setAnnualLeaveTaken] = useState<any>(0);
  const [totalOvertime, setOvertime] = useState<any>(0);
  const [totalOvertimeTaken, setTotalOvertimeTaken] = useState<any>(0);
  const [isPoliciesOpen, setIsPoliciesOpen] = useState(false);
  const [overtimeHourCount, setOvertimeHourCount] = useState<any>(0);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [overtimeBalance, setOvertimeBalance] = useState<any>(null);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [attendancePenalty, setAttendancePenalty] = useState<any>(0);
  const [annualLeaveDeducted, setAnnualLeaveDeducted] = useState(0);
  // the company's rule: 0 = not counted, 1 = warning only, 2 = taken off annual leave
  const [penaltyMode, setPenaltyMode] = useState<number>(1);
  // the cards show placeholders instead of 0 until their numbers arrive
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [otLoading, setOtLoading] = useState(true);
  // a failed load shows an error with Retry instead of zeros
  const [summaryFailed, setSummaryFailed] = useState(false);
  const [otFailed, setOtFailed] = useState(false);
  useEffect(() => {
    getRules()
      .then((r) =>
        setPenaltyMode(Number(r.data?.payload?.attendance?.penaltyMode ?? 1))
      )
      .catch(() => setPenaltyMode(1));
  }, []);

  const applySummary = (payload: any) => {
    // setTotalAttend(payload?.attendanceCount);
    setAnnualLeave(payload?.leaveBalances?.annual_leave_available);
    setAnnualLeaveTaken(payload?.leaveBalances?.annual_leave_taken);
    // days the company took off for late / missed check-ins (Deduct mode); part of the total, not "taken"
    setAnnualLeaveDeducted(
      Number(payload?.leaveBalances?.annual_leave_attendance_deduction ?? 0)
    );
    setSickLeave(payload?.leaveBalances?.sick_leave_available);
    setTotalSickLeaveTaken(payload?.leaveBalances?.sick_leave_taken);
    setTotalSpecial(payload?.leaveBalances?.special_leave_available);
    setTotalSpecialTaken(payload?.leaveBalances?.special_leave_taken);
    setOvertime(payload?.totalOverTimePerMonth);
    setTotalOvertimeTaken(payload?.overtimeUsedCount);
    setOvertimeHourCount(payload?.overtimeHourCount);
  };

  // Single reads, used after the user picks another year / month (and if /v1/me/home fails)
  const loadSummary = async (year: number) => {
    setSummaryLoading(true);
    setSummaryFailed(false);
    try {
      const response = await getSummary(year);
      applySummary(response?.data?.payload);
    } catch (error) {
      console.error('API is error', error);
      setSummaryFailed(true);
    } finally {
      setSummaryLoading(false);
    }
  };
  const loadOvertimeBalance = async (month: Date) => {
    setOtLoading(true);
    setOtFailed(false);
    try {
      const response = await getOvertimeBalance({
        month: month.getMonth() + 1,
        year: month.getFullYear()
      });
      setOvertimeBalance(response?.data?.payload);
    } catch (error) {
      console.error('Error fetching overtime balance:', error);
      setOtFailed(true);
    } finally {
      setOtLoading(false);
    }
  };
  const loadPenalty = async (year: number) => {
    try {
      const response = await calculateAnnualLeavePenalty(
        `${year}-01-01`,
        `${year}-12-31`
      );
      setAttendancePenalty(response?.data?.payload?.[0]?.penalty);
    } catch (error) {
      console.error('Error fetching attendance penalty:', error);
      setAttendancePenalty(0);
    }
  };

  // The first load: everything on the page from one GET /v1/me/home. The team leave list is
  // filtered by the signed-in user's division, so wait until the saved session is read.
  const { userSessionCustom, loading: sessionLoading } = useUserSession();
  const [home, setHome] = useState<HomeData | null | undefined>(undefined);
  const homeStarted = useRef(false);
  // the year / month the home call answered; a different pick loads that part on its own
  const homeFor = useRef<{ year: number; month: string } | null>(null);
  const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  const latest = useRef({ year: currentYear, month: currentMonth });
  latest.current = { year: currentYear, month: currentMonth };

  useEffect(() => {
    if (sessionLoading || homeStarted.current) return;
    homeStarted.current = true;
    const year = currentYear;
    const month = currentMonth;
    const today = format(new Date(), 'yyyy-MM-dd');
    getHome({
      year,
      month: month.getMonth() + 1,
      monthYear: month.getFullYear(),
      penaltyFrom: `${year}-01-01`,
      penaltyTo: `${year}-12-31`,
      from: today,
      to: today,
      dvsn_CD: userSessionCustom?.dvsn_NM || undefined
    })
      .then((r) => {
        const h = r.data.payload;
        homeFor.current = { year, month: monthKey(month) };
        const now = latest.current;
        // a part that failed on the server is null: ask its own endpoint
        if (now.year !== year || h.summary == null) loadSummary(now.year);
        else {
          applySummary(h.summary);
          setSummaryLoading(false);
        }
        if (now.year !== year || h.penalty == null) loadPenalty(now.year);
        else setAttendancePenalty(h.penalty?.[0]?.penalty);
        if (monthKey(now.month) !== monthKey(month))
          loadOvertimeBalance(now.month);
        else {
          // null = no balance record for the month, as the single endpoint answers
          setOvertimeBalance(h.overtimeBalance);
          setOtLoading(false);
        }
        setHome(h);
      })
      .catch((error) => {
        console.error('Error fetching the dashboard:', error);
        homeFor.current = { year: NaN, month: '' };
        const now = latest.current;
        loadSummary(now.year);
        loadOvertimeBalance(now.month);
        loadPenalty(now.year);
        setHome(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionLoading]);

  // Another year picked on a card
  useEffect(() => {
    if (!homeFor.current || homeFor.current.year === currentYear) return;
    homeFor.current.year = NaN; // from now on every pick loads its year
    loadSummary(currentYear);
    loadPenalty(currentYear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentYear]);

  // Another month picked on the overtime card
  useEffect(() => {
    if (!homeFor.current || homeFor.current.month === monthKey(currentMonth))
      return;
    homeFor.current.month = '';
    loadOvertimeBalance(currentMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMonth]);

  // what the dashboard widgets get from the home call (they load it themselves elsewhere)
  const preload = <T,>(value: T | null | undefined) => ({
    ready: home !== undefined,
    value: home ? value ?? null : null
  });

  const leaveCard = (
    titleKey: 'sumc.annual' | 'sumc.special' | 'sumc.sick',
    type: string,
    available: any,
    taken: any,
    extra = 0
  ) => (
    <AttendanceCard
      key={type}
      title={t(titleKey)}
      type={type}
      entitlement={(available ?? 0) + (taken ?? 0) + extra}
      remaining={available ?? 0}
      takenValue={taken}
      year={currentYear}
      onYearChange={setCurrentYear}
      attendancePenalty={attendancePenalty}
      penaltyMode={penaltyMode}
      loading={summaryLoading}
    />
  );

  return (
    <PageShell width="full" className="max-w-7xl">
      {/* the page's main heading for screen readers (the title shows in the top bar) */}
      <h1 className="sr-only">{t('nav.summary')}</h1>

      {/* Row 1: today + this month's overtime */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <div className="min-w-0 lg:col-span-2">
          <TodayCheckIn preload={preload(home?.checkinToday)} />
        </div>
        <div className="min-w-0">
          {otFailed ? (
            <ErrorState
              compact
              title={t('sumc.overtime')}
              message={t('home.otFailed')}
              onRetry={() => loadOvertimeBalance(currentMonth)}
            />
          ) : (
            <AttendanceCard
              title={t('sumc.overtime')}
              type="total_overtime"
              entitlement={overtimeBalance?.monthlyLimitHours ?? 0}
              remaining={fmtHours(
                overtimeBalance?.remainingHours,
                overtimeBalance?.remainingHoursFormatted
              )}
              takenValue={fmtHours(
                overtimeBalance?.hoursUsed,
                overtimeBalance?.hoursUsedFormatted
              )}
              currentMonth={currentMonth}
              onMonthChange={setCurrentMonth}
              loading={otLoading}
            />
          )}
        </div>
      </div>

      {/* Row 2: leave balances (phone: swipe row with dots; lg: all three side by side) */}
      <section aria-labelledby="home-leave-title" className="min-w-0">
        <h2
          id="home-leave-title"
          className="mb-3 text-sm font-semibold text-foreground"
        >
          {t('home.leaveBalances')}
        </h2>
        {summaryFailed ? (
          <ErrorState
            compact
            message={t('home.leaveFailed')}
            onRetry={() => {
              loadSummary(currentYear);
              loadPenalty(currentYear);
            }}
          />
        ) : (
          <LeaveRow>
            {leaveCard(
              'sumc.annual',
              'annual_leave',
              totalAnnualLeave,
              totalAnnualLeaveTaken,
              annualLeaveDeducted
            )}
            {leaveCard(
              'sumc.special',
              'special_leave',
              totalSpecial,
              totalSpecialTaken
            )}
            {leaveCard(
              'sumc.sick',
              'sick_leave',
              totalSickLeave,
              totalSickLeaveTaken
            )}
          </LeaveRow>
        )}
      </section>

      {/* Row 3: team leave + latest posts */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        <div className="flex h-[32rem] min-h-0 min-w-0 flex-col lg:h-[36rem]">
          <CalendarListComponent preload={preload(home?.teamLeave)} />
        </div>
        <div className="flex h-[32rem] min-h-0 min-w-0 flex-col lg:h-[36rem]">
          <BoardPreview preload={preload(home?.announcements)} />
        </div>
      </div>
    </PageShell>
  );
};

/**
 * The leave cards: a swipe row with 40px arrows and dots below lg, a 3-column grid from lg
 * (all three visible at once). One set of cards in the DOM; the dots follow the scroll position.
 */
function LeaveRow({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const items = Children.toArray(children);
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const onScroll = () => {
    const el = ref.current;
    if (!el || !el.firstElementChild) return;
    const w = (el.firstElementChild as HTMLElement).offsetWidth || 1;
    // at the end of the row (two cards visible on a tablet) the last dot is the current one
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4)
      return setActive(items.length - 1);
    setActive(
      Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / w)))
    );
  };
  const go = (i: number) => {
    const el = ref.current;
    const target = el?.children[i] as HTMLElement | undefined;
    if (!el || !target) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')
      .matches;
    el.scrollTo({
      left: target.offsetLeft - el.offsetLeft,
      behavior: reduce ? 'auto' : 'smooth'
    });
  };

  return (
    <div>
      <div
        ref={ref}
        onScroll={onScroll}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-6 lg:overflow-visible lg:px-0"
      >
        {items.map((child, i) => (
          <div
            key={i}
            className="w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.375rem)] lg:w-auto"
          >
            {child}
          </div>
        ))}
      </div>
      {/* phone and tablet controls */}
      <div className="mt-2 flex items-center justify-center gap-1 lg:hidden">
        <IconButton
          label={t('home.prevCard')}
          tooltip={false}
          disabled={active === 0}
          onClick={() => go(active - 1)}
          icon={<ArrowLeft2 size={18} color="currentColor" />}
        />
        <div className="flex items-center">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              aria-label={t('home.cardN', { n: i + 1, total: items.length })}
              aria-current={active === i ? 'true' : undefined}
              className="flex h-10 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  'h-2 rounded-full transition-all duration-150 motion-reduce:transition-none',
                  active === i
                    ? 'w-5 bg-primary'
                    : 'w-2 bg-gray-300 dark:bg-gray-600'
                )}
              />
            </button>
          ))}
        </div>
        <IconButton
          label={t('home.nextCard')}
          tooltip={false}
          disabled={active === items.length - 1}
          onClick={() => go(active + 1)}
          icon={<ArrowRight2 size={18} color="currentColor" />}
        />
      </div>
    </div>
  );
}

export default Page;
