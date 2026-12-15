// Company calendar: meetings (anyone), company events and holidays (HR).
import ihttps from '@/lib/api/ihttp';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

export type EventType = 'MEETING' | 'EVENT' | 'HOLIDAY';
export type MiniPerson = { id: number; name: string; photo?: string | null };

export type CalendarEvent = {
  id: number;
  type: EventType;
  title: string;
  description?: string | null;
  location?: string | null;
  meetingLink?: string | null;
  /** ISO date-time; for all-day events the end is the start of the day after the last day */
  start: string;
  end: string;
  allDay: boolean;
  everyone: boolean;
  organizer: MiniPerson;
  attendees: MiniPerson[];
  units: { id: number; name: string; type: string }[];
  mine: boolean;
  invited: boolean;
  canEdit: boolean;
};

export type Directory = {
  people: (MiniPerson & {
    position?: string | null;
    unitName?: string | null;
  })[];
  units: { id: number; name: string; type: string; parentId: number | null }[];
  canManage: boolean;
};

/**
 * The calendar page's month in one call: { events, holidays, teamLeave }. from / to are the first
 * and last day shown (both inclusive). A part that failed on the server is null.
 */
export const calendarOverview = (from: string, to: string) =>
  ihttps.get<{
    payload: {
      events: CalendarEvent[] | null;
      holidays: any[] | null;
      teamLeave: any[] | null;
    };
  }>('v1/calendar', { ...auth(), params: { from, to } });
export const saveCalendarEvent = (
  id: number | null,
  body: Record<string, any>
) =>
  id
    ? ihttps.put(`v1/calendar/events/${id}`, body, auth())
    : ihttps.post('v1/calendar/events', body, auth());
export const deleteCalendarEvent = (id: number) =>
  ihttps.delete(`v1/calendar/events/${id}`, auth());
export const calendarDirectory = () =>
  ihttps.get('v1/calendar/directory', auth());

export const EVENT_COLORS: Record<
  EventType | 'LEAVE' | 'PUBLIC_HOLIDAY' | 'ANNOUNCEMENT',
  { bg: string; fg: string; dot: string }
> = {
  MEETING: { bg: '#EEF2FF', fg: '#3730A3', dot: '#4F46E5' },
  EVENT: { bg: '#ECFEFF', fg: '#155E75', dot: '#0891B2' },
  HOLIDAY: { bg: '#FEF2F2', fg: '#B91C1C', dot: '#DC2626' },
  PUBLIC_HOLIDAY: { bg: '#FEF2F2', fg: '#B91C1C', dot: '#DC2626' },
  LEAVE: { bg: '#FFFBEB', fg: '#92400E', dot: '#D97706' },
  ANNOUNCEMENT: { bg: '#F0FDF4', fg: '#166534', dot: '#16A34A' }
};
