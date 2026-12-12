/**
 * Demo notifications, shared so any handler can notify someone (a new request notifies the approver,
 * an approval notifies the requester). lib/mock/handlers/notifications.ts serves them.
 */
import { dateTime, nextId, nowIso, save, table } from './db';
import { Person, personById } from './people';

export type DemoNotification = {
  id: number;
  receiverId: number;
  senderId: number;
  title: string;
  content: string;
  /** ANNUAL_LEAVE, SICK_LEAVE, WEEK_DAY, REMINDER_CHECK_IN, ... */
  type: string;
  /** REQUEST, APPROVED, REJECTED, CANCELLED, REMINDER */
  status: string;
  /** Leave or overtime request id the notification is about. */
  requestId: number | null;
  /** 'my-request' (about my own request) or 'department' (a request from my team). */
  category: 'my-request' | 'department' | 'general';
  startDate: string | null;
  endDate: string | null;
  duration: string | null;
  isRead: boolean;
  createdDate: string;
};

const brief = (p?: Person) =>
  p
    ? {
        id: p.id,
        name: p.fullName,
        fullName: p.fullName,
        profilePhoto: p.profilePhoto,
        email: p.email,
        position: p.position
      }
    : null;

/** The backend's notification item shape. */
export function notificationDto(n: DemoNotification) {
  const inner = {
    notificationId: n.id,
    title: n.title,
    content: n.content,
    type: n.type,
    status: n.status,
    createdDate: n.createdDate,
    requestId: n.requestId,
    sender: brief(personById(n.senderId)),
    duration: n.duration,
    startDate: n.startDate,
    endDate: n.endDate,
    isRead: n.isRead
  };
  return {
    // flat copies first: some screens read these directly
    ...inner,
    id: n.id,
    notification: inner,
    receiver: brief(personById(n.receiverId)),
    status: n.status,
    isRead: n.isRead,
    createdDate: n.createdDate,
    updatedDate: n.createdDate
  };
}

export const notifications = () =>
  table<DemoNotification[]>('notifications', () => {
    const rows: Omit<DemoNotification, 'id'>[] = [];
    const add = (
      r: Partial<DemoNotification> &
        Pick<
          DemoNotification,
          'receiverId' | 'title' | 'content' | 'type' | 'status'
        >
    ) =>
      rows.push({
        senderId: r.receiverId,
        requestId: null,
        category: 'general',
        startDate: null,
        endDate: null,
        duration: null,
        isRead: false,
        createdDate: nowIso(),
        ...r
      });
    // every demo account gets reminders; handlers add request notifications as their seed data is built
    for (const id of [1, 2, 3, 13]) {
      add({
        receiverId: id,
        title: 'Time to check in',
        content:
          'You have not checked in yet today. Your day started at 08:00.',
        type: 'REMINDER_CHECK_IN',
        status: 'REMINDER',
        createdDate: dateTime(0, 8, 5),
        isRead: true
      });
      add({
        receiverId: id,
        title: "Don't forget to check out",
        content: 'You are still checked in. Your day ended at 17:00.',
        type: 'REMINDER_CHECK_OUT',
        status: 'REMINDER',
        createdDate: dateTime(-1, 17, 5),
        isRead: true
      });
    }
    return rows.map((r, i) => ({ ...r, id: i + 1 }));
  });

/** Add a notification for `receiverId` and store it. */
export function notify(
  n: Omit<DemoNotification, 'id' | 'isRead' | 'createdDate'> & {
    createdDate?: string;
    isRead?: boolean;
  }
) {
  const rows = notifications();
  rows.unshift({
    isRead: false,
    createdDate: nowIso(),
    ...n,
    id: nextId(rows)
  });
  save('notifications');
}
