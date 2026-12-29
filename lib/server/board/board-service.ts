import 'server-only';
import { sql, type Db } from '@/lib/server/db';
import {
  badRequest,
  forbidden,
  notFound as notFoundErr
} from '@/lib/server/http';
import { nowLocal } from '@/lib/server/time';
import { env } from '@/lib/server/env';
import type { Principal } from '@/lib/server/auth';
import * as CurrentCompany from '@/lib/server/core/current-company';
import { has } from '@/lib/server/core/role-service';
import { runSafely } from '@/lib/server/core/service-async';
import type { UserRow } from '@/lib/server/core/user-model';
import {
  activeEmployees,
  boardsOf,
  boardView,
  loadInvites,
  POST_EVERYONE,
  type BoardRow,
  type Person
} from './board-access';
import * as BoardHtml from './board-html';
import * as BoardNotifier from './board-notifier';
import { pinsOf, setPin } from './board-pins';
import {
  CATEGORIES,
  cleanAttachments,
  convertToDto,
  postById,
  postsOf,
  saveAttachments,
  withAttachments,
  type PostRow
} from './announcement-service';
import { PERM_BOARD, javaString, parseLong } from './board-setup-service';

/**
 * Port of BoardService: the company's boards and their posts (announcements), with comments, reactions and
 * who has read them. HR and roles with "board.manage" write, pin and hide posts on any board, see hidden boards
 * and posts, delete any comment and see who has read a post. Employees read the shown boards, post where a board
 * lets everyone post, edit and delete their own posts, and comment and react where the board allows it.
 */
export { CATEGORIES };
export const REACTIONS = ['LIKE', 'LOVE', 'CELEBRATE', 'THANKS', 'WOW'];
export const VIEWS = ['ALL', 'UNREAD', 'CONFIRM', 'MINE', 'DRAFTS'];
const MAX_COMMENT = 2000;
const MAX_TITLE = 200;
const MAX_CONTENT = 200_000;
const MAX_PAGE = 100;
const HTML = 'HTML';

type Body = Record<string, unknown>;
type Me = UserRow;

const bad = (m: string) => badRequest(m);
const postNotFound = () => notFoundErr('Post not found.');

/** A category from a request: blank means GENERAL; anything not in CATEGORIES is refused. */
export function category(value: string | null | undefined): string {
  if (value == null || value.trim() === '') return CATEGORIES[0];
  const c = value.trim().toUpperCase();
  if (!CATEGORIES.includes(c))
    throw bad(`Unknown category. Use one of [${CATEGORIES.join(', ')}].`);
  return c;
}

// ------------------------------------------------------------------ context

interface Ctx {
  orgId: string;
  me: Me;
  manager: boolean;
  bs: Boards;
}

/** The boards of my company I can see, in order. A post without a board belongs to the first one. */
class Boards {
  readonly byId: Map<number, BoardRow>;
  constructor(readonly list: BoardRow[]) {
    this.byId = new Map(list.map((b) => [b.id, b]));
  }
  of(p: PostRow): BoardRow | null {
    const b = p.boardId == null ? undefined : this.byId.get(p.boardId);
    if (b) return b;
    // posts from before boards, or from /admin/announcements without a board
    return p.boardId == null && this.list.length > 0 ? this.list[0] : null;
  }
}

async function context(p: Principal, db: Db = sql): Promise<Ctx> {
  const me = await CurrentCompany.user(p);
  const orgId = CurrentCompany.id(p);
  const manager = await canManage(p);
  return { orgId, me, manager, bs: await boards(orgId, me, manager, db) };
}

async function boards(
  orgId: string,
  me: Me,
  manager: boolean,
  db: Db = sql
): Promise<Boards> {
  const all = await boardsOf(orgId, db);
  if (manager) return new Boards(all);
  const inv = await loadInvites(orgId, all, db);
  return new Boards(all.filter((b) => inv.sees(b, me)));
}

/** has() checks without throwing */
const canManage = (p: Principal) => has(p, PERM_BOARD);

async function requireManage(p: Principal) {
  if (!(await canManage(p)))
    throw forbidden('Only HR can see who has read a post.');
}

// ------------------------------------------------------------------ read

/**
 * The boards I can see, the numbers for each list, and one page of posts (pinned first, newest first).
 * boardId: only that board; view: ALL (published), UNREAD, CONFIRM (must read, not confirmed by me), MINE,
 * DRAFTS (mine); q: words in the title or text; page from 0, size up to 100.
 */
export async function list(
  p: Principal,
  boardId: number | null,
  view: string | null,
  q: string | null,
  page: number,
  size: number
) {
  const v =
    view == null || view.trim() === '' ? 'ALL' : view.trim().toUpperCase();
  if (!VIEWS.includes(v))
    throw bad(`view must be one of [${VIEWS.join(', ')}].`);
  if (page < 0) throw bad('page must be 0 or more.');
  if (size < 1 || size > MAX_PAGE) throw bad(`size must be 1 to ${MAX_PAGE}.`);

  const { orgId, me, manager, bs } = await context(p);
  const all = (await postsOf(orgId)).filter((x) => canSee(x, bs, me, manager));
  const allIds = all.map((x) => x.id);
  // only "read by me" and "confirmed by me" for every post; the rest just for the page shown
  const readByMe = await idsOf(
    allIds,
    () =>
      sql`select post_id from board_reads where user_id = ${
        me.id
      } and post_id in ${sql(allIds)}`
  );
  const ackedByMe = await idsOf(
    allIds,
    () =>
      sql`select post_id from board_acks where user_id = ${
        me.id
      } and post_id in ${sql(allIds)}`
  );

  const published = all.filter((x) => x.isDraft !== true);
  const unread = (x: PostRow) => !readByMe.has(x.id);
  const toConfirm = (x: PostRow) =>
    live(x) && x.mustRead === true && !ackedByMe.has(x.id);
  const mine = (x: PostRow) => x.createdById === me.id;

  const everyone = await activeEmployees(orgId);
  const inv = await loadInvites(orgId, bs.list);
  const audience = new Map<number, number>();
  for (const b of bs.list)
    audience.set(b.id, everyone.filter((u) => inv.sees(b, u)).length);

  const pinned = await pinsOf(me.id);
  const boardViews = bs.list.map((b) => {
    const on = published.filter((x) => bs.of(x) === b);
    return {
      ...boardView(b),
      postCount: on.length,
      unread: on.filter(unread).length,
      canPost: canPost(b, manager),
      audience: audience.get(b.id),
      pinned: pinned.has(b.id)
    };
  });

  const counts: Record<string, number> = {
    ALL: published.length,
    UNREAD: published.filter(unread).length,
    CONFIRM: published.filter(toConfirm).length,
    MINE: published.filter(mine).length,
    DRAFTS: all.filter((x) => x.isDraft === true).length
  };

  const words = q == null ? '' : q.trim().toLowerCase();
  const pick =
    v === 'UNREAD'
      ? unread
      : v === 'CONFIRM'
      ? toConfirm
      : v === 'MINE'
      ? mine
      : (_: PostRow) => true;
  const shown = (
    v === 'DRAFTS'
      ? all.filter((x) => x.isDraft === true)
      : published.filter(pick)
  )
    .filter((x) => boardId == null || bs.of(x)?.id === boardId)
    .filter((x) => words === '' || matches(x, words));
  const from = Math.min(page * size, shown.length);
  const slice = await withAttachments(
    shown.slice(from, Math.min(from + size, shown.length))
  );
  const s = await stats(
    slice.map((x) => x.id),
    me.id
  );

  return {
    posts: slice.map((x) => ({
      ...postView(x, s, bs.of(x), me, manager),
      audience: audience.get(bs.of(x)!.id)
    })),
    total: shown.length,
    page,
    hasMore: from + slice.length < shown.length,
    counts,
    boards: boardViews,
    canManage: manager,
    canPost: bs.list.some((b) => canPost(b, manager)),
    drafts: counts.DRAFTS,
    toConfirm: counts.CONFIRM,
    reactions: REACTIONS,
    employees: everyone.length
  };
}

/** Search: every word must be in the title, the text or the writer's name. */
function matches(x: PostRow, words: string): boolean {
  const hay = (
    (x.title ?? '') +
    '\n' +
    BoardHtml.text(x.content, isHtml(x)) +
    '\n' +
    (x.createdByName ?? '')
  ).toLowerCase();
  for (const w of words.split(/\s+/))
    if (w !== '' && !hay.includes(w)) return false;
  return true;
}

/** One post with its comments. Opening it counts as reading it. */
export async function get(p: Principal, id: number) {
  const { orgId, me, manager, bs } = await context(p);
  const post = await visible(orgId, id, bs, me, manager);
  await markRead(post.id, me.id);
  await withAttachments([post]);
  const board = bs.of(post)!;
  const m: Record<string, unknown> = postView(
    post,
    await stats([post.id], me.id),
    board,
    me,
    manager
  );
  const inv = await loadInvites(orgId, [board]);
  m.audience = (await activeEmployees(orgId)).filter((u) =>
    inv.sees(board, u)
  ).length;
  m.comments = await commentsOf(orgId, post.id, me, manager);
  return m;
}

/** Who has read the post and who has not yet (managers only). */
export async function readers(p: Principal, id: number) {
  await requireManage(p);
  const orgId = CurrentCompany.id(p);
  const me = await CurrentCompany.user(p);
  const post = await own(orgId, id);
  const list = (await sql`
    select user_id, read_at from board_reads where post_id = ${post.id} order by read_at desc`) as unknown as {
    userId: number;
    readAt: string;
  }[];
  const bs = await boards(orgId, me, true);
  const board = bs.of(post);
  const inv = await loadInvites(orgId, board ? [board] : []);
  const readIds0 = new Set(list.map((r) => Number(r.userId)));
  // HR always sees; others only if the board is shown to them
  const active = (await activeEmployees(orgId)).filter(
    (u) => (board != null && inv.sees(board, u)) || readIds0.has(u.id)
  );
  const byId = new Map(active.map((u) => [u.id, u]));
  const readIds = new Set<number>();
  const read: Record<string, unknown>[] = [];
  for (const r of list) {
    const u = byId.get(Number(r.userId));
    if (!u) continue; // left the company
    readIds.add(u.id);
    read.push({ ...person(u), readAt: r.readAt });
  }
  const out: Record<string, unknown> = {
    read,
    notRead: active.filter((u) => !readIds.has(u.id)).map(person),
    mustRead: post.mustRead === true
  };
  if (post.mustRead === true) {
    const confirmed: Record<string, unknown>[] = [];
    const ackIds = new Set<number>();
    const acks = (await sql`
      select user_id, acked_at from board_acks where post_id = ${post.id} order by acked_at desc`) as unknown as {
      userId: number;
      ackedAt: string;
    }[];
    for (const a of acks) {
      const u = byId.get(Number(a.userId));
      if (!u) continue;
      ackIds.add(u.id);
      confirmed.push({ ...person(u), ackedAt: a.ackedAt });
    }
    out.confirmed = confirmed;
    out.notConfirmed = active.filter((u) => !ackIds.has(u.id)).map(person);
    out.remindedAt = post.remindedAt;
  }
  return out;
}

// ------------------------------------------------------------------ write

export async function addComment(
  p: Principal,
  postId: number,
  body: Body | null
) {
  const { orgId, me, manager, bs } = await context(p);
  const post = await visible(orgId, postId, bs, me, manager);
  if (!live(post))
    throw bad('This post is hidden or a draft; it cannot get comments.');
  if (bs.of(post)!.allowComments !== true)
    throw bad('Comments are off on this board.');
  const content =
    body == null || body.content == null ? '' : javaString(body.content).trim();
  if (content === '') throw bad('Write a comment first.');
  if (content.length > MAX_COMMENT)
    throw bad(`A comment can be at most ${MAX_COMMENT} characters.`);
  await sql`
    insert into board_comments (post_id, user_id, content, created_at)
    values (${post.id}, ${me.id}, ${content}, ${nowLocal()})`;
  return { comments: await commentsOf(orgId, post.id, me, manager) };
}

/** The author or a manager deletes a comment. */
export async function deleteComment(
  p: Principal,
  postId: number,
  commentId: number
) {
  const { orgId, me, manager, bs } = await context(p);
  const post = await visible(orgId, postId, bs, me, manager);
  const [c] =
    await sql`select id, user_id from board_comments where id = ${commentId} and post_id = ${post.id}`;
  if (!c) throw notFoundErr('Comment not found.');
  if (Number(c.userId) !== me.id && !manager) {
    throw forbidden('Only the writer or HR can delete this comment.');
  }
  await sql`delete from board_comments where id = ${c.id}`;
  return { comments: await commentsOf(orgId, post.id, me, manager) };
}

/** Adds my reaction of this type, or takes it back if I had it. Returns the post's new counts. */
export async function toggleReaction(
  p: Principal,
  postId: number,
  type: string | null
) {
  const { orgId, me, manager, bs } = await context(p);
  const post = await visible(orgId, postId, bs, me, manager);
  if (bs.of(post)!.allowReactions !== true)
    throw bad('Reactions are off on this board.');
  if (!live(post)) throw bad('This post is hidden or a draft.');
  const t = type == null ? '' : type.trim().toUpperCase();
  if (!REACTIONS.includes(t))
    throw bad(`Unknown reaction. Use one of [${REACTIONS.join(', ')}].`);
  await sql.begin(async (tx) => {
    const del =
      await tx`delete from board_reactions where post_id = ${post.id} and user_id = ${me.id} and type = ${t}`;
    if (del.count === 0) {
      await tx`
        insert into board_reactions (post_id, user_id, type, created_at) values (${
          post.id
        }, ${me.id}, ${t}, ${nowLocal()})
        on conflict (post_id, user_id, type) do nothing`;
    }
  });
  const s = await stats([post.id], me.id);
  return {
    reactions: s.reactions.get(post.id) ?? {},
    myReactions: s.mine.get(post.id) ?? []
  };
}

/**
 * A new post on a board. HR can post on any board and set pinned / hidden; others only on boards that let
 * everyone post, and their posts are shown and not pinned.
 */
export async function createPost(p: Principal, body: Body) {
  const { orgId, me, manager, bs } = await context(p);
  const board = postableBoard(body == null ? null : body.boardId, bs, manager);
  const now = nowLocal();
  const a: PostRow = {
    id: 0,
    title: title(body),
    content: '',
    organizationId: orgId,
    createdById: me.id,
    createdByName: me.fullName ?? null,
    createdByLoginId: me.loginId ?? null,
    category: null,
    boardId: board.id,
    contentFormat:
      javaString(body.contentFormat).toUpperCase() === HTML ? HTML : 'TEXT',
    isDraft: flag(body.isDraft),
    isPrivate: flag(body.isPrivate),
    mustRead: manager && flag(body.mustRead),
    remindedAt: null,
    isActive: !manager || !('isActive' in body) || flag(body.isActive),
    isPinned: manager && flag(body.isPinned),
    createdAt: now,
    updatedAt: now,
    attachments: cleanAttachments(attachments(body))
  };
  a.content = content(body, isHtml(a), a.isDraft === true);

  let sent: BoardNotifier.Sent = { count: 0, push: async () => {} };
  await sql.begin(async (tx) => {
    const [row] = await tx`
      insert into announcements (title, content, organization_id, created_by, category, board_id, content_format,
        is_draft, is_private, must_read, is_active, is_pinned, created_at, updated_at)
      values (${a.title}, ${a.content}, ${a.organizationId}, ${a.createdById}, ${a.category}, ${a.boardId},
        ${a.contentFormat}, ${a.isDraft}, ${a.isPrivate}, ${a.mustRead}, ${a.isActive}, ${a.isPinned}, ${a.createdAt},
        ${a.updatedAt})
      returning id`;
    a.id = Number(row.id);
    await saveAttachments(a.id, a.attachments!, tx);
    // notify unless told not to ({"notify": false}); not for drafts and private questions
    if (
      live(a) &&
      a.isPrivate !== true &&
      (!('notify' in body) || flag(body.notify))
    ) {
      sent = await announce(orgId, a, board, me, tx);
    }
  });
  await runSafely('board push', sent.push);
  return {
    ...postView(a, await stats([a.id], me.id), board, me, manager),
    notified: sent.count
  };
}

/** The writer or HR changes a post. Only given fields change; attachments, when given, replace the old ones. */
export async function updatePost(p: Principal, id: number, body0: Body | null) {
  const { orgId, me, manager, bs } = await context(p);
  const a = await editable(orgId, id, bs, me, manager);
  const body: Body = body0 ?? {};
  if ('boardId' in body) {
    const to = postableBoard(body.boardId, bs, manager);
    a.boardId = to.id;
  }
  const wasLive = live(a);
  if ('title' in body) a.title = title(body);
  if ('contentFormat' in body)
    a.contentFormat =
      javaString(body.contentFormat).toUpperCase() === HTML ? HTML : 'TEXT';
  if ('isDraft' in body) {
    const draft = flag(body.isDraft);
    // a published post cannot go back to being a draft
    if (draft && a.isDraft !== true)
      throw bad('A published post cannot become a draft.');
    a.isDraft = draft;
  }
  if ('isPrivate' in body) a.isPrivate = flag(body.isPrivate);
  if ('content' in body)
    a.content = content(body, isHtml(a), a.isDraft === true);
  else if (a.isDraft !== true && isHtml(a) && BoardHtml.isEmpty(a.content))
    throw bad('Write the post.');
  const newAttachments =
    'attachments' in body ? cleanAttachments(attachments(body)) : null;
  if (manager && 'isActive' in body) a.isActive = flag(body.isActive);
  if (manager && 'isPinned' in body) a.isPinned = flag(body.isPinned);
  if (manager && 'mustRead' in body) a.mustRead = flag(body.mustRead);
  a.updatedAt = nowLocal();

  let sent: BoardNotifier.Sent = { count: 0, push: async () => {} };
  await sql.begin(async (tx) => {
    await tx`
      update announcements set title = ${a.title}, content = ${a.content}, board_id = ${a.boardId},
        content_format = ${a.contentFormat}, is_draft = ${a.isDraft}, is_private = ${a.isPrivate},
        must_read = ${a.mustRead}, is_active = ${a.isActive}, is_pinned = ${a.isPinned}, updated_at = ${a.updatedAt}
      where id = ${a.id}`;
    if (newAttachments) {
      await saveAttachments(a.id, newAttachments, tx);
      a.attachments = newAttachments;
    }
    // a draft published or a hidden post shown is news for its readers (or when asked: {"notify": true})
    if (
      live(a) &&
      a.isPrivate !== true &&
      ((!wasLive && (!('notify' in body) || flag(body.notify))) ||
        flag(body.notify))
    ) {
      sent = await announce(orgId, a, bs.of(a), me, tx);
    }
  });
  await runSafely('board push', sent.push);
  await withAttachments([a]);
  return {
    ...postView(a, await stats([a.id], me.id), bs.of(a), me, manager),
    notified: sent.count
  };
}

export async function deletePost(p: Principal, id: number) {
  const { orgId, me, manager, bs } = await context(p);
  const a = await editable(orgId, id, bs, me, manager);
  await sql.begin(async (tx) => {
    await tx`delete from announcement_attachments where announcement_id = ${a.id}`;
    await tx`delete from announcements where id = ${a.id}`;
  });
}

/** Pin a board I can see to the top of my own list, or unpin it. */
export async function pin(p: Principal, boardId: number, pinned: boolean) {
  const { me, bs } = await context(p);
  if (!bs.list.some((b) => b.id === boardId))
    throw notFoundErr('Board not found.');
  await setPin(boardId, me.id, pinned);
  return { pinned };
}

/** "I have read this" on a must-read post. Also counts as reading it. */
export async function ack(p: Principal, id: number) {
  const { orgId, me, manager, bs } = await context(p);
  const post = await visible(orgId, id, bs, me, manager);
  if (post.mustRead !== true)
    throw bad('This post does not ask for a confirmation.');
  if (!live(post)) throw bad('This post is not published.');
  await sql.begin(async (tx) => {
    await markRead(post.id, me.id, tx);
    await tx`
      insert into board_acks (post_id, user_id, acked_at) values (${post.id}, ${
        me.id
      }, ${nowLocal()})
      on conflict (post_id, user_id) do nothing`;
  });
  const s = await stats([post.id], me.id);
  return { acked: true, ackCount: s.acks.get(post.id) ?? 0 };
}

/** HR reminds everyone who can see a must-read post and has not confirmed it yet; at most once an hour. */
export async function remind(p: Principal, id: number) {
  await requireManage(p);
  const orgId = CurrentCompany.id(p);
  const me = await CurrentCompany.user(p);
  const bs = await boards(orgId, me, true);
  const post = await own(orgId, id);
  const b = bs.of(post);
  if (b == null) throw postNotFound();
  if (post.mustRead !== true)
    throw bad('Only must-read posts can be reminded.');
  if (post.isActive !== true || b.active !== true)
    throw bad('Show the post and its board first.');
  if (post.remindedAt != null && post.remindedAt > localMinusHour()) {
    throw bad(
      `A reminder was sent at ${post.remindedAt.substring(
        11,
        16
      )}. You can remind again an hour later.`
    );
  }
  const done = new Set(
    (await sql`select user_id from board_acks where post_id = ${post.id}`).map(
      (r) => Number(r.userId)
    )
  );
  const left = (await audience(orgId, b)).filter(
    (u) => !done.has(u.id) && u.id !== me.id
  );
  if (left.length === 0)
    throw bad('Everyone who can see this post has confirmed it.');
  const remindedAt = nowLocal();
  const sent = await sql.begin(async (tx) => {
    const s = await BoardNotifier.send(
      BoardNotifier.REMINDER,
      post.id,
      me.id,
      left,
      `Reminder: please read "${post.title}"`,
      `Open the post on ${b.name} and press "I have read this".`,
      tx
    );
    await tx`update announcements set reminded_at = ${remindedAt} where id = ${post.id}`;
    return s;
  });
  await runSafely('board push', sent.push);
  return { sent: sent.count, remindedAt };
}

/** Marks every post I can see as read. Returns how many were new. */
export async function readAll(p: Principal) {
  const { orgId, me, manager, bs } = await context(p);
  const ids = (await postsOf(orgId, true))
    .filter((x) => live(x) && canSee(x, bs, me, manager))
    .map((x) => x.id);
  if (ids.length === 0) return { marked: 0 };
  const rows = ids.map((postId) => ({
    postId,
    userId: me.id,
    readAt: nowLocal()
  }));
  const r = await sql`insert into board_reads ${sql(
    rows
  )} on conflict (post_id, user_id) do nothing`;
  return { marked: r.count };
}

/**
 * For the sidebar badge (MeOverviewService: boardUnread / boardToConfirm): shown posts I have not opened, and
 * must-read posts I have not confirmed.
 */
export async function myCounts(
  p: Principal
): Promise<{ unread: number; toConfirm: number }> {
  const { orgId, me, manager, bs } = await context(p);
  const ids: number[] = [];
  const must: number[] = [];
  for (const x of await postsOf(orgId, true)) {
    if (!live(x) || !canSee(x, bs, me, manager)) continue;
    ids.push(x.id);
    if (x.mustRead === true) must.push(x.id);
  }
  if (ids.length === 0) return { unread: 0, toConfirm: 0 };
  const [{ n: read }] =
    await sql`select count(*)::int as n from board_reads where user_id = ${
      me.id
    } and post_id in ${sql(ids)}`;
  let confirmed = 0;
  if (must.length) {
    const [r] =
      await sql`select count(*)::int as n from board_acks where user_id = ${
        me.id
      } and post_id in ${sql(must)}`;
    confirmed = Number(r.n);
  }
  return {
    unread: Math.max(0, ids.length - Number(read)),
    toConfirm: Math.max(0, must.length - confirmed)
  };
}

/** Tells everyone who can see the board about a new (or newly shown) post, except its writer. */
async function announce(
  orgId: string,
  a: PostRow,
  board: BoardRow | null,
  me: Me,
  db: Db
): Promise<BoardNotifier.Sent> {
  if (board == null || board.active !== true)
    return { count: 0, push: async () => {} };
  const to = (await audience(orgId, board, db)).filter((u) => u.id !== me.id);
  const must = a.mustRead === true;
  const t = (must ? 'Must read: ' : board.name + ': ') + a.title;
  return BoardNotifier.send(
    must ? BoardNotifier.MUST_READ : BoardNotifier.POST,
    a.id,
    me.id,
    to,
    t,
    BoardHtml.text(a.content, isHtml(a)),
    db
  );
}

/** Active employees who can see the board (HR always can, but only counts here when invited too). */
async function audience(
  orgId: string,
  b: BoardRow,
  db: Db = sql
): Promise<Person[]> {
  const inv = await loadInvites(orgId, [b], db);
  return (await activeEmployees(orgId, db)).filter((u) => inv.sees(b, u));
}

// ------------------------------------------------------------------ helpers

function canPost(b: BoardRow, manager: boolean): boolean {
  return manager || (b.active === true && b.whoCanPost === POST_EVERYONE);
}

function canEdit(x: PostRow, me: Me, manager: boolean): boolean {
  return manager || x.createdById === me.id;
}

function postableBoard(id: unknown, bs: Boards, manager: boolean): BoardRow {
  if (id == null || javaString(id).trim() === '') {
    throw bad(
      bs.list.length === 0
        ? 'There is no board yet. HR adds boards under Settings.'
        : 'Choose a board.'
    );
  }
  const n = parseLong(javaString(id));
  const b = n == null ? undefined : bs.byId.get(n);
  if (!b) throw notFoundErr('Board not found.');
  if (!canPost(b, manager)) throw forbidden('Only HR can post on this board.');
  return b;
}

async function editable(
  orgId: string,
  id: number,
  bs: Boards,
  me: Me,
  manager: boolean
): Promise<PostRow> {
  const a = await visible(orgId, id, bs, me, manager);
  if (!canEdit(a, me, manager))
    throw forbidden('Only the writer or HR can change this post.');
  return a;
}

function title(body: Body | null): string {
  const t =
    body == null || body.title == null ? '' : javaString(body.title).trim();
  if (t === '') throw bad('Write a title.');
  if (t.length > MAX_TITLE)
    throw bad(`The title can be at most ${MAX_TITLE} characters.`);
  return t;
}

/** The post's content; formatted content is cleaned (see BoardHtml). A draft may still be empty. */
function content(body: Body | null, html: boolean, draft: boolean): string {
  let c =
    body == null || body.content == null ? '' : javaString(body.content).trim();
  if (c.length > MAX_CONTENT) throw bad('The post is too long.');
  if (html) c = BoardHtml.clean(c);
  const empty = html ? BoardHtml.isEmpty(c) : c === '';
  if (empty && !draft) throw bad('Write the post.');
  return c;
}

function attachments(body: Body | null): (string | null)[] {
  const o = body == null ? null : body.attachments;
  if (o == null) return [];
  if (!Array.isArray(o)) throw bad('attachments must be a list of file names.');
  return o.map((x) => (x == null ? null : javaString(x)));
}

function flag(o: unknown): boolean {
  return typeof o === 'boolean'
    ? o
    : o != null && javaString(o).trim().toLowerCase() === 'true';
}

interface Stats {
  comments: Map<number, number>;
  reactions: Map<number, Record<string, number>>;
  mine: Map<number, string[]>;
  reads: Map<number, number>;
  readByMe: Set<number>;
  acks: Map<number, number>;
  ackedByMe: Set<number>;
}

/** Counts for a set of posts, and what the signed-in user did on them. */
async function stats(ids: number[], me: number): Promise<Stats> {
  const s: Stats = {
    comments: new Map(),
    reactions: new Map(),
    mine: new Map(),
    reads: new Map(),
    readByMe: new Set(),
    acks: new Map(),
    ackedByMe: new Set()
  };
  if (ids.length === 0) return s;
  const [c, rx, mine, rd, ak] = await Promise.all([
    sql`select post_id, count(*)::int as n from board_comments where post_id in ${sql(
      ids
    )} group by post_id`,
    sql`select post_id, type, count(*)::int as n from board_reactions where post_id in ${sql(
      ids
    )} group by post_id, type`,
    sql`select post_id, type from board_reactions where user_id = ${me} and post_id in ${sql(
      ids
    )} order by id`,
    sql`select post_id, count(*)::int as n, bool_or(user_id = ${me}) as me from board_reads where post_id in ${sql(
      ids
    )} group by post_id`,
    sql`select post_id, count(*)::int as n, bool_or(user_id = ${me}) as me from board_acks where post_id in ${sql(
      ids
    )} group by post_id`
  ]);
  for (const r of c) s.comments.set(Number(r.postId), Number(r.n));
  for (const r of rx) {
    const k = Number(r.postId);
    if (!s.reactions.has(k)) s.reactions.set(k, {});
    s.reactions.get(k)![r.type as string] = Number(r.n);
  }
  for (const r of mine) {
    const k = Number(r.postId);
    if (!s.mine.has(k)) s.mine.set(k, []);
    s.mine.get(k)!.push(r.type as string);
  }
  for (const r of rd) {
    s.reads.set(Number(r.postId), Number(r.n));
    if (r.me) s.readByMe.add(Number(r.postId));
  }
  for (const r of ak) {
    s.acks.set(Number(r.postId), Number(r.n));
    if (r.me) s.ackedByMe.add(Number(r.postId));
  }
  return s;
}

/** The post as the board shows it (attachments must be loaded). */
function postView(
  x: PostRow,
  s: Stats,
  board: BoardRow | null,
  me: Me,
  manager: boolean
): Record<string, unknown> {
  const d = convertToDto(x);
  const mustRead = x.mustRead === true;
  const m: Record<string, unknown> = {
    id: d.id,
    title: d.title,
    content: d.content,
    contentFormat: isHtml(x) ? HTML : 'TEXT',
    html: BoardHtml.html(x.content, isHtml(x)),
    text: BoardHtml.text(x.content, isHtml(x)),
    isDraft: x.isDraft === true,
    isPrivate: x.isPrivate === true,
    isMine: x.createdById === me.id,
    boardId: board == null ? null : board.id,
    boardName: board == null ? null : board.name,
    boardColor: board == null ? null : board.color,
    allowComments: board != null && board.allowComments === true,
    allowReactions: board != null && board.allowReactions === true,
    canEdit: canEdit(x, me, manager),
    isPinned: d.isPinned,
    isActive: d.isActive,
    attachmentsFileUrl: d.attachmentsFileUrl,
    attachmentsImageUrl: d.attachmentsImageUrl,
    createdBy: d.createdBy,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    commentCount: s.comments.get(x.id) ?? 0,
    reactions: s.reactions.get(x.id) ?? {},
    myReactions: s.mine.get(x.id) ?? [],
    readCount: s.reads.get(x.id) ?? 0,
    read: s.readByMe.has(x.id),
    mustRead,
    acked: mustRead && s.ackedByMe.has(x.id),
    ackCount: s.acks.get(x.id) ?? 0
  };
  if (manager) m.remindedAt = x.remindedAt;
  return m;
}

async function commentsOf(
  orgId: string,
  postId: number,
  me: Me,
  manager: boolean
) {
  const rows = await sql`
    select c.id, c.content, c.created_at, c.user_id,
           case when u.organization_id = ${orgId} then u.full_name end as name
    from board_comments c left join users u on u.id = c.user_id
    where c.post_id = ${postId} order by c.created_at asc, c.id asc`;
  return rows.map((c) => {
    const mine = Number(c.userId) === me.id;
    return {
      id: Number(c.id),
      content: c.content,
      createdAt: c.createdAt,
      userId: Number(c.userId),
      name: c.name ?? '',
      mine,
      canDelete: mine || manager
    };
  });
}

function person(u: Person) {
  return {
    userId: u.id,
    name: u.fullName,
    department: u.departmentName ?? null
  };
}

async function idsOf(
  ids: number[],
  query: () => PromiseLike<readonly Record<string, unknown>[]>
): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const rows = await query();
  return new Set(rows.map((r) => Number(r.postId)));
}

async function markRead(
  postId: number,
  userId: number,
  db: Db = sql
): Promise<number> {
  const r = await db`
    insert into board_reads (post_id, user_id, read_at) values (${postId}, ${userId}, ${nowLocal()})
    on conflict (post_id, user_id) do nothing`;
  return r.count;
}

/** A post of my company, hidden or not. */
async function own(orgId: string, id: number): Promise<PostRow> {
  const x = await postById(orgId, id);
  if (!x) throw postNotFound();
  return x;
}

/** A post of my company that I may see: on a board I see, and hidden posts only for managers. */
async function visible(
  orgId: string,
  id: number,
  bs: Boards,
  me: Me,
  manager: boolean
): Promise<PostRow> {
  const x = await own(orgId, id);
  if (!canSee(x, bs, me, manager)) throw postNotFound();
  return x;
}

/**
 * Whether I may see a post: it is on a board I see; a draft only for its writer; a private question for its
 * writer and HR; a hidden post for HR.
 */
function canSee(x: PostRow, bs: Boards, me: Me, manager: boolean): boolean {
  if (bs.of(x) == null) return false;
  const mine = x.createdById === me.id;
  if (x.isDraft === true) return mine;
  if (x.isPrivate === true && !mine && !manager) return false;
  return x.isActive === true || manager;
}

/** Published and shown: what counts for unread, must-read and notifications. */
function live(x: PostRow): boolean {
  return x.isActive === true && x.isDraft !== true;
}

function isHtml(x: PostRow): boolean {
  return x.contentFormat === HTML;
}

/** LocalDateTime.now().minusHours(1) in the app zone, as "yyyy-MM-ddTHH:mm:ss.SSS". */
function localMinusHour(): string {
  const d = new Date(Date.now() - 3600_000);
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: env.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const q = Object.fromEntries(
    f.formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${q.year}-${q.month}-${q.day}T${q.hour}:${q.minute}:${
    q.second
  }.${String(d.getMilliseconds()).padStart(3, '0')}`;
}
