'use client';
/** One person's attendance day by day (HR and managers), opened from Team attendance. */
import React from 'react';
import { useSearchParams } from 'next/navigation';
import AttendanceDetail from '@/features/attendance/components/attendanceDetail';
import { parseDay } from '@/lib/listFormat';
function Page({ params }: { params: { empl_id: string } }) {
  const searchParams = useSearchParams();
  const fromDate = searchParams.get('from');
  const toDate = searchParams.get('to');

  // AttendanceDetail renders its own PageShell (scrolls) and the back link to Team attendance
  return (
    <div className="h-full">
      <AttendanceDetail
        param={params}
        initialDateRange={
          fromDate && toDate
            ? {
                // local midnight: new Date('2026-12-29') is UTC and can land on the day before
                from: parseDay(fromDate) ?? undefined,
                to: parseDay(toDate) ?? undefined
              }
            : undefined
        }
      />
    </div>
  );
}

export default Page;
