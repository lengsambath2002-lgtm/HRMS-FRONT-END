'use client';
import React from 'react';
import { useSearchParams } from 'next/navigation';
import AttendanceDetail from '@/features/attendance/components/attendanceDetail';
function Page({ params }: { params: { empl_id: string } }) {
  const searchParams = useSearchParams();
  const fromDate = searchParams.get('from');
  const toDate = searchParams.get('to');

  const breadcrumbItems = [
    { title: 'Attendance Management', link: '/admin/attms' }
  ];

  return (
    <div className="h-full">
      <AttendanceDetail
        param={params}
        initialDateRange={
          fromDate && toDate
            ? {
                from: new Date(fromDate),
                to: new Date(toDate)
              }
            : undefined
        }
      />
    </div>
  );
}

export default Page;
