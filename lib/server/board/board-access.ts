import 'server-only';
import { sql, type Db } from '@/lib/server/db';

/**
 * Port of BoardAccess (+ the Board entity and the lookups the board services share).
 * Public boards: everyone in the company. Private boards: the people invited directly and everyone in an
 * invited department or any of its sub-units. HR (board managers) see all boards, which callers check themselves.
 */

export const POST_MANAGERS = 'MANAGERS';
export const POST_EVERYONE = 'EVERYONE';
export const PUBLIC = 'PUBLIC';
export const PRIVATE = 'PRIVATE';
export const MEMBER_DEPARTMENT = 'DEPARTMENT';
export const MEMBER_USER = 'USER';

export interface BoardRow {
  id: number;
  orgId: string;
  name: string;
  description: string | null;
  color: string;
  sortOrder: number;
  active: boolean;
  visibility: string;
  whoCanPost: string;
  allowComments: boolean;
  allowReactions: boolean;
  createdAt: string;
  updatedAt: string | null;
}

/** An active employee, as much of the User entity as the board needs. */
export interface Person {
  id: number;
  fullName: string | null;
  loginId: string;
  departmentId: number | null;
  departmentName: string | null;
}

export interface DepartmentRef {
  id: number;
  name: string;
  parentId: number | null;
}

export interface MemberRow {
  boardId: number;
  memberType: string;
  memberId: number;
}

const BOARD_COLS = (db: Db) => db`
  id, org_id, name, description, color, sort_order, is_active as active, visibility, who_can_post,
  allow_comments, allow_reactions, created_at, updated_at`;

/** findByOrgIdOrderBySortOrderAscIdAsc */
export async function boardsOf(
  orgId: string,
  db: Db = sql
): Promise<BoardRow[]> {
  return (await db`select ${BOARD_COLS(
    db
  )} from boards where org_id = ${orgId} order by sort_order asc, id asc`) as unknown as BoardRow[];
}

/** findByIdAndOrgId */
export async function boardById(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<BoardRow | null> {
  const [b] = await db`select ${BOARD_COLS(
    db
  )} from boards where id = ${id} and org_id = ${orgId}`;
  return (b as unknown as BoardRow) ?? null;
}

/** findByBoardIdIn */
export async function membersOf(
  boardIds: number[],
  db: Db = sql
): Promise<MemberRow[]> {
  if (boardIds.length === 0) return [];
  return (await db`
    select board_id, member_type, member_id from board_members
    where board_id in ${db(boardIds)} order by id`) as unknown as MemberRow[];
}

/** DepartmentRepository.findByOrganization_IdOrderBySortOrderAscNameAsc */
export async function departmentsOf(
  orgId: string,
  db: Db = sql
): Promise<DepartmentRef[]> {
  return (await db`
    select id, name, parent_id from department
    where organization_id = ${orgId} order by sort_order asc, name asc`) as unknown as DepartmentRef[];
}

/**
 * UserRepository.findByOrganizationIdAndActiveStatus (same order as core listActiveCompanyUsers), only the
 * columns the board needs.
 */
export async function activeEmployees(
  orgId: string,
  db: Db = sql
): Promise<Person[]> {
  return (await db`
    select u.id, u.full_name, u.login_id, u.department_id, d.name as department_name
    from users u left join department d on d.id = u.department_id
    where u.organization_id = ${orgId} and u.active_status = 'Y'
    order by (case when u.updated_by is null then 0 else 1 end) asc, d.name asc nulls last, u.update_at desc`) as unknown as Person[];
}

export class Invites {
  constructor(
    readonly users: Map<number, Set<number>>,
    readonly depts: Map<number, Set<number>>,
    readonly parent: Map<number, number | null>
  ) {}

  /** Whether this person may see the board (not counting HR's own access). */
  sees(b: BoardRow, u: { id: number; departmentId: number | null }): boolean {
    if (b.active !== true) return false;
    if (b.visibility !== PRIVATE) return true;
    if (this.users.get(b.id)?.has(u.id)) return true;
    const invited = this.depts.get(b.id);
    if (!invited || invited.size === 0 || u.departmentId == null) return false;
    let d: number | null | undefined = u.departmentId;
    for (let guard = 0; d != null && guard < 50; guard++) {
      if (invited.has(d)) return true;
      d = this.parent.get(d);
    }
    return false;
  }
}

/** Invitations of a set of boards, ready to check people against. */
export async function loadInvites(
  orgId: string,
  boards: BoardRow[],
  db: Db = sql
): Promise<Invites> {
  const privateIds = boards
    .filter((b) => b.visibility === PRIVATE)
    .map((b) => b.id);
  const users = new Map<number, Set<number>>();
  const depts = new Map<number, Set<number>>();
  for (const m of await membersOf(privateIds, db)) {
    const target = m.memberType === MEMBER_USER ? users : depts;
    if (!target.has(m.boardId)) target.set(m.boardId, new Set());
    target.get(m.boardId)!.add(m.memberId);
  }
  const parent = new Map<number, number | null>();
  if (depts.size > 0) {
    for (const d of await departmentsOf(orgId, db))
      parent.set(d.id, d.parentId ?? null);
  }
  return new Invites(users, depts, parent);
}

/** BoardSetupService.view: a board and its settings. */
export function boardView(b: BoardRow): Record<string, unknown> {
  return {
    id: b.id,
    name: b.name,
    description: b.description,
    color: b.color,
    sortOrder: b.sortOrder,
    active: b.active,
    visibility: b.visibility,
    whoCanPost: b.whoCanPost,
    allowComments: b.allowComments,
    allowReactions: b.allowReactions
  };
}
