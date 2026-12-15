'use client';
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { Button } from '@nextui-org/react';
import {
  Add,
  Edit2,
  Eye,
  Lock,
  MessageText1,
  Notepad2,
  SearchNormal1,
  Setting2,
  Trash
} from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { confirmAction } from '@/components/ui/confirm';
import {
  Board,
  BoardPost,
  deleteBoardPost,
  getBoard,
  pinBoard,
  readAllBoard,
  refreshBoardBadge
} from '@/features/board/api/board';
import BoardChip from '@/features/board/components/BoardChip';
import PostDialog from '@/features/board/components/PostDialog';
import PostFormDialog from '@/features/board/components/PostFormDialog';
import ReactionBar from '@/features/board/components/ReactionBar';
import BoardSettings, {
  BoardDialog
} from '@/features/board/components/BoardSettings';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDateTime } from '@/lib/i18n/tableKm';

/** all posts, unread ones, or one board (its id) */
type Filter = 'ALL' | 'UNREAD' | 'CONFIRM' | 'MINE' | 'DRAFTS' | number;

/**
 * The company's boards, which HR creates and manages right here, and their posts (pinned first). Everyone
 * reads, and reacts and comments where the board allows it; HR (or a role with "board.manage") posts on any
 * board, pins, hides and sees who read a post; others post where the board lets everyone post and change
 * their own posts.
 */
export default function BoardPage() {
  return (
    <Suspense fallback={null}>
      <BoardView />
    </Suspense>
  );
}

function BoardView() {
  const { t, lang } = useI18n() as any;
  const params = useSearchParams();
  const [posts, setPosts] = useState<BoardPost[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [canPost, setCanPost] = useState(false);
  const [employees, setEmployees] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  // the search sent to the server, a moment after typing stops
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [more, setMore] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const asking = useRef(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [boardForm, setBoardForm] = useState<{
    open: boolean;
    board: Board | null;
  }>({ open: false, board: null });
  const [managing, setManaging] = useState(false);
  const [form, setForm] = useState<{ open: boolean; post: BoardPost | null }>({
    open: false,
    post: null
  });

  useEffect(() => {
    const id = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(id);
  }, [search]);

  /** Page 0 again (replacing the list), or the next page (added below). */
  const fetchPage = useCallback(
    async (next: number) => {
      const ask = ++asking.current;
      if (next > 0) setMore(true);
      try {
        const r = await getBoard({
          boardId: typeof filter === 'number' ? filter : null,
          view: typeof filter === 'number' ? 'ALL' : filter,
          q: query,
          page: next
        });
        if (ask !== asking.current) return; // a newer request is on its way
        const p = r.data?.payload;
        setPosts((old) =>
          next === 0 ? p?.posts || [] : [...old, ...(p?.posts || [])]
        );
        setPage(next);
        setHasMore(!!p?.hasMore);
        const c: Record<string, number> = { ...(p?.counts || {}) };
        for (const b of p?.boards || []) c[b.id] = b.postCount ?? 0;
        setCounts(c);
        setBoards(p?.boards || []);
        setCanManage(!!p?.canManage);
        setCanPost(!!p?.canPost);
        setEmployees(p?.employees || 0);
      } catch (e) {
        if (ask === asking.current)
          toast.error(errorMessage(e, t('board.loadFailed')));
      } finally {
        if (ask === asking.current) {
          setLoading(false);
          setMore(false);
        }
      }
    },
    [filter, query, t]
  );

  const load = useCallback(() => fetchPage(0), [fetchPage]);

  useEffect(() => {
    load();
  }, [load]);

  // ?post=<id> opens that post, e.g. from the Summary page
  // also when a notification opens another post while the board is already open
  const asked = params.get('post');
  useEffect(() => {
    const id = Number(asked);
    if (id) setOpenId(id);
  }, [asked]);

  const patch = useCallback((id: number, p: Partial<BoardPost>) => {
    setPosts((list) => {
      const old = list.find((x) => x.id === id);
      // keep the numbers right without reloading
      if (old) {
        const nowRead = p.read && !old.read;
        const nowAcked = p.acked && !old.acked && old.mustRead;
        if (nowRead || nowAcked)
          setCounts((c) => ({
            ...c,
            UNREAD: Math.max(0, (c.UNREAD || 0) - (nowRead ? 1 : 0)),
            CONFIRM: Math.max(0, (c.CONFIRM || 0) - (nowAcked ? 1 : 0))
          }));
        if (nowRead && old.boardId != null)
          setBoards((bs) =>
            bs.map((b) =>
              b.id === old.boardId
                ? { ...b, unread: Math.max(0, (b.unread || 0) - 1) }
                : b
            )
          );
      }
      return list.map((x) => (x.id === id ? { ...x, ...p } : x));
    });
  }, []);

  // a board that was deleted or hidden meanwhile falls back to all posts
  useEffect(() => {
    if (typeof filter === 'number' && !boards.some((b) => b.id === filter))
      setFilter('ALL');
  }, [boards, filter]);

  const postable = useMemo(() => boards.filter((b) => b.canPost), [boards]);
  // my pinned boards first, then the company's order
  const sideBoards = useMemo(
    () => [
      ...boards.filter((b) => b.pinned),
      ...boards.filter((b) => !b.pinned)
    ],
    [boards]
  );

  const togglePin = async (b: Board) => {
    const pinned = !b.pinned;
    setBoards((l) => l.map((x) => (x.id === b.id ? { ...x, pinned } : x)));
    try {
      await pinBoard(b.id, pinned);
      toast.success(pinned ? t('board.pin.done') : t('board.pin.undone'));
    } catch (e) {
      setBoards((l) =>
        l.map((x) => (x.id === b.id ? { ...x, pinned: !pinned } : x))
      );
      toast.error(errorMessage(e, t('board.pin.failed')));
    }
  };
  const current =
    typeof filter === 'number' ? boards.find((b) => b.id === filter) : null;

  // the server already filtered, searched and paged
  const shown = posts;

  const remove = async (p: BoardPost) => {
    if (!(await confirmAction(t('board.deleteConfirm', { title: p.title }))))
      return;
    try {
      await deleteBoardPost(p.id);
      toast.success(t('board.deleted'));
      load();
    } catch (e) {
      toast.error(errorMessage(e, t('board.deleteFailed')));
    }
  };

  const views: { key: Filter; label: string; dot?: string }[] = [
    { key: 'ALL', label: t('board.all') },
    { key: 'UNREAD', label: t('board.unread'), dot: '#596AF4' },
    { key: 'CONFIRM', label: t('board.must.view'), dot: '#E11D48' },
    { key: 'MINE', label: t('board.mine') },
    ...(counts.DRAFTS > 0
      ? [{ key: 'DRAFTS' as Filter, label: t('board.drafts') }]
      : [])
  ];

  const markAll = async () => {
    try {
      await readAllBoard();
      setPosts((l) => l.map((p) => ({ ...p, read: true })));
      setCounts((c) => ({ ...c, UNREAD: 0 }));
      setBoards((bs) => bs.map((b) => ({ ...b, unread: 0 })));
      refreshBoardBadge();
      toast.success(t('board.allRead'));
    } catch (e) {
      toast.error(errorMessage(e, t('board.loadFailed')));
    }
  };
  const item = (
    key: Filter,
    label: string,
    dot: string | undefined,
    extra?: React.ReactNode
  ) => (
    <button
      key={String(key)}
      type="button"
      onClick={() => setFilter(key)}
      aria-pressed={filter === key}
      className={`flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm xl:w-full ${
        filter === key
          ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300'
          : 'text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800'
      }`}
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: dot || 'transparent' }}
      />
      <span className="truncate">{label}</span>
      {extra}
      <span className="ml-auto pl-2 text-xs text-gray-400">
        {counts[String(key)] || 0}
      </span>
    </button>
  );

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader
        icon={<Notepad2 size="24" variant="Bold" color="#596AF4" />}
        title={t('board.pageTitle')}
        subtitle={t('board.pageSubtitle')}
        actions={
          <div className="flex items-center gap-2">
            {counts.UNREAD > 0 && (
              <Button size="sm" variant="bordered" onPress={markAll}>
                {t('board.markAllRead')}
              </Button>
            )}
            {canPost && (
              <Button
                size="sm"
                color="primary"
                className="bg-indigo-600"
                startContent={<Add size={18} color="currentColor" />}
                onPress={() => setForm({ open: true, post: null })}
              >
                {t('board.newPost')}
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
        {/* filters */}
        <aside className="min-w-0">
          <section className="rounded-2xl border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
            {/* phones: two per row, so no filter is cut off; wider screens: one row, or a column on xl */}
            <div className="grid grid-cols-2 gap-1 sm:flex sm:overflow-x-auto xl:flex-col">
              {views.map((v) => item(v.key, v.label, v.dot))}
              <div className="hidden shrink-0 items-center gap-1 px-2.5 pb-1 xl:flex xl:pt-3">
                <p className="hidden text-[11px] font-semibold uppercase tracking-wide text-gray-400 xl:block">
                  {t('board.boards')}
                </p>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setBoardForm({ open: true, board: null })}
                    aria-label={t('boardSet.add')}
                    title={t('boardSet.add')}
                    className="flex items-center gap-1 rounded-md p-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 xl:ml-auto"
                  >
                    <Add size={16} color="currentColor" />
                    <span className="xl:hidden">{t('boardSet.add')}</span>
                  </button>
                )}
              </div>
              {sideBoards.map((b) => (
                <div
                  key={b.id}
                  className="group/b relative hidden shrink-0 xl:block"
                >
                  {item(
                    b.id,
                    b.name,
                    b.color,
                    <>
                      {b.pinned && (
                        <span
                          className="text-[11px] leading-none"
                          aria-label={t('board.pin.pinned')}
                          title={t('board.pin.pinned')}
                        >
                          📌
                        </span>
                      )}
                      {b.visibility === 'PRIVATE' && (
                        <Lock
                          size={12}
                          color="#9CA3AF"
                          aria-label={t('boardSet.vis.PRIVATE')}
                        />
                      )}
                      {!b.active && (
                        <span className="rounded bg-gray-100 px-1 text-[10px] font-medium text-gray-500 dark:bg-gray-800">
                          {t('board.hidden')}
                        </span>
                      )}
                    </>
                  )}
                  <span className="absolute right-1 top-1/2 hidden -translate-y-1/2 gap-0.5 rounded-md bg-white p-0.5 shadow-sm focus-within:flex group-hover/b:flex dark:bg-gray-800">
                    <button
                      type="button"
                      onClick={() => togglePin(b)}
                      aria-label={`${
                        b.pinned ? t('board.pin.unpin') : t('board.pin.pin')
                      } ${b.name}`}
                      title={
                        b.pinned ? t('board.pin.unpin') : t('board.pin.pin')
                      }
                      className={`rounded p-1 text-[12px] leading-none hover:bg-gray-100 dark:hover:bg-gray-700 ${
                        b.pinned ? '' : 'opacity-50 grayscale'
                      }`}
                    >
                      📌
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setBoardForm({ open: true, board: b })}
                        aria-label={`${t('boardSet.edit')} ${b.name}`}
                        title={t('boardSet.edit')}
                        className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-indigo-600 dark:hover:bg-gray-700"
                      >
                        <Edit2 size={13} color="currentColor" />
                      </button>
                    )}
                  </span>
                </div>
              ))}
              {!loading && boards.length === 0 && (
                <p className="hidden px-2.5 py-1.5 text-xs text-gray-400 xl:block">
                  {t('board.noBoards')}
                </p>
              )}
            </div>
            {/* phones and tablets: boards in a list to choose from */}
            {boards.length > 0 && (
              <div className="mt-2 flex items-center gap-2 xl:hidden">
                <select
                  value={typeof filter === 'number' ? filter : ''}
                  onChange={(e) =>
                    setFilter(e.target.value ? Number(e.target.value) : 'ALL')
                  }
                  aria-label={t('board.boards')}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">{t('board.allBoards')}</option>
                  {sideBoards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.pinned ? '📌 ' : ''}
                      {b.name} ({counts[b.id] || 0})
                    </option>
                  ))}
                </select>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setBoardForm({ open: true, board: null })}
                    aria-label={t('boardSet.add')}
                    title={t('boardSet.add')}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 text-indigo-600 dark:border-gray-700"
                  >
                    <Add size={18} color="currentColor" />
                  </button>
                )}
              </div>
            )}
            {canManage && boards.length > 0 && (
              <button
                type="button"
                onClick={() => setManaging(true)}
                className="mt-2 flex w-full items-center gap-2 border-t border-gray-100 px-2.5 pt-3 text-xs font-medium text-indigo-600 hover:underline dark:border-gray-800"
              >
                <Setting2 size={14} color="currentColor" />
                {t('board.manageBoards')}
              </button>
            )}
          </section>
        </aside>

        {/* posts */}
        <section className="min-w-0 space-y-3">
          {counts.CONFIRM > 0 && filter !== 'CONFIRM' && (
            <button
              type="button"
              onClick={() => setFilter('CONFIRM')}
              className="flex w-full items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-sm text-rose-800 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
            >
              <span className="text-base" aria-hidden>
                📌
              </span>
              <span className="flex-1 font-medium">
                {counts.CONFIRM === 1
                  ? t('board.must.bannerOne')
                  : t('board.must.banner', { n: counts.CONFIRM })}
              </span>
              <span className="text-xs font-semibold underline">
                {t('board.must.show')}
              </span>
            </button>
          )}
          {current?.description && (
            <p className="rounded-xl bg-gray-50 px-4 py-2.5 text-sm text-gray-600 dark:bg-gray-800/60 dark:text-gray-300">
              {current.description}
            </p>
          )}
          <label className="flex h-10 items-center gap-2 rounded-xl border border-gray-100 bg-white px-3 text-sm focus-within:border-indigo-300 dark:border-gray-800 dark:bg-gray-900">
            <SearchNormal1 size={16} color="#9CA3AF" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('board.search')}
              aria-label={t('board.search')}
              className="h-full flex-1 bg-transparent outline-none"
            />
          </label>

          {loading ? (
            Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
              >
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-gray-200 bg-white py-16 text-center dark:border-gray-800 dark:bg-gray-900">
              <Notepad2 size={36} color="#9CA3AF" />
              <p className="text-sm text-gray-500">
                {boards.length === 0
                  ? canManage
                    ? t('board.noBoardsHr')
                    : t('board.noBoards')
                  : query.trim()
                  ? t('board.noMatch')
                  : t('board.empty')}
              </p>
              {boards.length === 0 && canManage && (
                <Button
                  size="sm"
                  color="primary"
                  className="mt-1 bg-indigo-600"
                  startContent={<Add size={16} color="currentColor" />}
                  onPress={() => setBoardForm({ open: true, board: null })}
                >
                  {t('board.addFirst')}
                </Button>
              )}
            </div>
          ) : (
            shown.map((p) => (
              <article
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  p.isDraft ? setForm({ open: true, post: p }) : setOpenId(p.id)
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter')
                    p.isDraft
                      ? setForm({ open: true, post: p })
                      : setOpenId(p.id);
                }}
                className={`group cursor-pointer rounded-2xl border bg-white p-5 transition hover:shadow-sm dark:bg-gray-900 ${
                  p.isPinned
                    ? 'border-amber-200 dark:border-amber-500/30'
                    : 'border-gray-100 dark:border-gray-800'
                } ${p.isActive ? '' : 'opacity-60'}`}
              >
                <div className="flex gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      {typeof filter !== 'number' && (
                        <BoardChip name={p.boardName} color={p.boardColor} />
                      )}
                      {p.mustRead && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            p.acked
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
                          }`}
                        >
                          {p.acked
                            ? `✓ ${t('board.must.confirmedChip')}`
                            : t('board.must.chip')}
                        </span>
                      )}
                      {p.isPinned && (
                        <span className="font-medium text-amber-600">
                          📌 {t('board.pinned')}
                        </span>
                      )}
                      {!p.isActive && (
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium dark:bg-gray-800">
                          {t('board.hidden')}
                        </span>
                      )}
                      {p.isDraft && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                          {t('board.draft')}
                        </span>
                      )}
                      {p.isPrivate && (
                        <span className="flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                          🔒 {t('board.form.private')}
                        </span>
                      )}
                      {!p.read && (
                        <span className="flex items-center gap-1 font-semibold text-indigo-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                          {t('board.new')}
                        </span>
                      )}
                      <span className="ml-auto">
                        {p.createdBy} ·{' '}
                        {formatDateTime(new Date(p.createdAt), lang)}
                      </span>
                    </div>
                    <h2
                      className={`mt-2 text-base leading-snug text-gray-900 dark:text-gray-100 ${
                        p.read ? 'font-semibold' : 'font-bold'
                      }`}
                    >
                      {p.title}
                    </h2>
                    <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm text-gray-600 dark:text-gray-300">
                      {p.text ?? p.content}
                    </p>
                  </div>
                  {p.attachmentsImageUrl?.[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.attachmentsImageUrl[0]}
                      alt=""
                      className="hidden h-24 w-32 shrink-0 rounded-lg object-cover sm:block"
                    />
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <ReactionBar
                    postId={p.id}
                    reactions={p.reactions}
                    mine={p.myReactions}
                    disabled={!p.isActive || !p.allowReactions}
                    onChange={(reactions, myReactions) =>
                      patch(p.id, { reactions, myReactions })
                    }
                  />
                  <span className="flex items-center gap-1 text-xs text-gray-500">
                    <MessageText1 size={15} color="currentColor" />
                    {p.commentCount}
                  </span>
                  {canManage && (
                    <span
                      className="flex items-center gap-1 text-xs text-gray-500"
                      title={t('board.seenBy', {
                        n: p.readCount,
                        total: p.audience ?? employees
                      })}
                    >
                      <Eye size={15} color="currentColor" />
                      {p.readCount}/{p.audience ?? employees}
                    </span>
                  )}
                  {canManage && p.mustRead && (
                    <span
                      className="flex items-center gap-1 text-xs font-medium text-rose-600"
                      title={t('board.must.confirmations', {
                        n: p.ackCount,
                        total: p.audience ?? employees
                      })}
                    >
                      ✓ {p.ackCount}/{p.audience ?? employees}
                    </span>
                  )}
                  {p.canEdit && (
                    <span
                      className="ml-auto flex gap-1 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setForm({ open: true, post: p })}
                        aria-label={t('board.edit')}
                        title={t('board.edit')}
                        className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-indigo-600 dark:hover:bg-gray-800"
                      >
                        <Edit2 size={16} color="currentColor" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(p)}
                        aria-label={t('board.delete')}
                        title={t('board.delete')}
                        className="rounded-lg p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                      >
                        <Trash size={16} color="currentColor" />
                      </button>
                    </span>
                  )}
                </div>
              </article>
            ))
          )}
          {!loading && hasMore && (
            <div className="flex justify-center pt-1">
              <Button
                size="sm"
                variant="bordered"
                isLoading={more}
                onPress={() => fetchPage(page + 1)}
              >
                {t('board.loadMore')}
              </Button>
            </div>
          )}
        </section>
      </div>

      <PostDialog
        postId={openId}
        onClose={() => setOpenId(null)}
        canManage={canManage}
        employees={employees}
        onChange={patch}
      />

      <BoardDialog
        open={boardForm.open}
        board={boardForm.board}
        onOpenChange={(open) => setBoardForm((f) => ({ ...f, open }))}
        onSaved={load}
      />

      <Dialog open={managing} onOpenChange={setManaging}>
        <DialogContent className="max-h-[88vh] overflow-y-auto p-6 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t('board.manageBoards')}</DialogTitle>
          </DialogHeader>
          <BoardSettings onChanged={load} />
        </DialogContent>
      </Dialog>

      <PostFormDialog
        open={form.open}
        post={form.post}
        boards={postable}
        canManage={canManage}
        defaultBoardId={typeof filter === 'number' ? filter : null}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        onSaved={load}
      />
    </div>
  );
}
