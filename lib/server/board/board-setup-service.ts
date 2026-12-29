import 'server-only';
import { sql, type Db } from '@/lib/server/db';
import { ApiError, badRequest, forbidden, notFound } from '@/lib/server/http';
import { nowLocal } from '@/lib/server/time';
import type { Principal } from '@/lib/server/auth';
import * as CurrentCompany from '@/lib/server/core/current-company';
import { has } from '@/lib/server/core/role-service';
import {
  activeEmployees,
  boardById,
  boardsOf,
  boardView,
  departmentsOf,
  membersOf,
  MEMBER_DEPARTMENT,
  MEMBER_USER,
  POST_EVERYONE,
  POST_MANAGERS,
  PRIVATE,
  PUBLIC,
  type BoardRow,
  type MemberRow
} from './board-access';

/**
 * Port of BoardSetupService: the company's boards, which HR (or a role with "board.manage") creates, edits,
 * orders and deletes. There are no built-in boards. Everything is limited to the signed-in user's company.
 */
export const PERM_BOARD = 'board.manage';
export const MAX_BOARDS = 50;
const MAX_NAME = 60;
const MAX_DESCRIPTION = 300;

type Body = Record<string, unknown>;

async function requireManage(p: Principal) {
  if (!(await has(p, PERM_BOARD)))
    throw forbidden('Only HR can manage boards.');
}

async function own(orgId: string, id: number, db: Db = sql): Promise<BoardRow> {
  const b = await boardById(orgId, id, db);
  if (!b) throw notFound('Board not found.');
  return b;
}

/** select board_id, count(*) from announcements where organization_id = ? group by board_id */
async function countPosts(
  orgId: string,
  db: Db = sql
): Promise<Map<number | null, number>> {
  const rows =
    await db`select board_id, count(*)::int as n from announcements where organization_id = ${orgId} group by board_id`;
  return new Map(
    rows.map((r) => [r.boardId == null ? null : Number(r.boardId), Number(r.n)])
  );
}

/** Every board of my company, in order, with its post count and invitations. */
export async function list(
  p: Principal,
  db: Db = sql
): Promise<Record<string, unknown>[]> {
  await requireManage(p);
  const orgId = CurrentCompany.id(p);
  const counts = await countPosts(orgId, db);
  const boards = await boardsOf(orgId, db);
  const invites = await invitesOf(boards, db);
  const n = await names(orgId, db);
  return boards.map((b) => ({
    ...boardView(b),
    postCount: counts.get(b.id) ?? 0,
    ...members(invites.get(b.id) ?? [], n)
  }));
}

export async function create(p: Principal, body: Body) {
  await requireManage(p);
  const orgId = CurrentCompany.id(p);
  return sql.begin(async (tx) => {
    const all = await boardsOf(orgId, tx);
    if (all.length >= MAX_BOARDS)
      throw badRequest(`A company can have at most ${MAX_BOARDS} boards.`);
    const name = nameOf(body);
    const [dup] =
      await tx`select 1 from boards where org_id = ${orgId} and lower(name) = lower(${name}) limit 1`;
    if (dup) throw badRequest(`A board named "${name}" already exists.`);
    const b: BoardRow = {
      id: 0,
      orgId,
      name,
      description: null,
      color: '#596AF4',
      sortOrder: all.length === 0 ? 0 : all[all.length - 1].sortOrder + 1,
      active: true,
      visibility: PUBLIC,
      whoCanPost: POST_MANAGERS,
      allowComments: true,
      allowReactions: true,
      createdAt: nowLocal(),
      updatedAt: null
    };
    apply(b, body);
    const [row] = await tx`
      insert into boards (org_id, name, description, color, sort_order, is_active, visibility, who_can_post,
        allow_comments, allow_reactions, created_at)
      values (${b.orgId}, ${b.name}, ${b.description}, ${b.color}, ${b.sortOrder}, ${b.active}, ${b.visibility},
        ${b.whoCanPost}, ${b.allowComments}, ${b.allowReactions}, ${b.createdAt})
      returning id`;
    b.id = Number(row.id);
    await saveMembers(b, body, tx);
    return full(b, tx);
  });
}

export async function update(p: Principal, id: number, body: Body) {
  await requireManage(p);
  const orgId = CurrentCompany.id(p);
  return sql.begin(async (tx) => {
    const b = await own(orgId, id, tx);
    if ('name' in body) {
      const name = nameOf(body);
      const [dup] = await tx`
        select 1 from boards where org_id = ${b.orgId} and lower(name) = lower(${name}) and id <> ${b.id} limit 1`;
      if (dup) throw badRequest(`A board named "${name}" already exists.`);
      b.name = name;
    }
    apply(b, body);
    b.updatedAt = nowLocal();
    await tx`
      update boards set name = ${b.name}, description = ${b.description}, color = ${b.color}, sort_order = ${b.sortOrder},
        is_active = ${b.active}, visibility = ${b.visibility}, who_can_post = ${b.whoCanPost},
        allow_comments = ${b.allowComments}, allow_reactions = ${b.allowReactions}, updated_at = ${b.updatedAt}
      where id = ${b.id}`;
    await saveMembers(b, body, tx);
    return full(b, tx);
  });
}

/** Departments (with their parent) and active people of my company, to invite to private boards. */
export async function people(p: Principal) {
  await requireManage(p);
  const orgId = CurrentCompany.id(p);
  const departments = (await departmentsOf(orgId)).map((d) => ({
    id: d.id,
    name: d.name,
    parentId: d.parentId ?? null
  }));
  const users = (await activeEmployees(orgId))
    .slice()
    .sort((a, b) => cmpIgnoreCase(String(a.fullName), String(b.fullName)))
    .map((u) => ({
      id: u.id,
      name: u.fullName,
      department: u.departmentName ?? null
    }));
  return { departments, users };
}

/** String.CASE_INSENSITIVE_ORDER */
function cmpIgnoreCase(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    let c1 = a[i];
    let c2 = b[i];
    if (c1 !== c2) {
      c1 = c1.toUpperCase();
      c2 = c2.toUpperCase();
      if (c1 !== c2) {
        c1 = c1.toLowerCase();
        c2 = c2.toLowerCase();
        if (c1 !== c2) return c1.charCodeAt(0) - c2.charCodeAt(0);
      }
    }
  }
  return a.length - b.length;
}

/**
 * Deletes a board. Its posts move to the board moveTo; a board that still has posts cannot be deleted without
 * one, so no post is lost by mistake.
 */
export async function deleteBoard(
  p: Principal,
  id: number,
  moveTo: number | null
) {
  await requireManage(p);
  const orgId = CurrentCompany.id(p);
  await sql.begin(async (tx) => {
    const b = await own(orgId, id, tx);
    const posts = (await countPosts(b.orgId, tx)).get(b.id) ?? 0;
    if (posts > 0) {
      if (moveTo == null)
        throw badRequest(
          `This board has ${posts} posts. Choose a board to move them to.`
        );
      if (moveTo === b.id)
        throw badRequest('Choose another board to move the posts to.');
      const target = await own(orgId, moveTo, tx);
      await tx`update announcements set board_id = ${target.id} where board_id = ${b.id} and organization_id = ${b.orgId}`;
    }
    await tx`delete from boards where id = ${b.id}`;
  });
}

/** New order: the board ids of my company, first to last. Ids not given keep their place after them. */
export async function reorder(p: Principal, body: Body | null) {
  await requireManage(p);
  const raw = body == null ? null : body.ids;
  if (!Array.isArray(raw)) throw badRequest('ids must be a list of board ids.');
  const orgId = CurrentCompany.id(p);
  await sql.begin(async (tx) => {
    const all = await boardsOf(orgId, tx);
    const byId = new Map(all.map((b) => [b.id, b]));
    const ordered: BoardRow[] = [];
    for (const o of raw) {
      const bid = parseLong(o);
      if (bid == null) throw badRequest('ids must be a list of board ids.');
      const b = byId.get(bid);
      if (b) {
        byId.delete(bid);
        ordered.push(b);
      }
    }
    for (const b of all) if (byId.has(b.id)) ordered.push(b);
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].sortOrder !== i)
        await tx`update boards set sort_order = ${i} where id = ${ordered[i].id}`;
    }
  });
  return list(p);
}

// ------------------------------------------------------------------ helpers

/** Long.valueOf(String.valueOf(o)), null when it is not a whole number. */
export function parseLong(o: unknown): number | null {
  const s = String(o);
  if (!/^[+-]?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

async function full(b: BoardRow, db: Db) {
  return {
    ...boardView(b),
    ...members(
      (await invitesOf([b], db)).get(b.id) ?? [],
      await names(b.orgId, db)
    )
  };
}

async function invitesOf(
  boards: BoardRow[],
  db: Db
): Promise<Map<number, MemberRow[]>> {
  const m = new Map<number, MemberRow[]>();
  for (const x of await membersOf(
    boards.map((b) => b.id),
    db
  )) {
    if (!m.has(x.boardId)) m.set(x.boardId, []);
    m.get(x.boardId)!.push(x);
  }
  return m;
}

interface Names {
  depts: Map<number, string>;
  users: Map<number, string | null>;
}

async function names(orgId: string, db: Db): Promise<Names> {
  const depts = new Map(
    (await departmentsOf(orgId, db)).map((d) => [d.id, d.name])
  );
  const users = new Map(
    (await activeEmployees(orgId, db)).map((u) => [u.id, u.fullName])
  );
  return { depts, users };
}

/** { departments: [{id, name}], users: [{id, name}] }; people who left or removed units are skipped. */
function members(list: MemberRow[], n: Names) {
  const departments: { id: number; name: string | null }[] = [];
  const users: { id: number; name: string | null }[] = [];
  for (const m of list) {
    const dept = m.memberType === MEMBER_DEPARTMENT;
    const name = (dept ? n.depts : n.users).get(m.memberId);
    if (name == null) continue;
    (dept ? departments : users).push({ id: m.memberId, name });
  }
  return { departments, users };
}

/** Replaces the invitations when departmentIds or userIds is given; only my company's units and people. */
async function saveMembers(b: BoardRow, body: Body, db: Db) {
  // nothing about who sees it changed (e.g. only shown on/off): keep the invitations
  if (
    !('departmentIds' in body) &&
    !('userIds' in body) &&
    !('visibility' in body)
  )
    return;
  const deptIds = ids(body.departmentIds);
  const userIds = ids(body.userIds);
  if (!('departmentIds' in body) || !('userIds' in body)) {
    // keep the side not given
    for (const m of await membersOf([b.id], db)) {
      if (!('departmentIds' in body) && m.memberType === MEMBER_DEPARTMENT)
        deptIds.add(m.memberId);
      if (!('userIds' in body) && m.memberType === MEMBER_USER)
        userIds.add(m.memberId);
    }
  }
  const okDepts = new Set((await departmentsOf(b.orgId, db)).map((d) => d.id));
  const okUsers = new Set(
    (await activeEmployees(b.orgId, db)).map((u) => u.id)
  );
  if ([...deptIds].some((x) => !okDepts.has(x)))
    throw badRequest('A chosen department is not in your company.');
  if ([...userIds].some((x) => !okUsers.has(x)))
    throw badRequest(
      'A chosen person is not an active employee of your company.'
    );
  if (b.visibility === PRIVATE && deptIds.size === 0 && userIds.size === 0) {
    throw badRequest(
      'Select at least one department or employee who can see this board.'
    );
  }
  await db`delete from board_members where board_id = ${b.id}`;
  if (b.visibility !== PRIVATE) return; // a public board keeps no invitations
  const rows = [
    ...[...deptIds].map((memberId) => ({
      boardId: b.id,
      memberType: MEMBER_DEPARTMENT,
      memberId
    })),
    ...[...userIds].map((memberId) => ({
      boardId: b.id,
      memberType: MEMBER_USER,
      memberId
    }))
  ];
  if (rows.length) await db`insert into board_members ${db(rows)}`;
}

function ids(o: unknown): Set<number> {
  const out = new Set<number>();
  if (o == null) return out;
  if (!Array.isArray(o))
    throw badRequest('departmentIds and userIds must be lists of ids.');
  if (o.length > 2000) throw badRequest('Too many invitations.');
  for (const x of o) {
    const n = parseLong(x);
    if (n == null)
      throw badRequest('departmentIds and userIds must be lists of ids.');
    out.add(n);
  }
  return out;
}

function apply(b: BoardRow, body: Body) {
  if ('description' in body) {
    const d = str(body.description);
    if (d.length > MAX_DESCRIPTION)
      throw badRequest(
        `The description can be at most ${MAX_DESCRIPTION} characters.`
      );
    b.description = d === '' ? null : d;
  }
  if ('color' in body) {
    const c = str(body.color);
    if (!/^#[0-9a-fA-F]{6}$/.test(c))
      throw badRequest('color must look like #596AF4.');
    b.color = c.toUpperCase();
  }
  if ('whoCanPost' in body) {
    const w = str(body.whoCanPost).toUpperCase();
    if (w !== POST_MANAGERS && w !== POST_EVERYONE)
      throw badRequest('whoCanPost must be MANAGERS or EVERYONE.');
    b.whoCanPost = w;
  }
  if ('visibility' in body) {
    const v = str(body.visibility).toUpperCase();
    if (v !== PUBLIC && v !== PRIVATE)
      throw badRequest('visibility must be PUBLIC or PRIVATE.');
    b.visibility = v;
  }
  if ('active' in body) b.active = bool(body.active);
  if ('allowComments' in body) b.allowComments = bool(body.allowComments);
  if ('allowReactions' in body) b.allowReactions = bool(body.allowReactions);
}

function nameOf(body: Body | null): string {
  const n = body == null ? '' : str(body.name);
  if (n === '') throw badRequest('Give the board a name.');
  if (n.length > MAX_NAME)
    throw badRequest(`The name can be at most ${MAX_NAME} characters.`);
  return n;
}

/** String.valueOf(o).trim(), "" for null. */
export function str(o: unknown): string {
  return o == null ? '' : javaString(o).trim();
}

/** String.valueOf for JSON values as Jackson read them into Map<String, Object>. */
export function javaString(o: unknown): string {
  if (o === null || o === undefined) return 'null';
  if (Array.isArray(o)) return '[' + o.map(javaString).join(', ') + ']';
  if (typeof o === 'object') {
    return (
      '{' +
      Object.entries(o as Record<string, unknown>)
        .map(([k, v]) => `${k}=${javaString(v)}`)
        .join(', ') +
      '}'
    );
  }
  return String(o);
}

function bool(o: unknown): boolean {
  if (typeof o === 'boolean') return o;
  const s = str(o);
  if (s.toLowerCase() === 'true') return true;
  if (s.toLowerCase() === 'false') return false;
  throw new ApiError(400, 'Expected true or false.');
}
