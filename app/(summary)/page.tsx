'use client';
import {
  getSummary,
  getOvertimeBalance,
  calculateAnnualLeavePenalty
} from '@/features/summary/api/summary';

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
import { useEffect, useState } from 'react';
import CalendarListComponent from '@/features/calendar/components/CalendarListComponent';
import HRAnnouncements from '@/features/notifications/components/HRAnnouncements';
import TodayCheckIn from '@/features/attendance/components/TodayCheckIn';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import toast from 'react-hot-toast';
import { getRules } from '@/features/policies/api/rules';

const Page = () => {
  const { t } = useI18n();
  // "2 hours 30 minutes" in the selected language (the API's own text is English only)
  const fmtHours = (hours: any, fallback?: string) => {
    const n = Number(hours);
    if (hours == null || !isFinite(n)) return fallback ?? 0;
    const total = Math.round(n * 60);
    return `${Math.floor(total / 60)} ${t('sumc.hours')} ${total % 60} ${t(
      'sumc.minutes'
    )}`;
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
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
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

  // Keep penalty date range in sync with the currently selected year.
  useEffect(() => {
    setStartDate(`${currentYear}-01-01`);
    setEndDate(`${currentYear}-12-31`);
  }, [currentYear]);
  // Handle summary attendances
  useEffect(() => {
    const handleSummaryAttend = async () => {
      setSummaryLoading(true);
      try {
        const response = await getSummary(currentYear);
        // setTotalAttend(response?.data?.payload?.attendanceCount);
        setAnnualLeave(
          response?.data?.payload?.leaveBalances?.annual_leave_available
        );
        setAnnualLeaveTaken(
          response?.data?.payload?.leaveBalances?.annual_leave_taken
        );
        // days the company took off for late / missed check-ins (Deduct mode); part of the total, not "taken"
        setAnnualLeaveDeducted(
          Number(
            response?.data?.payload?.leaveBalances
              ?.annual_leave_attendance_deduction ?? 0
          )
        );
        setSickLeave(
          response?.data?.payload?.leaveBalances?.sick_leave_available
        );
        setTotalSickLeaveTaken(
          response?.data?.payload?.leaveBalances?.sick_leave_taken
        );
        setTotalSpecial(
          response?.data?.payload?.leaveBalances?.special_leave_available
        );
        setTotalSpecialTaken(
          response?.data?.payload?.leaveBalances?.special_leave_taken
        );
        setOvertime(response?.data?.payload?.totalOverTimePerMonth);
        setTotalOvertimeTaken(response?.data?.payload?.overtimeUsedCount);
        setOvertimeHourCount(response?.data?.payload?.overtimeHourCount);
        return response;
      } catch (error) {
        console.error('API is error', error);
        return error;
      } finally {
        setSummaryLoading(false);
      }
    };
    handleSummaryAttend();
  }, [currentYear]);

  // Handle overtime balance
  useEffect(() => {
    const handleOvertimeBalance = async () => {
      setOtLoading(true);
      try {
        const response = await getOvertimeBalance({
          month: currentMonth.getMonth() + 1,
          year: currentMonth.getFullYear()
        });
        setOvertimeBalance(response?.data?.payload);
      } catch (error) {
        console.error('Error fetching overtime balance:', error);
      } finally {
        setOtLoading(false);
      }
    };
    handleOvertimeBalance();
  }, [currentMonth]);
  useEffect(() => {
    const handleAttendancePenalty = async () => {
      if (!startDate || !endDate) return;
      try {
        const response = await calculateAnnualLeavePenalty(startDate, endDate);
        const payload = response?.data?.payload?.[0]?.penalty;
        setAttendancePenalty(payload);
      } catch (error) {
        console.error('Error fetching attendance penalty:', error);
        setAttendancePenalty(0);
      }
    };
    handleAttendancePenalty();
  }, [startDate, endDate]);

  return (
    <ScrollArea className="h-full w-full bg-gray-50 dark:bg-background">
      <div className="min-h-full">
        <div className="mx-auto max-w-7xl gap-6 p-4 sm:p-6 lg:p-8">
          {/* the page's main heading for screen readers (the title shows in the top bar) */}
          <h1 className="sr-only">{t('nav.summary')}</h1>
          <Tabs defaultValue="overview">
            <TabsContent value="overview" className="mt-0">
              <TodayCheckIn />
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
                  <CalendarListComponent />
                </div>

                <div className="flex h-[32rem] min-h-0 min-w-0 flex-col lg:h-[36rem]">
                  <HRAnnouncements />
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
