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
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger
} from '@nextui-org/react';
import {
  Add,
  Bookmark,
  Edit2,
  Eye,
  EyeSlash,
  Lock,
  MessageText1,
  More,
  Notepad2,
  Setting2,
  TickCircle,
  Trash
} from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge, UnreadDot } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { NativeSelect } from '@/components/ui/select';
import { SearchBox } from '@/components/lists/RequestFilters';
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
  DialogBody,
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
  // the first page could not be loaded: shown in place of the posts, with Retry
  const [loadError, setLoadError] = useState<string | null>(null);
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
        setLoadError(null);
      } catch (e) {
        if (ask === asking.current) {
          const msg = errorMessage(e, t('board.loadFailed'));
          if (next === 0) setLoadError(msg);
          else toast.error(msg);
        }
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
    { key: 'UNREAD', label: t('board.unread'), dot: 'bg-primary' },
    { key: 'CONFIRM', label: t('board.must.view'), dot: 'bg-rose-600' },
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

  /** One line of the side list: a toggle (aria-pressed) with a dot, the label and its count. */
  const item = (
    key: Filter,
    label: string,
    dot: React.ReactNode,
    extra?: React.ReactNode
  ) => (
    <button
      key={String(key)}
      type="button"
      onClick={() => setFilter(key)}
      aria-pressed={filter === key}
      className={`flex min-h-10 min-w-0 shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:w-full xl:flex-1 ${
        filter === key
          ? 'bg-primary-soft font-semibold text-primary-text'
          : 'text-secondary-fg hover:bg-gray-100 hover:text-foreground dark:hover:bg-white/5'
      }`}
    >
      {dot}
      <span className="min-w-0 break-words">{label}</span>
      {extra}
      <span className="ml-auto pl-2 text-xs tabular-nums text-muted-foreground">
        {counts[String(key)] || 0}
      </span>
    </button>
  );
  const viewDot = (cls?: string) => (
    <span
      aria-hidden
      className={`h-2 w-2 shrink-0 rounded-full ${cls || 'bg-transparent'}`}
    />
  );

  const openPost = (p: BoardPost) =>
    p.isDraft ? setForm({ open: true, post: p }) : setOpenId(p.id);

  // phones and tablets: what the xl side list offers per board, in a "⋯" menu next to the board picker
  const phoneMenu: { key: string; label: string }[] = [
    ...(current
      ? [
          {
            key: 'pin',
            label: `${
              current.pinned ? t('board.pin.unpin') : t('board.pin.pin')
            } ${current.name}`
          }
        ]
      : []),
    ...(canManage && current
      ? [{ key: 'edit', label: `${t('boardSet.edit')} ${current.name}` }]
      : []),
    ...(canManage ? [{ key: 'add', label: t('boardSet.add') }] : [])
  ];

  /** Hover-only on computers with a mouse; always visible on touch screens and smaller widths. */
  const hoverReveal =
    'opacity-100 transition-opacity [@media(hover:hover)_and_(min-width:1280px)]:opacity-0 focus-within:opacity-100';

  return (
    <PageShell width="full">
      <PageHeader
        icon={<Notepad2 size={22} variant="Bold" color="currentColor" />}
        title={t('board.pageTitle')}
        subtitle={t('board.pageSubtitle')}
        actions={
          counts.UNREAD > 0 || canPost ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {counts.UNREAD > 0 && (
                <Button variant="secondary" onClick={markAll}>
                  <TickCircle size={18} color="currentColor" aria-hidden />
                  {t('board.markAllRead')}
                </Button>
              )}
              {canPost && (
                <Button onClick={() => setForm({ open: true, post: null })}>
                  <Add size={18} color="currentColor" aria-hidden />
                  {t('board.newPost')}
                </Button>
              )}
            </div>
          ) : undefined
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[248px_minmax(0,1fr)] xl:gap-6">
        {/* filters */}
        <aside className="min-w-0">
          <section className="rounded-2xl border border-border bg-background p-2 sm:p-3">
            {/* phones: two per row, so no filter is cut off; wider screens: one row, or a column on xl */}
            <div
              role="group"
              aria-label={t('boardx.lists')}
              className="no-scrollbar grid grid-cols-2 gap-1 sm:flex sm:overflow-x-auto xl:flex-col"
            >
              {views.map((v) => item(v.key, v.label, viewDot(v.dot)))}
            </div>

            {/* xl: the boards as a list, with pin and (HR) edit on each */}
            <div className="hidden xl:block">
              <div className="mt-3 flex min-h-10 items-center gap-1 border-t border-border px-3 pt-3">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  {t('board.boards')}
                </p>
                {canManage && (
                  <IconButton
                    size="sm"
                    label={t('boardSet.add')}
                    onClick={() => setBoardForm({ open: true, board: null })}
                    icon={<Add size={18} color="currentColor" />}
                    className="ml-auto text-primary-text"
                  />
                )}
              </div>
              <ul className="mt-1 space-y-0.5">
                {sideBoards.map((b) => (
                  <li key={b.id} className="group/b flex items-center gap-0.5">
                    {item(
                      b.id,
                      b.name,
                      <span
                        aria-hidden
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: b.color }}
                      />,
                      <>
                        {b.pinned && (
                          <span className="flex shrink-0 text-warning-text">
                            <Bookmark
                              size={14}
                              color="currentColor"
                              variant="Bold"
                              aria-hidden
                            />
                            <span className="sr-only">
                              {t('board.pin.pinned')}
                            </span>
                          </span>
                        )}
                        {b.visibility === 'PRIVATE' && (
                          <span className="flex shrink-0 text-muted-foreground">
                            <Lock size={14} color="currentColor" aria-hidden />
                            <span className="sr-only">
                              {t('boardSet.vis.PRIVATE')}
                            </span>
                          </span>
                        )}
                        {!b.active && (
                          <Badge tone="neutral" className="px-2">
                            {t('board.hidden')}
                          </Badge>
                        )}
                      </>
                    )}
                    <span
                      className={`flex shrink-0 [@media(hover:hover)_and_(min-width:1280px)]:group-hover/b:opacity-100 ${hoverReveal}`}
                    >
                      <IconButton
                        size="sm"
                        pressed={b.pinned}
                        label={`${
                          b.pinned ? t('board.pin.unpin') : t('board.pin.pin')
                        } ${b.name}`}
                        onClick={() => togglePin(b)}
                        icon={
                          <Bookmark
                            size={16}
                            color="currentColor"
                            variant={b.pinned ? 'Bold' : 'Linear'}
                          />
                        }
                      />
                      {canManage && (
                        <IconButton
                          size="sm"
                          label={`${t('boardSet.edit')} ${b.name}`}
                          onClick={() => setBoardForm({ open: true, board: b })}
                          icon={<Edit2 size={16} color="currentColor" />}
                        />
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {!loading && boards.length === 0 && (
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  {t('board.noBoards')}
                </p>
              )}
            </div>

            {/* phones and tablets: boards in a list to choose from, plus a ⋯ menu */}
            {(boards.length > 0 || canManage) && (
              <div className="mt-2 flex items-center gap-2 xl:hidden">
                {boards.length > 0 && (
                  <NativeSelect
                    value={typeof filter === 'number' ? filter : ''}
                    onChange={(e) =>
                      setFilter(e.target.value ? Number(e.target.value) : 'ALL')
                    }
                    aria-label={t('board.boards')}
                    wrapperClassName="min-w-0 flex-1"
                  >
                    <option value="">{t('board.allBoards')}</option>
                    {sideBoards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.pinned ? '📌 ' : ''}
                        {b.name} ({counts[b.id] || 0})
                      </option>
                    ))}
                  </NativeSelect>
                )}
                {phoneMenu.length > 0 && (
                  <Dropdown placement="bottom-end">
                    <DropdownTrigger>
                      <button
                        type="button"
                        aria-label={t('boardx.boardMenu')}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-secondary-fg hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                      >
                        <More size={18} color="currentColor" aria-hidden />
                      </button>
                    </DropdownTrigger>
                    <DropdownMenu
                      aria-label={t('boardx.boardMenu')}
                      onAction={(k) => {
                        if (k === 'pin' && current) togglePin(current);
                        if (k === 'edit' && current)
                          setBoardForm({ open: true, board: current });
                        if (k === 'add')
                          setBoardForm({ open: true, board: null });
                      }}
                    >
                      {phoneMenu.map((m) => (
                        <DropdownItem key={m.key}>{m.label}</DropdownItem>
                      ))}
                    </DropdownMenu>
                  </Dropdown>
                )}
              </div>
            )}
            {canManage && boards.length > 0 && (
              <button
                type="button"
                onClick={() => setManaging(true)}
                className="mt-2 flex min-h-10 w-full items-center gap-2 rounded-lg border-t border-border px-3 pt-2 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Setting2 size={16} color="currentColor" aria-hidden />
                {t('board.manageBoards')}
              </button>
            )}
          </section>
        </aside>

        {/* posts */}
        <section className="min-w-0 space-y-3">
          {counts.CONFIRM > 0 && filter !== 'CONFIRM' && (
            <Banner
              tone="must"
              title={
                counts.CONFIRM === 1
                  ? t('board.must.bannerOne')
                  : t('board.must.banner', { n: counts.CONFIRM })
              }
              action={
                <Button
                  variant="must"
                  size="sm"
                  onClick={() => setFilter('CONFIRM')}
                >
                  {t('board.must.show')}
                </Button>
              }
            />
          )}
          {current?.description && (
            <p className="rounded-2xl bg-gray-50 px-4 py-3 text-sm text-secondary-fg dark:bg-white/5">
              {current.description}
            </p>
          )}
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder={t('board.search')}
            label={t('board.search')}
          />

          {loading ? (
            Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="space-y-3 rounded-2xl border border-border bg-background p-4 sm:p-5"
              >
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))
          ) : loadError && shown.length === 0 ? (
            <ErrorState message={loadError} onRetry={load} />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={<Notepad2 size={40} color="currentColor" />}
              title={
                boards.length === 0
                  ? canManage
                    ? t('board.noBoardsHr')
                    : t('board.noBoards')
                  : query.trim()
                  ? t('board.noMatch')
                  : t('board.empty')
              }
              action={
                boards.length === 0 && canManage ? (
                  <Button
                    onClick={() => setBoardForm({ open: true, board: null })}
                  >
                    <Add size={18} color="currentColor" aria-hidden />
                    {t('board.addFirst')}
                  </Button>
                ) : undefined
              }
              className="bg-background"
            />
          ) : (
            shown.map((p) => {
              const total = p.audience ?? employees;
              return (
                <article
                  key={p.id}
                  className={`group relative rounded-2xl border bg-background p-4 transition-shadow hover:shadow-sm sm:p-5 ${
                    p.isPinned
                      ? 'border-amber-300 dark:border-amber-500/40'
                      : 'border-border'
                  } ${p.isActive ? '' : 'opacity-70'}`}
                >
                  <div className="flex gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {typeof filter !== 'number' && (
                          <BoardChip name={p.boardName} color={p.boardColor} />
                        )}
                        {p.mustRead &&
                          (p.acked ? (
                            <Badge
                              tone="success"
                              icon={
                                <TickCircle size={12} color="currentColor" />
                              }
                            >
                              {t('board.must.confirmedChip')}
                            </Badge>
                          ) : (
                            <Badge tone="must">{t('board.must.chip')}</Badge>
                          ))}
                        {p.isPinned && (
                          <Badge
                            tone="warning"
                            icon={
                              <Bookmark
                                size={12}
                                color="currentColor"
                                variant="Bold"
                              />
                            }
                          >
                            {t('board.pinned')}
                          </Badge>
                        )}
                        {!p.isActive && (
                          <Badge
                            tone="neutral"
                            icon={<EyeSlash size={12} color="currentColor" />}
                          >
                            {t('board.hidden')}
                          </Badge>
                        )}
                        {p.isDraft && (
                          <Badge tone="warning">{t('board.draft')}</Badge>
                        )}
                        {p.isPrivate && (
                          <Badge
                            tone="neutral"
                            icon={<Lock size={12} color="currentColor" />}
                          >
                            {t('board.form.private')}
                          </Badge>
                        )}
                        {!p.read && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-primary-text">
                            <UnreadDot />
                            {t('board.new')}
                          </span>
                        )}
                        <span className="ml-auto">
                          {p.createdBy} ·{' '}
                          {formatDateTime(new Date(p.createdAt), lang)}
                        </span>
                      </div>
                      <h2
                        className={`mt-2 break-words text-base text-foreground ${
                          p.read ? 'font-semibold' : 'font-bold'
                        }`}
                      >
                        {/* the title opens the post; its overlay makes the whole card clickable */}
                        <button
                          type="button"
                          onClick={() => openPost(p)}
                          className="rounded text-left after:absolute after:inset-0 after:rounded-2xl after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-background"
                        >
                          {p.title}
                        </button>
                      </h2>
                      <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm text-secondary-fg">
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

                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                    <ReactionBar
                      postId={p.id}
                      reactions={p.reactions}
                      mine={p.myReactions}
                      disabled={!p.isActive || !p.allowReactions}
                      onChange={(reactions, myReactions) =>
                        patch(p.id, { reactions, myReactions })
                      }
                    />
                    <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                      <MessageText1
                        size={16}
                        color="currentColor"
                        aria-hidden
                      />
                      <span aria-hidden>{p.commentCount}</span>
                      <span className="sr-only">
                        {t('boardx.commentsN', { n: p.commentCount })}
                      </span>
                    </span>
                    {canManage && (
                      <span
                        className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground"
                        title={t('board.seenBy', { n: p.readCount, total })}
                      >
                        <Eye size={16} color="currentColor" aria-hidden />
                        <span aria-hidden>
                          {p.readCount}/{total}
                        </span>
                        <span className="sr-only">
                          {t('board.seenBy', { n: p.readCount, total })}
                        </span>
                      </span>
                    )}
                    {canManage && p.mustRead && (
                      <span
                        className="flex items-center gap-1 text-xs font-medium tabular-nums text-must-text"
                        title={t('board.must.confirmations', {
                          n: p.ackCount,
                          total
                        })}
                      >
                        <TickCircle
                          size={16}
                          color="currentColor"
                          aria-hidden
                        />
                        <span aria-hidden>
                          {p.ackCount}/{total}
                        </span>
                        <span className="sr-only">
                          {t('board.must.confirmations', {
                            n: p.ackCount,
                            total
                          })}
                        </span>
                      </span>
                    )}
                    {p.canEdit && (
                      // above the card's overlay; hover-only only with a mouse on wide screens
                      <span
                        className={`relative z-10 ml-auto flex gap-1 [@media(hover:hover)_and_(min-width:1280px)]:group-hover:opacity-100 ${hoverReveal}`}
                      >
                        <IconButton
                          label={`${t('board.edit')}: ${p.title}`}
                          onClick={() => setForm({ open: true, post: p })}
                          icon={<Edit2 size={18} color="currentColor" />}
                        />
                        <IconButton
                          variant="danger"
                          label={`${t('board.delete')}: ${p.title}`}
                          onClick={() => remove(p)}
                          icon={<Trash size={18} color="currentColor" />}
                        />
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
          {!loading && hasMore && (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                loading={more}
                onClick={() => fetchPage(page + 1)}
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
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{t('board.manageBoards')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="pb-5">
            <BoardSettings onChanged={load} />
          </DialogBody>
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
    </PageShell>
  );
}
