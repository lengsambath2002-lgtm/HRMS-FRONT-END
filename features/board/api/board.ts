// Company boards (created by HR) and their posts, with comments, reactions and readers.
// Reading, commenting and reacting: everyone (where the board allows it). Posting: HR on any board, others where
// the board lets everyone post. Boards themselves: HR or "board.manage".
import ihttps from '@/lib/api/ihttp';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

export const REACTIONS = [
  { type: 'LIKE', emoji: '👍' },
  { type: 'LOVE', emoji: '❤️' },
  { type: 'CELEBRATE', emoji: '🎉' },
  { type: 'THANKS', emoji: '🙏' },
  { type: 'WOW', emoji: '😮' }
] as const;
export const reactionEmoji = (type: string) =>
  REACTIONS.find((r) => r.type === type)?.emoji ?? '👍';

/** Colours offered for a board. */
export const BOARD_COLORS = [
  '#596AF4',
  '#4338CA',
  '#0891B2',
  '#047857',
  '#65A30D',
  '#C2410C',
  '#B91C1C',
  '#DB2777',
  '#7C3AED',
  '#475569'
];

export type WhoCanPost = 'MANAGERS' | 'EVERYONE';
export type Visibility = 'PUBLIC' | 'PRIVATE';
export type Named = { id: number; name: string };

/** A board and its settings. */
export type Board = {
  id: number;
  /** I pinned it to the top of my list */
  pinned?: boolean;
  name: string;
  description?: string | null;
  color: string;
  sortOrder: number;
  /** off: hidden from employees */
  active: boolean;
  /** PRIVATE: only invited departments (with sub-units) and people; HR always */
  visibility: Visibility;
  /** invited to a private board (Manage boards only) */
  departments?: Named[];
  users?: Named[];
  /** how many active employees see it */
  audience?: number;
  whoCanPost: WhoCanPost;
  allowComments: boolean;
  allowReactions: boolean;
  postCount?: number;
  /** on the board page */
  unread?: number;
  canPost?: boolean;
};

export type BoardInput = Partial<
  Pick<
    Board,
    | 'name'
    | 'description'
    | 'color'
    | 'active'
    | 'whoCanPost'
    | 'allowComments'
    | 'allowReactions'
    | 'visibility'
  >
> & { departmentIds?: number[]; userIds?: number[] };

export type InvitePeople = {
  departments: { id: number; name: string; parentId: number | null }[];
  users: { id: number; name: string; department?: string | null }[];
};

export type BoardPost = {
  id: number;
  title: string;
  content: string;
  /** TEXT (older posts) or HTML */
  contentFormat?: 'TEXT' | 'HTML';
  /** cleaned by the server; safe to show */
  html: string;
  /** plain text, for previews and search */
  text: string;
  /** saved but not published: only its writer sees it */
  isDraft: boolean;
  /** only its writer and HR see it */
  isPrivate: boolean;
  isMine: boolean;
  boardId: number | null;
  boardName: string | null;
  boardColor: string | null;
  allowComments: boolean;
  allowReactions: boolean;
  /** the writer or HR */
  canEdit: boolean;
  /** how many active employees can see it, for "seen by n of N" */
  audience?: number;
  /** employees confirm "I have read this" */
  mustRead: boolean;
  /** confirmed by me */
  acked: boolean;
  ackCount: number;
  /** HR: last reminder */
  remindedAt?: string | null;
  isPinned: boolean;
  isActive: boolean;
  attachmentsFileUrl: string[];
  attachmentsImageUrl: string[];
  createdBy: string;
  createdAt: string;
  updatedAt?: string | null;
  commentCount: number;
  /** type -> count */
  reactions: Record<string, number>;
  myReactions: string[];
  readCount: number;
  /** read by me */
  read: boolean;
};

export type BoardComment = {
  id: number;
  content: string;
  createdAt: string;
  userId: number;
  name: string;
  mine: boolean;
  canDelete: boolean;
};

export type BoardPerson = {
  userId: number;
  name: string;
  department?: string | null;
  readAt?: string;
  ackedAt?: string;
};

export type BoardReaders = {
  read: BoardPerson[];
  notRead: BoardPerson[];
  mustRead?: boolean;
  confirmed?: BoardPerson[];
  notConfirmed?: BoardPerson[];
  remindedAt?: string | null;
};

export type BoardList = {
  posts: BoardPost[];
  /** the boards I can see, in order */
  boards: Board[];
  canManage: boolean;
  /** I can post on at least one board */
  canPost: boolean;
  /** must-read posts I have not confirmed */
  toConfirm: number;
  /** how many posts match (all pages) */
  total: number;
  hasMore: boolean;
  /** numbers for the lists: ALL, UNREAD, CONFIRM, MINE, DRAFTS */
  counts: Record<BoardView, number>;
  reactions: string[];
  /** active employees, for "seen by n of N" */
  employees: number;
};

export type BoardView = 'ALL' | 'UNREAD' | 'CONFIRM' | 'MINE' | 'DRAFTS';

/** One page of posts (20 by default), with the boards and the numbers for each list. */
export const getBoard = (
  q: {
    boardId?: number | null;
    view?: BoardView;
    q?: string;
    page?: number;
    size?: number;
  } = {}
) =>
  ihttps.get<{ payload: BoardList }>('v1/board', {
    ...auth(),
    params: {
      ...(q.boardId ? { boardId: q.boardId } : {}),
      ...(q.view && q.view !== 'ALL' ? { view: q.view } : {}),
      ...(q.q?.trim() ? { q: q.q.trim() } : {}),
      page: q.page ?? 0,
      size: q.size ?? 20
    }
  });

export type PostInput = {
  boardId: number;
  title: string;
  content: string;
  contentFormat?: 'TEXT' | 'HTML';
  isDraft?: boolean;
  isPrivate?: boolean;
  /** stored file names; replaces the old ones on edit */
  attachments?: string[];
  /** HR only */
  isPinned?: boolean;
  isActive?: boolean;
  mustRead?: boolean;
  /** tell everyone who can see the board (default true) */
  notify?: boolean;
};

export const createBoardPost = (body: PostInput) =>
  ihttps.post<{ payload: BoardPost }>('v1/board/posts', body, auth());

export const updateBoardPost = (id: number, body: Partial<PostInput>) =>
  ihttps.put<{ payload: BoardPost }>(`v1/board/posts/${id}`, body, auth());

export const deleteBoardPost = (id: number) =>
  ihttps.delete(`v1/board/posts/${id}`, auth());

// ---- boards (HR)

export const listBoards = () =>
  ihttps.get<{ payload: Board[] }>('v1/board/boards', auth());

export const getInvitePeople = () =>
  ihttps.get<{ payload: InvitePeople }>('v1/board/boards/people', auth());

export const createBoard = (body: BoardInput) =>
  ihttps.post<{ payload: Board }>('v1/board/boards', body, auth());

export const updateBoard = (id: number, body: BoardInput) =>
  ihttps.put<{ payload: Board }>(`v1/board/boards/${id}`, body, auth());

/** moveTo: where its posts go (needed when it has posts) */
export const deleteBoard = (id: number, moveTo?: number) =>
  ihttps.delete(`v1/board/boards/${id}`, {
    ...auth(),
    params: moveTo ? { moveTo } : undefined
  });

export const orderBoards = (ids: number[]) =>
  ihttps.put<{ payload: Board[] }>('v1/board/boards/order', { ids }, auth());

/** Pin a board to the top of my own list, or unpin it. */
export const pinBoard = (id: number, pinned: boolean) =>
  ihttps.put<{ payload: { pinned: boolean } }>(
    `v1/board/boards/${id}/pin`,
    { pinned },
    auth()
  );

/** One post with comments; opening it marks it read. */
export const getBoardPost = (id: number) =>
  ihttps.get<{ payload: BoardPost & { comments: BoardComment[] } }>(
    `v1/board/${id}`,
    auth()
  );

export const getBoardReaders = (id: number) =>
  ihttps.get<{ payload: BoardReaders }>(`v1/board/${id}/readers`, auth());

/** "I have read this" on a must-read post */
export const ackBoardPost = (id: number) =>
  ihttps.put<{ payload: { acked: boolean; ackCount: number } }>(
    `v1/board/${id}/ack`,
    null,
    auth()
  );

/** HR: remind those who have not confirmed (once an hour) */
export const remindBoardPost = (id: number) =>
  ihttps.post<{ payload: { sent: number; remindedAt: string } }>(
    `v1/board/${id}/remind`,
    null,
    auth()
  );

export const readAllBoard = () =>
  ihttps.post<{ payload: { marked: number } }>(
    'v1/board/read-all',
    null,
    auth()
  );

/** The sidebar badge refreshes after board changes. */
export const refreshBoardBadge = () =>
  typeof window !== 'undefined' &&
  window.dispatchEvent(new Event('cohr:hr-badges'));

export const addBoardComment = (id: number, content: string) =>
  ihttps.post<{ payload: { comments: BoardComment[] } }>(
    `v1/board/${id}/comments`,
    { content },
    auth()
  );

export const deleteBoardComment = (id: number, commentId: number) =>
  ihttps.delete<{ payload: { comments: BoardComment[] } }>(
    `v1/board/${id}/comments/${commentId}`,
    auth()
  );

export const toggleBoardReaction = (id: number, type: string) =>
  ihttps.put<{
    payload: { reactions: Record<string, number>; myReactions: string[] };
  }>(`v1/board/${id}/reactions/${type}`, null, auth());
