import 'server-only';
import { sql, type Db } from '@/lib/server/db';
import { env } from '@/lib/server/env';
import { notFound } from '@/lib/server/http';
import type { Principal } from '@/lib/server/auth';
import { loadCurrentUser } from '@/lib/server/core/user-service';
import { boardsOf, loadInvites, type BoardRow } from './board-access';
import * as BoardHtml from './board-html';

/**
 * Port of the parts of notification/service/AnnouncementService that are still used: board posts are rows of
 * `announcements`. convertToDto / cleanAttachments back the board; getActiveAnnouncements / getAllAnnouncements
 * back GET /summary/announcements/all and the /me dashboard widget (summary module: import from here).
 * create/update/deleteAnnouncement are not ported: no controller calls them any more (posts go through /v1/board).
 */

/** The first one is the default. */
export const CATEGORIES = ['GENERAL', 'NEWS', 'POLICY', 'EVENT', 'HOLIDAY'];

/** An announcements row with its writer (and attachments once loaded). */
export interface PostRow {
  id: number;
  title: string;
  content: string;
  organizationId: string;
  createdById: number;
  createdByName: string | null;
  createdByLoginId: string | null;
  category: string | null;
  boardId: number | null;
  contentFormat: string;
  isDraft: boolean;
  isPrivate: boolean;
  mustRead: boolean;
  remindedAt: string | null;
  isActive: boolean;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string | null;
  attachments?: string[];
}

export interface AnnouncementResponseDto {
  id: number;
  title: string;
  content: string;
  attachmentsFileUrl: string[];
  attachmentsImageUrl: string[];
  organizationId: string;
  createdBy: string | null;
  createdByLoginId: string | null;
  isActive: boolean;
  isPinned: boolean;
  category: string;
  createdAt: string;
  updatedAt: string | null;
}

const POST_COLS = (db: Db) => db`
  a.id, a.title, a.content, a.organization_id, a.created_by as created_by_id, u.full_name as created_by_name,
  u.login_id as created_by_login_id, a.category, a.board_id, a.content_format, a.is_draft, a.is_private, a.must_read,
  a.reminded_at, a.is_active, a.is_pinned, a.created_at, a.updated_at`;

/** findByOrganizationOrderByIsPinnedDescCreatedAtDesc (activeOnly: ...AndIsActiveTrue...) */
export async function postsOf(
  orgId: string,
  activeOnly = false,
  db: Db = sql
): Promise<PostRow[]> {
  return (await db`
    select ${POST_COLS(
      db
    )} from announcements a join users u on u.id = a.created_by
    where a.organization_id = ${orgId} ${
      activeOnly ? db`and a.is_active` : db``
    }
    order by a.is_pinned desc, a.created_at desc, a.id desc`) as unknown as PostRow[];
}

/** findByIdAndOrganization */
export async function postById(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<PostRow | null> {
  const [p] = await db`
    select ${POST_COLS(
      db
    )} from announcements a join users u on u.id = a.created_by
    where a.id = ${id} and a.organization_id = ${orgId}`;
  return (p as unknown as PostRow) ?? null;
}

/** Fills `attachments` (announcement_attachments) of these posts. */
export async function withAttachments<T extends PostRow>(
  posts: T[],
  db: Db = sql
): Promise<T[]> {
  const need = posts.filter((p) => p.attachments === undefined);
  if (need.length === 0) return posts;
  const rows = await db`
    select announcement_id, attachment_path from announcement_attachments
    where announcement_id in ${db(need.map((p) => p.id))}`;
  const by = new Map<number, string[]>();
  for (const r of rows) {
    const k = Number(r.announcementId);
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push(r.attachmentPath as string);
  }
  for (const p of need) p.attachments = by.get(p.id) ?? [];
  return posts;
}

/** Replaces a post's attachments (Hibernate ElementCollection: delete all, insert the new list). */
export async function saveAttachments(
  postId: number,
  list: string[],
  db: Db = sql
): Promise<void> {
  await db`delete from announcement_attachments where announcement_id = ${postId}`;
  if (list.length) {
    await db`insert into announcement_attachments ${db(
      list.map((attachmentPath) => ({ announcementId: postId, attachmentPath }))
    )}`;
  }
}

/**
 * What the older lists (home page, dashboard) may show: no drafts; for employees, no other people's private
 * questions and only posts on boards they can see.
 */
async function visibleTo(
  p: Principal,
  list: PostRow[],
  hr: boolean
): Promise<PostRow[]> {
  const me = await loadCurrentUser(p);
  const orgId = String(me.organizationId);
  const boards = await boardsOf(orgId);
  const byId = new Map<number, BoardRow>(boards.map((b) => [b.id, b]));
  const first = boards[0] ?? null;
  const invites = await loadInvites(orgId, boards);
  return list.filter((a) => {
    const mine = a.createdById === me.id;
    if (a.isDraft) return false;
    if (hr) return true;
    if (a.isPrivate && !mine) return false;
    const b = a.boardId != null ? byId.get(a.boardId) : first;
    // Java: a board id that is not in the map gives null → visible
    return (
      b == null || invites.sees(b, { id: me.id, departmentId: me.departmentId })
    );
  });
}

const NO_ORG = 'Logged-in user has no organization.';

/** getAllAnnouncements (GET /admin/announcements/all in the old API): every non-draft post of my company. */
export async function getAllAnnouncements(
  p: Principal
): Promise<AnnouncementResponseDto[]> {
  const me = await loadCurrentUser(p);
  if (!me.organizationId) throw new Error(NO_ORG);
  const list = await visibleTo(p, await postsOf(me.organizationId), true);
  return (await withAttachments(list)).map(convertToDto);
}

/** getActiveAnnouncements (GET /summary/announcements/all): shown posts I may see. */
export async function getActiveAnnouncements(
  p: Principal
): Promise<AnnouncementResponseDto[]> {
  const me = await loadCurrentUser(p);
  if (!me.organizationId) throw new Error(NO_ORG);
  const list = await visibleTo(
    p,
    await postsOf(me.organizationId, true),
    false
  );
  return (await withAttachments(list)).map(convertToDto);
}

/** getAnnouncementById: 404 "Announcement not found or does not belong to your organization". */
export async function getAnnouncementById(
  p: Principal,
  id: number
): Promise<AnnouncementResponseDto> {
  const me = await loadCurrentUser(p);
  if (!me.organizationId) throw new Error(NO_ORG);
  const msg = 'Announcement not found or does not belong to your organization';
  const a = await postById(me.organizationId, id);
  if (!a) throw notFound(msg);
  if ((await visibleTo(p, [a], true)).length === 0) throw notFound(msg);
  return convertToDto((await withAttachments([a]))[0]);
}

/** Attachment paths or URLs from a request, reduced to stored file names (blanks dropped). */
export function cleanAttachments(
  list: (string | null)[] | null | undefined
): string[] {
  const out: string[] = [];
  if (!list) return out;
  for (const a of list) {
    if (a == null || a.trim() === '' || a === 'string') continue;
    const f = extractFilename(a);
    if (f.trim() !== '') out.push(f);
  }
  return out;
}

/** Everyone (admin and user) sees the same isPinned value set by HR. Attachments must be loaded. */
export function convertToDto(a: PostRow): AnnouncementResponseDto {
  const base = normalizeBaseUrl(publicUrl());
  const filesPath = '/api/files/';
  const attachmentsFileUrl: string[] = [];
  const attachmentsImageUrl: string[] = [];
  for (const path of a.attachments ?? []) {
    if (path == null || path.trim() === '') continue;
    const filename = extractFilename(path);
    if (filename.trim() === '') continue;
    const url = base + filesPath + encodeForUrlPath(filename);
    (isImageFilename(filename) ? attachmentsImageUrl : attachmentsFileUrl).push(
      url
    );
  }
  return {
    id: a.id,
    title: a.title,
    content: BoardHtml.text(a.content, a.contentFormat === 'HTML'),
    attachmentsFileUrl,
    attachmentsImageUrl,
    organizationId: a.organizationId,
    createdBy: a.createdByName,
    createdByLoginId: a.createdByLoginId,
    isActive: a.isActive,
    isPinned: a.isPinned,
    category: a.category != null ? a.category : CATEGORIES[0],
    createdAt: a.createdAt,
    updatedAt: a.updatedAt
  };
}

/**
 * app.public-url: the public base URL of the API host (Java default http://localhost:8088/ with context
 * path /api). Here the API is served by the Next.js app itself: APP_PUBLIC_URL, else APP_FRONTEND_URL.
 */
function publicUrl(): string {
  const u = (process.env.APP_PUBLIC_URL || '').trim();
  return u || env.frontendUrl;
}

function normalizeBaseUrl(baseUrl: string | null | undefined): string {
  if (baseUrl == null || baseUrl.trim() === '') return '';
  return baseUrl.endsWith('/')
    ? baseUrl.substring(0, baseUrl.length - 1)
    : baseUrl;
}

/** URLEncoder.encode(UTF-8) with "+" → "%20". */
function encodeForUrlPath(filename: string): string {
  if (!filename || filename.trim() === '') return '';
  return encodeURIComponent(filename)
    .replace(
      /[!'()~]/g,
      (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
    )
    .replace(/%2A/g, '*');
}

/** Last segment after / or \ ("files/announcements/a.pdf" → "a.pdf"). */
function extractFilename(pathOrUrl: string | null | undefined): string {
  if (pathOrUrl == null || pathOrUrl.trim() === '') return '';
  const normalized = pathOrUrl.replace(/\\/g, '/').trim();
  const lastSlash = normalized.lastIndexOf('/');
  return lastSlash < 0 ? normalized : normalized.substring(lastSlash + 1);
}

const IMAGE_EXT = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'bmp',
  'webp',
  'svg',
  'ico'
]);
function isImageFilename(filename: string): boolean {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 && IMAGE_EXT.has(filename.substring(dot + 1).toLowerCase());
}
