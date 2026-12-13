import ihttps from '@/lib/api/ihttp';

/** A date range when a person is excused from attendance checks (no late, early or missed punches counted). */
export type AttendanceException = {
  id: number;
  userId: number;
  name: string;
  loginId: string;
  photo?: string | null;
  position?: string | null;
  unitName?: string | null;
  unitCode?: string | null;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
};

const auth = () => {
  const tid =
    typeof window === 'undefined' ? null : localStorage.getItem('tid');
  return tid ? { headers: { Authorization: `Bearer ${tid}` } } : {};
};

export const listExceptions = () =>
  ihttps.get('v1/attendance-exceptions', auth());
export const addException = (body: {
  userIds: number[];
  startDate: string;
  endDate: string;
  reason: string;
}) => ihttps.post('v1/attendance-exceptions', body, auth());
export const saveException = (
  id: number,
  body: { startDate: string; endDate: string; reason: string }
) => ihttps.put(`v1/attendance-exceptions/${id}`, body, auth());
export const deleteException = (id: number) =>
  ihttps.delete(`v1/attendance-exceptions/${id}`, auth());
