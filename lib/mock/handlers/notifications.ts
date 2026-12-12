/**
 * Demo handlers: notifications (the bell panel) and web push.
 * Rows live in the shared notifications table (lib/mock/notify.ts); other handlers add to it.
 */
import { fail, ok, route } from '../core';
import { dateTime, dayOffset, save, table, ymd } from '../db';
import { DemoNotification, notificationDto, notifications } from '../notify';
import { me } from '../people';

// ---------- extra seed rows, added once on first load ----------

type Seed = Omit<DemoNotification, 'id'>;

/** Earlier today (never before midnight), so "Today" always has something recent. */
function minutesAgo(n: number) {
  const d = new Date();
  const mins = Math.min(n, d.getHours() * 60 + d.getMinutes());
  d.setMinutes(d.getMinutes() - mins);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
}

const LEAVE_TYPES = [
  'ANNUAL_LEAVE',
  'SICK_LEAVE',
  'SPECIAL_LEAVE',
  'MATERNITY_LEAVE',
  'WORK_RELATED_LEAVE'
];
const OT_TYPES = ['WEEK_DAY', 'WEEKEND', 'HOLIDAY'];

function extraRows(): Seed[] {
  const rows: Seed[] = [];
  const add = (
    r: Partial<Seed> &
      Pick<
        Seed,
        'receiverId' | 'senderId' | 'title' | 'content' | 'type' | 'status'
      >
  ) =>
    rows.push({
      requestId: null,
      category: 'general',
      startDate: null,
      endDate: null,
      duration: null,
      isRead: false,
      createdDate: minutesAgo(30),
      ...r
    });
  const announcement = (receiverId: number, read: boolean) =>
    add({
      receiverId,
      senderId: 1,
      title: 'New announcement: Year-end party',
      content:
        'Sophea Chan posted "Year-end party on Friday the 19th". Open Announcements to read it.',
      type: 'ANNOUNCEMENT',
      status: 'ANNOUNCEMENT',
      createdDate: dateTime(-2, 10, 30),
      isRead: read
    });

  // employee (3): own requests answered by the manager (2)
  add({
    receiverId: 3,
    senderId: 2,
    title: 'Leave request approved',
    content: 'Dara Kim approved your annual leave request for 2 days.',
    type: 'ANNUAL_LEAVE',
    status: 'APPROVED',
    category: 'my-request',
    startDate: dayOffset(7),
    endDate: dayOffset(8),
    duration: '2 days',
    createdDate: minutesAgo(25)
  });
  add({
    receiverId: 3,
    senderId: 2,
    title: 'Overtime request rejected',
    content:
      'Dara Kim rejected your weekend overtime request (4 hours): the release was moved to next week.',
    type: 'WEEKEND',
    status: 'REJECTED',
    category: 'my-request',
    startDate: dayOffset(-3),
    endDate: dayOffset(-3),
    duration: '4 hours',
    createdDate: dateTime(-1, 16, 40)
  });
  add({
    receiverId: 3,
    senderId: 2,
    title: 'Sick leave approved',
    content: 'Dara Kim approved your sick leave request for 1 day.',
    type: 'SICK_LEAVE',
    status: 'APPROVED',
    category: 'my-request',
    startDate: dayOffset(-9),
    endDate: dayOffset(-9),
    duration: '1 day',
    createdDate: dateTime(-9, 8, 50),
    isRead: true
  });
  announcement(3, false);

  // manager (2): new requests from the team, plus an answer to an own request
  add({
    receiverId: 2,
    senderId: 4,
    title: 'New leave request',
    content: 'Lina Heng requested annual leave for 3 days.',
    type: 'ANNUAL_LEAVE',
    status: 'REQUEST',
    category: 'department',
    startDate: dayOffset(12),
    endDate: dayOffset(14),
    duration: '3 days',
    createdDate: minutesAgo(12)
  });
  add({
    receiverId: 2,
    senderId: 5,
    title: 'New overtime request',
    content: 'Rithy Meas requested 3 hours of weekday overtime.',
    type: 'WEEK_DAY',
    status: 'REQUEST',
    category: 'department',
    startDate: dayOffset(-1),
    endDate: dayOffset(-1),
    duration: '3 hours',
    createdDate: minutesAgo(95)
  });
  add({
    receiverId: 2,
    senderId: 8,
    title: 'New leave request',
    content: 'Visal Ny requested sick leave for 1 day.',
    type: 'SICK_LEAVE',
    status: 'REQUEST',
    category: 'department',
    startDate: dayOffset(-2),
    endDate: dayOffset(-2),
    duration: '1 day',
    createdDate: dateTime(-2, 7, 55),
    isRead: true
  });
  add({
    receiverId: 2,
    senderId: 13,
    title: 'Leave request approved',
    content: 'Narith Phan approved your annual leave request for 1 day.',
    type: 'ANNUAL_LEAVE',
    status: 'APPROVED',
    category: 'my-request',
    startDate: dayOffset(20),
    endDate: dayOffset(20),
    duration: '1 day',
    createdDate: dateTime(-1, 11, 5)
  });
  announcement(2, true);

  // HR admin (1): requests from the company, an own request answered by the CEO
  add({
    receiverId: 1,
    senderId: 14,
    title: 'New leave request',
    content: 'Sokunthea Mao requested special leave for 2 days.',
    type: 'SPECIAL_LEAVE',
    status: 'REQUEST',
    category: 'department',
    startDate: dayOffset(5),
    endDate: dayOffset(6),
    duration: '2 days',
    createdDate: minutesAgo(18)
  });
  add({
    receiverId: 1,
    senderId: 13,
    title: 'Overtime request approved',
    content: 'Narith Phan approved your holiday overtime request (5 hours).',
    type: 'HOLIDAY',
    status: 'APPROVED',
    category: 'my-request',
    startDate: dayOffset(-6),
    endDate: dayOffset(-6),
    duration: '5 hours',
    createdDate: dateTime(-4, 14, 0)
  });
  add({
    receiverId: 1,
    senderId: 15,
    title: 'Leave request cancelled',
    content: 'Piseth Ros cancelled an annual leave request.',
    type: 'ANNUAL_LEAVE',
    status: 'CANCELLED',
    category: 'department',
    startDate: dayOffset(3),
    endDate: dayOffset(3),
    duration: '1 day',
    createdDate: dateTime(-3, 15, 30),
    isRead: true
  });

  // CEO (13): requests waiting at the top of the chain
  add({
    receiverId: 13,
    senderId: 9,
    title: 'New leave request',
    content: 'Chanthy Prak requested annual leave for 2 days.',
    type: 'ANNUAL_LEAVE',
    status: 'REQUEST',
    category: 'department',
    startDate: dayOffset(9),
    endDate: dayOffset(10),
    duration: '2 days',
    createdDate: minutesAgo(40)
  });
  add({
    receiverId: 13,
    senderId: 12,
    title: 'New overtime request',
    content:
      'Kosal Yim requested 4 hours of weekend overtime for the month-end close.',
    type: 'WEEKEND',
    status: 'REQUEST',
    category: 'department',
    startDate: dayOffset(-5),
    endDate: dayOffset(-5),
    duration: '4 hours',
    createdDate: dateTime(-5, 18, 10),
    isRead: true
  });
  announcement(13, false);
  return rows;
}

/** The shared table plus this file's extra demo rows (added once; reset clears the flag too). */
function rows(): DemoNotification[] {
  const list = notifications();
  table('notifications-extras', () => {
    let id = list.reduce((m, r) => Math.max(m, r.id), 0);
    for (const r of extraRows()) list.push({ ...r, id: ++id });
    save('notifications');
    return true;
  });
  return list;
}

// ---------- reads ----------

const mine = (
  userId: string | null,
  category?: DemoNotification['category']
) => {
  const id = me(userId).id;
  return rows().filter(
    (n) => n.receiverId === id && (!category || n.category === category)
  );
};

function list(items: DemoNotification[], query: Record<string, string>) {
  const asc =
    String(query.sortDirection || query.sort || 'DESC').toUpperCase() === 'ASC';
  const sorted = [...items].sort((a, b) =>
    asc
      ? a.createdDate.localeCompare(b.createdDate)
      : b.createdDate.localeCompare(a.createdDate)
  );
  const page = Math.max(0, Number(query.page) || 0);
  const size = Math.max(1, Number(query.size) || 50);
  const unreadCount = items.filter((n) => !n.isRead).length;
  return ok(
    {
      readCount: items.length - unreadCount,
      unreadCount,
      totalElements: items.length,
      totalPages: Math.ceil(items.length / size),
      page,
      size,
      items: sorted.slice(page * size, page * size + size).map(notificationDto)
    },
    'Get notifications successfully'
  );
}

route('GET', '/notification/getAllNotification', ({ userId, query }) =>
  list(mine(userId), query)
);
route('GET', '/notification/my_request', ({ userId, query }) =>
  list(mine(userId, 'my-request'), query)
);
route('GET', '/notification/get/notification/department', ({ userId, query }) =>
  list(mine(userId, 'department'), query)
);

route('GET', '/notification/get/notification/:id', ({ params }) => {
  const n = rows().find((r) => r.id === Number(params.id));
  if (!n) return fail(404, 'Notification not found.');
  const dto: any = { ...notificationDto(n).notification };
  // the panel reads leaveId / overtimeId (then requestId) to open the request
  if (n.requestId != null) {
    if (OT_TYPES.includes(n.type)) dto.overtimeId = n.requestId;
    else if (LEAVE_TYPES.includes(n.type)) dto.leaveId = n.requestId;
  }
  return dto;
});

// ---------- writes ----------

route('PUT', '/notification/readNotification/:id', ({ params, userId }) => {
  const id = me(userId).id;
  const hit = rows().filter(
    (r) => r.id === Number(params.id) && r.receiverId === id
  );
  if (!hit.length) return fail(404, 'Notification not found.');
  hit.forEach((r) => (r.isRead = true));
  save('notifications');
  return ok(hit.map(notificationDto), 'Notification updated successfully.');
});

route('PUT', '/notification/readAllNotification', ({ userId }) => {
  const list = mine(userId);
  list.forEach((r) => (r.isRead = true));
  save('notifications');
  return ok(list.map(notificationDto), 'All notifications marked as read.');
});

// ---------- device tokens and web push: accepted, nothing is sent in the demo ----------

/** A valid P-256 public key, so the browser accepts the subscription; no push is ever sent with it. */
const DEMO_VAPID_KEY =
  'BDqh0VvF5qXxUY7enlhhe7crhHaTbM9xoY4jILoEZYXsrxjddzdiaegy264U27NrSU1slcXU8lEwWWigBA-75Ws';

route('GET', '/notification/web-push/public-key', () =>
  ok({ publicKey: DEMO_VAPID_KEY })
);
route('POST', '/notification/web-push/subscribe', () =>
  ok(null, 'Subscribed (demo: no push messages are sent).')
);
route('DELETE', '/notification/web-push/unsubscribe', () =>
  ok(null, 'Unsubscribed.')
);
route('POST', '/notification/web-push/send', () => ok(null, 'Sent (demo).'));
route('POST', '/notification/register', () =>
  ok(null, 'Device token registered (demo).')
);
route('POST', '/notification/push', () => ok(null, 'Sent (demo).'));
route('GET', '/notification/firebase/status', () =>
  ok({ initialized: false, demo: true })
);
