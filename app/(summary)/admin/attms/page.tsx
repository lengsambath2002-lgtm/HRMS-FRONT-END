'use client';
import { Suspense } from 'react';
import TeamAttendance from '@/features/attendance/components/TeamAttendance';

/** Everyone's attendance for a period (HR and managers). */
export default function Page() {
  return (
    <Suspense>
      <TeamAttendance />
    </Suspense>
  );
}
