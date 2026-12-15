// Work schedules (start/end times) and who works which one.
import ihttps from '@/lib/api/ihttp';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

export type Schedule = {
  id: number;
  startWorkTime: string;
  endWorkTime: string;
  workType: 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE' | null;
  workHourSetId: number | null;
  people: number;
  isDefault: boolean;
  /** The company's own name for the schedule's kind, if it gave one. */
  kindName?: string | null;
};
export type ScheduleOverview = {
  schedules: Schedule[];
  withoutSchedule: number;
  defaultHourSetId: number | null;
};
export type SchedulePerson = {
  id: number;
  name: string;
  loginId: string;
  photo?: string | null;
  position?: string | null;
  unitName?: string | null;
  unitCode?: string | null;
  scheduleId: number | null;
};

export const scheduleOverview = () => ihttps.get('v1/schedules', auth());
export const schedulePeople = () => ihttps.get('v1/schedules/people', auth());
export const assignSchedule = (scheduleId: number, userIds: number[]) =>
  ihttps.put('v1/schedules/assign', { scheduleId, userIds }, auth());

/** Kinds of schedule the company named, each based on full time or part time. */
export type ScheduleKind = {
  id: number;
  name: string | null;
  basis: 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE';
  schedules: number;
};
export const scheduleKinds = () => ihttps.get('v1/schedules/kinds', auth());
export const saveScheduleKind = (k: {
  id?: number;
  name: string;
  basis: string;
}) =>
  k.id
    ? ihttps.put(`v1/schedules/kinds/${k.id}`, k, auth())
    : ihttps.post('v1/schedules/kinds', k, auth());
export const deleteScheduleKind = (id: number) =>
  ihttps.delete(`v1/schedules/kinds/${id}`, auth());

/** Kinds of schedule (full time, part time) with their ids */
export const workTypes = () =>
  ihttps.get('admin/hourset/catalog', auth()).then((r: any) => ({
    ...r,
    data: { ...r.data, payload: r.data?.payload?.workTypes ?? [] }
  }));
export const saveSchedule = (
  id: number | null,
  body: {
    startWorkTime: string;
    endWorkTime: string;
    workHourSetId?: number | null;
  }
) =>
  id
    ? ihttps.put(`admin/hourset/updateHourSet/${id}`, body, auth())
    : ihttps.post('admin/hourset/createHours', body, auth());
export const deleteSchedule = (id: number) =>
  ihttps.delete(`admin/hourset/delete-hourSet/${id}`, auth());
