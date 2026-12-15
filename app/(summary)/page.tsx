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
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious
} from '@/components/ui/carousel';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useEffect, useRef, useState } from 'react';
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
    try {
      const response = await getSummary(year);
      applySummary(response?.data?.payload);
    } catch (error) {
      console.error('API is error', error);
    } finally {
      setSummaryLoading(false);
    }
  };
  const loadOvertimeBalance = async (month: Date) => {
    setOtLoading(true);
    try {
      const response = await getOvertimeBalance({
        month: month.getMonth() + 1,
        year: month.getFullYear()
      });
      setOvertimeBalance(response?.data?.payload);
    } catch (error) {
      console.error('Error fetching overtime balance:', error);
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

  return (
    <ScrollArea className="h-full w-full bg-gray-50 dark:bg-background">
      <div className="min-h-full">
        <div className="mx-auto max-w-7xl gap-6 p-4 sm:p-6 lg:p-8">
          {/* the page's main heading for screen readers (the title shows in the top bar) */}
          <h1 className="sr-only">{t('nav.summary')}</h1>
          <Tabs defaultValue="overview">
            <TabsContent value="overview" className="mt-0">
              <TodayCheckIn preload={preload(home?.checkinToday)} />
              {/* 2x2 grid: same width for all four cards */}
              <div className="grid min-w-0 grid-cols-1 gap-2 lg:grid-cols-2">
                {/* Row 1 left: Leave balance */}
                <div className="flex min-w-0 flex-col rounded-2xl bg-white shadow-md dark:border dark:bg-transparent">
                  <div className="">
                    <Carousel
                      opts={{ align: 'center', loop: true }}
                      className="w-full"
                    >
                      <CarouselContent className="-ml-1 sm:-ml-2">
                        <CarouselItem className="pl-1 sm:pl-2">
                          <AttendanceCard
                            title={t('sumc.annual')}
                            type="annual_leave"
                            entitlement={
                              (totalAnnualLeave ?? 0) +
                              (totalAnnualLeaveTaken ?? 0) +
                              annualLeaveDeducted
                            }
                            remaining={totalAnnualLeave ?? 0}
                            takenValue={totalAnnualLeaveTaken}
                            icon={undefined}
                            since={undefined}
                            year={currentYear}
                            onYearChange={setCurrentYear}
                            attendancePenalty={attendancePenalty}
                            penaltyMode={penaltyMode}
                            loading={summaryLoading}
                          />
                        </CarouselItem>
                        <CarouselItem className="pl-1 sm:pl-2">
                          <AttendanceCard
                            title={t('sumc.special')}
                            type="special_leave"
                            entitlement={
                              (totalSpecial ?? 0) + (totalSpecialTaken ?? 0)
                            }
                            remaining={totalSpecial ?? 0}
                            takenValue={totalSpecialTaken}
                            icon={undefined}
                            since={undefined}
                            year={currentYear}
                            onYearChange={setCurrentYear}
                            attendancePenalty={attendancePenalty}
                            penaltyMode={penaltyMode}
                            loading={summaryLoading}
                          />
                        </CarouselItem>
                        <CarouselItem className="pl-1 sm:pl-2">
                          <AttendanceCard
                            title={t('sumc.sick')}
                            type="sick_leave"
                            entitlement={
                              (totalSickLeave ?? 0) + (totalSickLeaveTaken ?? 0)
                            }
                            remaining={totalSickLeave ?? 0}
                            takenValue={totalSickLeaveTaken}
                            icon={undefined}
                            since={undefined}
                            year={currentYear}
                            onYearChange={setCurrentYear}
                            attendancePenalty={attendancePenalty}
                            penaltyMode={penaltyMode}
                            loading={summaryLoading}
                          />
                        </CarouselItem>
                      </CarouselContent>
                      <CarouselPrevious className="-left-1 h-8 w-8 rounded-full hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600 sm:-left-2" />
                      <CarouselNext className="-right-1 h-8 w-8 rounded-full  hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600 sm:-right-2" />
                    </Carousel>
                  </div>
                </div>

                {/* Total Overtimes */}
                <div className="flex min-w-0 cursor-pointer flex-col rounded-2xl bg-white shadow-md dark:border dark:bg-transparent">
                  <AttendanceCard
                    title={t('sumc.overtime')}
                    type="total_overtime"
                    entitlement={overtimeBalance?.monthlyLimitHours ?? 0}
                    remaining={fmtHours(
                      overtimeBalance?.remainingHours,
                      overtimeBalance?.remainingHoursFormatted
                    )}
                    icon={undefined}
                    takenValue={fmtHours(
                      overtimeBalance?.hoursUsed,
                      overtimeBalance?.hoursUsedFormatted
                    )}
                    since={undefined}
                    currentMonth={currentMonth}
                    onMonthChange={setCurrentMonth}
                    loading={otLoading}
                  />
                </div>

                <div className="flex h-[32rem] min-h-0 min-w-0 flex-col lg:h-[36rem]">
                  <CalendarListComponent preload={preload(home?.teamLeave)} />
                </div>

                <div className="flex h-[32rem] min-h-0 min-w-0 flex-col lg:h-[36rem]">
                  <BoardPreview preload={preload(home?.announcements)} />
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </ScrollArea>
  );
};

export default Page;
