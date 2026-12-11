'use client';
import { Suspense } from 'react';
import TeamAttendance from '@/components/attms/TeamAttendance';

/** Everyone's attendance for a period (HR and managers). */
export default function Page() {
  return (
    <Suspense>
      <TeamAttendance />
    </Suspense>
  );
}
