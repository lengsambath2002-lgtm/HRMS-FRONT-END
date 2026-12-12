import { redirect } from 'next/navigation';

// This address used to be the check-in popup (now components/attendance/AttendanceScanModal),
// which rendered a blank page when opened directly. Old links and bookmarks go to Check in.
export default function AttendanceScanPage() {
  redirect('/checkin');
}
