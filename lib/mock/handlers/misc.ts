/**
 * Demo handlers: announcements, company policies, file uploads, and the odds and ends no other
 * handler file covers. Registered last, so a route another file also registers wins there.
 */
import { fail, ok, route } from '../core';
import { dateTime, nextId, nowIso, save, table } from '../db';
import { findFile, files, removeFile, storeUpload } from '../files-data';
import { notify } from '../notify';
import { ORG_ID, PERMISSIONS, me, people, personById } from '../people';
import { DemoPolicy, policySeed } from '../policies-data';

// ================================================================ announcements

type DemoAnnouncement = {
  id: number;
  title: string;
  content: string;
  /** Stored filenames (see lib/mock/files-data.ts). */
  attachments: string[];
  createdById: number;
  isActive: boolean;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
};

const announcements = () =>
  table<DemoAnnouncement[]>('announcements', () => {
    const A = (
      id: number,
      title: string,
      content: string,
      daysAgo: number,
      extra: Partial<DemoAnnouncement> = {}
    ): DemoAnnouncement => ({
      id,
      title,
      content,
      attachments: [],
      createdById: 1,
      isActive: true,
      isPinned: false,
      createdAt: dateTime(-daysAgo, 10, 0),
      updatedAt: dateTime(-daysAgo, 10, 0),
      ...extra
    });
    return [
      A(
        1,
        'Year-end party on Friday the 19th',
        'Join us on the rooftop terrace from 18:00 for food, music and the annual team awards. Partners are welcome.\n\nPlease tell HR about any dietary needs by Wednesday. Shuttles leave the office at 17:40.',
        2,
        { isPinned: true, attachments: ['year-end-party-2026.svg'] }
      ),
      A(
        2,
        'Public holidays for 2027',
        'The 2027 public holiday calendar is now in the Calendar page. A printable copy is attached.\n\nIf a holiday falls on a weekend no extra day is given unless HR announces one.',
        6,
        { attachments: ['public-holidays-2027.pdf'] }
      ),
      A(
        3,
        'New remote work policy',
        'From 1 March everyone who has passed probation can work from home up to two days a week, agreed with their manager. Read the full Remote work policy in Policies.',
        12
      ),
      A(
        4,
        'Annual health check-ups',
        'Free health check-ups at the partner clinic run from the 2nd to the 13th of next month. Book a slot with HR; the check-up counts as working time.',
        18
      ),
      A(
        5,
        'Welcome to our new team members',
        'Please welcome Pisey Long (Mobile Developer) and Piseth Ros (Accountant), who joined this month. Say hello when you see them!',
        27,
        { createdById: 14 }
      ),
      A(
        6,
        'Office closed for electrical maintenance',
        'The office was closed on Saturday for electrical maintenance. This notice is kept for reference.',
        45,
        { isActive: false }
      )
    ];
  });

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const fileUrl = (name: string) => `/files/${encodeURIComponent(name)}`;

function announcementDto(a: DemoAnnouncement) {
  const by = personById(a.createdById);
  const names = a.attachments.filter(Boolean);
  return {
    id: a.id,
    title: a.title,
    content: a.content,
    attachmentsFileUrl: names.filter((n) => !IMAGE_EXT.test(n)).map(fileUrl),
    attachmentsImageUrl: names.filter((n) => IMAGE_EXT.test(n)).map(fileUrl),
    organizationId: ORG_ID,
    createdBy: by?.fullName ?? null,
    createdByLoginId: by?.loginId ?? null,
    isActive: a.isActive,
    isPinned: a.isPinned,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt
  };
}

/** Pinned first, then newest first (as the backend orders them). */
const ordered = (rows: DemoAnnouncement[], dir = 'DESC') =>
  [...rows].sort(
    (a, b) =>
      Number(b.isPinned) - Number(a.isPinned) ||
      (String(dir).toUpperCase().startsWith('ASC') || /,asc$/i.test(dir)
        ? a.createdAt.localeCompare(b.createdAt)
        : b.createdAt.localeCompare(a.createdAt))
  );

/** Spring Data Page shape. */
function springPage<T>(rows: T[], query: Record<string, string>) {
  const page = Math.max(0, Number(query.page) || 0);
  const size = Math.max(1, Number(query.size) || 10);
  const content = rows.slice(page * size, page * size + size);
  const totalPages = Math.ceil(rows.length / size);
  return {
    content,
    items: content,
    totalElements: rows.length,
    totalPages,
    number: page,
    size,
    numberOfElements: content.length,
    first: page === 0,
    last: page >= totalPages - 1,
    empty: content.length === 0
  };
}

const isHr = (userId: string | null) => me(userId).baseRole === 'HR_ADMIN';
const attachmentNames = (v: any): string[] =>
  (Array.isArray(v) ? v : v ? [v] : [])
    .map((s: any) => String(s).split('/').pop() || '')
    .filter(Boolean);

// ----- Board page (v1/board): demo is read-only, showing the same posts as the Summary widget

const DEMO_BOARD = {
  id: 1,
  name: 'Company news',
  description: 'News and announcements from HR.',
  color: '#596AF4',
  sortOrder: 0,
  active: true,
  visibility: 'PUBLIC',
  whoCanPost: 'MANAGERS',
  allowComments: true,
  allowReactions: true
};
const boardPosts = (userId: number) =>
  announcements()
    .filter((a) => a.isActive)
    .sort((a, b) =>
      a.isPinned === b.isPinned
        ? b.createdAt.localeCompare(a.createdAt)
        : a.isPinned
        ? -1
        : 1
    )
    .map((a) => ({
      id: a.id,
      title: a.title,
      content: a.content,
      contentFormat: 'TEXT',
      html: a.content,
      text: a.content,
      isDraft: false,
      isPrivate: false,
      isMine: a.createdById === userId,
      boardId: DEMO_BOARD.id,
      boardName: DEMO_BOARD.name,
      boardColor: DEMO_BOARD.color,
      allowComments: true,
      allowReactions: true,
      canEdit: false,
      mustRead: false,
      acked: false,
      ackCount: 0,
      isPinned: a.isPinned,
      isActive: true,
      attachmentsFileUrl: [],
      attachmentsImageUrl: [],
      createdBy: personById(a.createdById)?.fullName || 'HR',
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      commentCount: 0,
      reactions: {},
      myReactions: [],
      readCount: 0,
      read: true
    }));
route('GET', '/v1/board', ({ query, userId }) => {
  const q = String(query.q || '')
    .trim()
    .toLowerCase();
  const all = boardPosts(me(userId)?.id ?? -1);
  const view = String(query.view || 'ALL');
  const posts = all.filter(
    (p) =>
      (view === 'ALL' || (view === 'MINE' && p.isMine)) &&
      (!q || (p.title + ' ' + p.text).toLowerCase().includes(q))
  );
  return {
    posts,
    boards: [
      { ...DEMO_BOARD, postCount: all.length, unread: 0, canPost: false }
    ],
    canManage: false,
    canPost: false,
    toConfirm: 0,
    total: posts.length,
    hasMore: false,
    counts: {
      ALL: all.length,
      UNREAD: 0,
      CONFIRM: 0,
      MINE: all.filter((p) => p.isMine).length,
      DRAFTS: 0
    },
    reactions: ['👍', '❤️', '🎉'],
    employees: people().filter((p) => p.activeStatus !== 'N').length
  };
});
route('GET', '/v1/board/boards', () => [
  {
    ...DEMO_BOARD,
    postCount: announcements().length,
    unread: 0,
    canPost: false
  }
]);

// user side: active ones only
route('GET', '/summary/announcements', ({ query }) =>
  ok(
    springPage(
      ordered(
        announcements().filter((a) => a.isActive),
        query.sort
      ).map(announcementDto),
      query
    ),
    'Get announcements successfully'
  )
);
route('GET', '/summary/announcements/all', () =>
  ok(
    ordered(announcements().filter((a) => a.isActive)).map(announcementDto),
    'Get all announcements successfully'
  )
);
route('PUT', '/summary/announcements/:id/pin', ({ params }) => {
  const a = announcements().find((r) => r.id === Number(params.id));
  if (!a) return fail(404, 'Announcement not found.');
  a.isPinned = !a.isPinned;
  save('announcements');
  return ok(
    announcementDto(a),
    a.isPinned ? 'Announcement pinned.' : 'Announcement unpinned.'
  );
});

// admin side
route('GET', '/admin/announcements', ({ query }) =>
  ok(
    springPage(
      ordered(announcements(), query.sort).map(announcementDto),
      query
    ),
    'Get announcements successfully'
  )
);
route('GET', '/admin/announcements/all', () =>
  ok(
    ordered(announcements()).map(announcementDto),
    'Get all announcements successfully'
  )
);
route('GET', '/admin/announcements/active', () =>
  ok(
    ordered(announcements().filter((a) => a.isActive)).map(announcementDto),
    'Get active announcements successfully'
  )
);
route('GET', '/admin/announcements/:id', ({ params }) => {
  const a = announcements().find((r) => r.id === Number(params.id));
  return a
    ? ok(announcementDto(a), 'Get announcement successfully')
    : fail(404, 'Announcement not found.');
});

route('POST', '/admin/announcements', ({ body, userId }) => {
  if (!isHr(userId)) return fail(403, 'Only HR can post announcements.');
  const title = String(body?.title ?? '').trim();
  const content = String(body?.content ?? '').trim();
  if (!title || !content) return fail(400, 'Title and content are required.');
  const rows = announcements();
  const now = nowIso();
  const author = me(userId);
  const a: DemoAnnouncement = {
    id: nextId(rows),
    title,
    content,
    attachments: attachmentNames(body?.attachments),
    createdById: author.id,
    isActive: body?.isActive !== false && String(body?.isActive) !== 'false',
    isPinned: body?.isPinned === true || String(body?.isPinned) === 'true',
    createdAt: now,
    updatedAt: now
  };
  rows.unshift(a);
  save('announcements');
  // let the demo accounts see it in the bell too
  if (a.isActive)
    people()
      .filter((p) => p.demo && p.id !== author.id)
      .forEach((p) =>
        notify({
          receiverId: p.id,
          senderId: author.id,
          title: `New announcement: ${title}`,
          content: `${author.fullName} posted "${title}". Open Announcements to read it.`,
          type: 'ANNOUNCEMENT',
          status: 'ANNOUNCEMENT',
          requestId: null,
          category: 'general',
          startDate: null,
          endDate: null,
          duration: null
        })
      );
  return ok(announcementDto(a), 'Announcement created successfully');
});

route('PUT', '/admin/announcements/:id', ({ params, body, userId }) => {
  if (!isHr(userId)) return fail(403, 'Only HR can edit announcements.');
  const a = announcements().find((r) => r.id === Number(params.id));
  if (!a) return fail(404, 'Announcement not found.');
  if (body?.title !== undefined) a.title = String(body.title).trim() || a.title;
  if (body?.content !== undefined)
    a.content = String(body.content).trim() || a.content;
  if (body?.isActive !== undefined)
    a.isActive = body.isActive === true || String(body.isActive) === 'true';
  if (body?.isPinned !== undefined)
    a.isPinned = body.isPinned === true || String(body.isPinned) === 'true';
  // the edit form sends the full list it keeps; leaving it out means "no attachments"
  a.attachments = attachmentNames(body?.attachments);
  a.updatedAt = nowIso();
  save('announcements');
  return ok(announcementDto(a), 'Announcement updated successfully');
});

route('DELETE', '/admin/announcements/:id', ({ params, userId }) => {
  if (!isHr(userId)) return fail(403, 'Only HR can delete announcements.');
  const rows = announcements();
  const i = rows.findIndex((r) => r.id === Number(params.id));
  if (i < 0) return fail(404, 'Announcement not found.');
  rows.splice(i, 1);
  save('announcements');
  return ok(null, 'Announcement deleted successfully');
});

// ================================================================ company policies

const policies = () => table<DemoPolicy[]>('policies', policySeed);
const canManagePolicies = (userId: string | null) =>
  PERMISSIONS[me(userId).baseRole].includes('policies.manage');
const byCategoryTitle = (a: DemoPolicy, b: DemoPolicy) =>
  (a.category || '').localeCompare(b.category || '') ||
  a.title.localeCompare(b.title);

route('GET', '/v1/policies', ({ userId }) => {
  const manage = canManagePolicies(userId);
  return {
    canManage: manage,
    policies: policies()
      .filter((p) => manage || p.status === 'PUBLISHED')
      .sort(byCategoryTitle)
  };
});

function savePolicy(id: number | null, body: any, userId: string | null) {
  if (!canManagePolicies(userId))
    return fail(403, 'You do not have permission to do this.');
  const rows = policies();
  const existing = id == null ? null : rows.find((p) => p.id === id);
  if (id != null && !existing) return fail(404, 'Policy not found.');
  const title = String(body?.title ?? '')
    .trim()
    .slice(0, 150);
  if (!title) return fail(400, 'Give the policy a title.');
  const content = String(body?.content ?? '');
  const status = String(body?.status ?? 'DRAFT').toUpperCase();
  if (status !== 'DRAFT' && status !== 'PUBLISHED')
    return fail(400, 'Status must be DRAFT or PUBLISHED.');
  if (status === 'PUBLISHED' && !content.trim())
    return fail(400, 'Write the policy before publishing it.');
  const eff = body?.effectiveDate ? String(body.effectiveDate) : null;
  if (eff && !/^\d{4}-\d{2}-\d{2}$/.test(eff))
    return fail(400, 'Effective date must be YYYY-MM-DD.');
  const blank = (v: any, n: number) => {
    const s = String(v ?? '')
      .trim()
      .slice(0, n);
    return s || null;
  };
  const p: DemoPolicy = existing || {
    id: nextId(rows),
    title,
    category: null,
    summary: null,
    content: '',
    status: 'DRAFT',
    effectiveDate: null,
    version: 0,
    publishedAt: null,
    updatedAt: null,
    updatedBy: null
  };
  const wasPublished = p.status === 'PUBLISHED';
  const changed = p.content !== content || p.title !== title;
  Object.assign(p, {
    title,
    category: blank(body?.category, 60),
    summary: blank(body?.summary, 300),
    content,
    effectiveDate: eff,
    status
  });
  const now = nowIso();
  if (status === 'PUBLISHED' && (!wasPublished || changed)) {
    p.version += 1;
    p.publishedAt = now;
  }
  p.updatedAt = now;
  p.updatedBy = me(userId).fullName;
  if (!existing) rows.push(p);
  save('policies');
  return ok(p, status === 'PUBLISHED' ? 'Policy published.' : 'Policy saved.');
}

route('POST', '/v1/policies', ({ body, userId }) =>
  savePolicy(null, body, userId)
);
route('PUT', '/v1/policies/:id', ({ params, body, userId }) =>
  savePolicy(Number(params.id), body, userId)
);
route('DELETE', '/v1/policies/:id', ({ params, userId }) => {
  if (!canManagePolicies(userId))
    return fail(403, 'You do not have permission to do this.');
  const rows = policies();
  const i = rows.findIndex((p) => p.id === Number(params.id));
  if (i < 0) return fail(404, 'Policy not found.');
  rows.splice(i, 1);
  save('policies');
  return ok(null, 'Policy deleted.');
});

// ================================================================ files

route('POST', '/files/upload', async ({ body }) => {
  // one file in "file" → { filename }; several in repeated "files" parts → [{ filename }, ...]
  const many = body?.files
    ? Array.isArray(body.files)
      ? body.files
      : [body.files]
    : [];
  const all = [...(body?.file ? [body.file] : []), ...many];
  if (!all.length) return fail(400, 'File is empty or not provided');
  if (all.length > 20) return fail(400, 'Upload at most 20 files at a time');
  if (all.some((f: any) => !f || (typeof f.size === 'number' && !f.size)))
    return fail(400, 'File is empty or not provided');
  const rows = [];
  for (const f of all) rows.push(await storeUpload(f));
  const out = rows.map((row) => ({ filename: row.filename, url: row.url }));
  return many.length
    ? ok(out, `${out.length} files uploaded successfully`)
    : ok(out[0], 'File uploaded successfully');
});
route('GET', '/files/list', () =>
  files().map((f) => ({
    filename: f.filename,
    name: f.name,
    size: String(f.size),
    type: f.type,
    url: f.url
  }))
);
route('GET', '/files/:filename', ({ params }) => {
  const f = findFile(params.filename);
  return f
    ? ok({ filename: f.filename, url: f.url, type: f.type })
    : fail(404, 'File not found.');
});
route('DELETE', '/files/:filename', ({ params }) =>
  removeFile(params.filename)
    ? ok(null, 'File deleted.')
    : fail(404, 'File not found.')
);
