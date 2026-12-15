'use client';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  DocumentDownload,
  Eye,
  MessageText1,
  Send2,
  Trash
} from 'iconsax-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { confirmAction } from '@/components/ui/confirm';
import {
  addBoardComment,
  BoardComment,
  BoardPerson,
  BoardPost,
  deleteBoardComment,
  getBoardPost,
  getBoardReaders,
  ackBoardPost,
  remindBoardPost,
  refreshBoardBadge,
  BoardReaders
} from '@/features/board/api/board';
import BoardChip from '@/features/board/components/BoardChip';
import ReactionBar from '@/features/board/components/ReactionBar';
import { errorMessage } from '@/features/employees/api/management';
import BoardContent from '@/features/board/components/BoardContent';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDateTime } from '@/lib/i18n/tableKm';

const fileName = (url: string) =>
  decodeURIComponent(url.split('/').pop() || url);

/**
 * One post: its full text, pictures and files, reactions, comments and (for HR) who has read it.
 * Opening it marks it read; onChange passes the changed counts back to the list.
 */
export default function PostDialog({
  postId,
  onClose,
  canManage,
  employees,
  onChange
}: {
  postId: number | null;
  onClose: () => void;
  canManage: boolean;
  employees: number;
  onChange: (id: number, patch: Partial<BoardPost>) => void;
}) {
  const { t, lang } = useI18n() as any;
  const [post, setPost] = useState<BoardPost | null>(null);
  const [comments, setComments] = useState<BoardComment[]>([]);
  const [tab, setTab] = useState<'comments' | 'readers'>('comments');
  const [readers, setReaders] = useState<BoardReaders | null>(null);
  const [acking, setAcking] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    setPost(null);
    setComments([]);
    setReaders(null);
    setTab('comments');
    setDraft('');
    if (postId == null) return;
    let gone = false;
    getBoardPost(postId)
      .then((r) => {
        const p = r.data?.payload;
        if (gone || !p) return;
        const { comments: list, ...rest } = p;
        setPost(rest);
        setComments(list || []);
        onChange(postId, {
          read: true,
          readCount: rest.readCount,
          commentCount: (list || []).length,
          reactions: rest.reactions,
          myReactions: rest.myReactions
        });
        refreshBoardBadge();
      })
      .catch((e) => {
        if (gone) return;
        toast.error(errorMessage(e, t('board.loadFailed')));
        onClose();
      });
    return () => {
      gone = true;
    };
    // onChange / onClose / t are stable enough; reload only for another post
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  useEffect(() => {
    if (tab !== 'readers' || readers || postId == null) return;
    getBoardReaders(postId)
      .then((r) => setReaders(r.data?.payload || { read: [], notRead: [] }))
      .catch((e) => toast.error(errorMessage(e, t('board.loadFailed'))));
  }, [tab, readers, postId, t]);

  const confirmRead = async () => {
    if (postId == null) return;
    setAcking(true);
    try {
      const r = await ackBoardPost(postId);
      const ackCount = r.data?.payload?.ackCount ?? 0;
      setPost((p) => p && { ...p, acked: true, ackCount });
      onChange(postId, { acked: true, ackCount, read: true });
      setReaders(null);
      refreshBoardBadge();
      toast.success(t('board.must.thanks'));
    } catch (e) {
      toast.error(errorMessage(e, t('board.must.failed')));
    } finally {
      setAcking(false);
    }
  };

  const remind = async () => {
    if (postId == null) return;
    try {
      const r = await remindBoardPost(postId);
      toast.success(
        t('board.must.reminded', { n: r.data?.payload?.sent ?? 0 })
      );
      setReaders(null);
    } catch (e) {
      toast.error(errorMessage(e, t('board.must.remindFailed')));
    }
  };

  const setList = (list: BoardComment[]) => {
    setComments(list);
    if (postId != null) onChange(postId, { commentCount: list.length });
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || postId == null) return;
    setSending(true);
    try {
      const r = await addBoardComment(postId, text);
      setList(r.data?.payload?.comments || []);
      setDraft('');
    } catch (e) {
      toast.error(errorMessage(e, t('board.commentFailed')));
    } finally {
      setSending(false);
    }
  };

  const remove = async (c: BoardComment) => {
    if (
      postId == null ||
      !(await confirmAction(t('board.deleteCommentConfirm')))
    )
      return;
    try {
      const r = await deleteBoardComment(postId, c.id);
      setList(r.data?.payload?.comments || []);
    } catch (e) {
      toast.error(errorMessage(e, t('board.commentFailed')));
    }
  };

  const when = (iso?: string | null) =>
    iso ? formatDateTime(new Date(iso), lang) : '';

  return (
    <Dialog open={postId != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="space-y-2 border-b border-gray-100 px-6 py-4 text-left dark:border-gray-800">
          {post ? (
            <>
              <div className="flex flex-wrap items-center gap-2 pr-6 text-xs text-gray-500">
                <BoardChip name={post.boardName} color={post.boardColor} />
                {post.mustRead && (
                  <span className="rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                    {t('board.must.chip')}
                  </span>
                )}
                {post.isPinned && (
                  <span className="font-medium text-amber-600">
                    📌 {t('board.pinned')}
                  </span>
                )}
                {!post.isActive && (
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium dark:bg-gray-800">
                    {t('board.hidden')}
                  </span>
                )}
              </div>
              <DialogTitle className="pr-6 text-xl font-bold leading-snug">
                {post.title}
              </DialogTitle>
              <p className="text-xs text-gray-500">
                {post.createdBy} · {when(post.createdAt)}
              </p>
            </>
          ) : (
            <>
              <DialogTitle className="sr-only">
                {t('board.loading')}
              </DialogTitle>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-6 w-2/3" />
            </>
          )}
        </DialogHeader>

        <div className="custom-scroll flex-1 overflow-y-auto px-6 py-4">
          {!post ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : (
            <>
              <BoardContent html={post.html ?? ''} />

              {post.attachmentsImageUrl?.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {post.attachmentsImageUrl.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setImage(u)}
                      className="overflow-hidden rounded-lg border border-gray-100 dark:border-gray-800"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={u}
                        alt={fileName(u)}
                        className="h-28 w-full object-cover transition hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              )}
              {post.attachmentsFileUrl?.length > 0 && (
                <ul className="mt-4 space-y-1.5">
                  {post.attachmentsFileUrl.map((u) => (
                    <li key={u}>
                      <a
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-2 text-sm text-indigo-600 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800"
                      >
                        <DocumentDownload size={16} color="currentColor" />
                        <span className="truncate">{fileName(u)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              {post.mustRead && (
                <div
                  className={`mt-5 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 ${
                    post.acked
                      ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                      : 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10'
                  }`}
                >
                  <div className="min-w-0 flex-1 text-sm">
                    <p
                      className={`font-semibold ${
                        post.acked
                          ? 'text-emerald-800 dark:text-emerald-200'
                          : 'text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {post.acked
                        ? t('board.must.done')
                        : t('board.must.title')}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      {post.acked
                        ? t('board.must.doneHint')
                        : t('board.must.hint')}
                    </p>
                  </div>
                  {!post.acked && post.isActive && (
                    <Button
                      type="button"
                      onClick={confirmRead}
                      disabled={acking}
                      className="h-9 bg-rose-600 hover:bg-rose-700"
                    >
                      {t('board.must.confirm')}
                    </Button>
                  )}
                </div>
              )}

              <div className="mt-5">
                <ReactionBar
                  postId={post.id}
                  reactions={post.reactions}
                  mine={post.myReactions}
                  disabled={!post.isActive || !post.allowReactions}
                  onChange={(reactions, myReactions) => {
                    setPost((p) => p && { ...p, reactions, myReactions });
                    onChange(post.id, { reactions, myReactions });
                  }}
                />
              </div>

              {/* comments, and for HR who has read it */}
              <div className="mt-5 flex gap-4 border-b border-gray-100 text-sm dark:border-gray-800">
                <TabButton
                  on={tab === 'comments'}
                  onClick={() => setTab('comments')}
                  icon={<MessageText1 size={15} color="currentColor" />}
                  label={`${t('board.comments')} (${comments.length})`}
                />
                {canManage && (
                  <TabButton
                    on={tab === 'readers'}
                    onClick={() => setTab('readers')}
                    icon={<Eye size={15} color="currentColor" />}
                    label={t('board.seenBy', {
                      n: post.readCount,
                      total: post.audience ?? employees
                    })}
                  />
                )}
              </div>

              {tab === 'comments' ? (
                <div className="space-y-3 py-4">
                  {comments.length === 0 && (
                    <p className="text-sm text-gray-400">
                      {post.allowComments
                        ? t('board.noComments')
                        : t('board.commentsOff')}
                    </p>
                  )}
                  {comments.map((c) => (
                    <div key={c.id} className="group flex gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                        {(c.name || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1 rounded-xl bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">
                            {c.name}
                          </span>
                          <span className="text-[11px] text-gray-400">
                            {when(c.createdAt)}
                          </span>
                          {c.canDelete && (
                            <button
                              type="button"
                              onClick={() => remove(c)}
                              aria-label={t('board.deleteComment')}
                              title={t('board.deleteComment')}
                              className="ml-auto rounded p-0.5 text-gray-400 opacity-0 transition hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                            >
                              <Trash size={14} color="currentColor" />
                            </button>
                          )}
                        </div>
                        <p className="whitespace-pre-line break-words text-sm text-gray-700 dark:text-gray-200">
                          {c.content}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Readers
                  readers={readers}
                  when={when}
                  onRemind={post.mustRead && post.isActive ? remind : undefined}
                />
              )}
            </>
          )}
        </div>

        {post?.isActive && post.allowComments && tab === 'comments' && (
          <div className="flex items-end gap-2 border-t border-gray-100 px-6 py-3 dark:border-gray-800">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
              }}
              placeholder={t('board.writeComment')}
              aria-label={t('board.writeComment')}
              rows={1}
              maxLength={2000}
              className="min-h-[40px] resize-none rounded-lg"
            />
            <Button
              type="button"
              onClick={send}
              disabled={sending || !draft.trim()}
              className="h-10 shrink-0 bg-indigo-600 hover:bg-indigo-700"
              aria-label={t('board.send')}
            >
              <Send2 size={16} color="currentColor" />
            </Button>
          </div>
        )}
      </DialogContent>

      {/* a picture at full size */}
      <Dialog open={!!image} onOpenChange={(o) => !o && setImage(null)}>
        <DialogContent className="max-w-4xl bg-black/90 p-2">
          <DialogTitle className="sr-only">
            {image ? fileName(image) : ''}
          </DialogTitle>
          {image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={fileName(image)}
              className="max-h-[80vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

function TabButton({
  on,
  onClick,
  icon,
  label
}: {
  on: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px flex items-center gap-1.5 border-b-2 px-1 pb-2 font-medium ${
        on
          ? 'border-indigo-600 text-indigo-600'
          : 'border-transparent text-gray-500 hover:text-gray-700'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function Readers({
  readers,
  when,
  onRemind
}: {
  readers: BoardReaders | null;
  when: (iso?: string | null) => string;
  onRemind?: () => void;
}) {
  const { t } = useI18n();
  if (!readers)
    return (
      <div className="space-y-2 py-4">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    );
  const group = (
    title: string,
    list: BoardPerson[],
    time?: (p: BoardPerson) => string | undefined
  ) => (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {title} ({list.length})
      </h3>
      {list.length === 0 ? (
        <p className="text-sm text-gray-400">—</p>
      ) : (
        <ul className="space-y-1">
          {list.map((p) => (
            <li key={p.userId} className="flex items-center gap-2 text-sm">
              <span className="font-medium">{p.name}</span>
              {p.department && (
                <span className="text-xs text-gray-400">{p.department}</span>
              )}
              {time && (
                <span className="ml-auto text-xs text-gray-400">
                  {when(time(p))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  return (
    <div className="space-y-5 py-4">
      {readers.mustRead && (
        <div className="space-y-3 rounded-xl border border-rose-100 p-3 dark:border-rose-500/20">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
              {t('board.must.confirmations', {
                n: readers.confirmed?.length ?? 0,
                total:
                  (readers.confirmed?.length ?? 0) +
                  (readers.notConfirmed?.length ?? 0)
              })}
            </p>
            {readers.remindedAt && (
              <span className="text-xs text-gray-400">
                {t('board.must.lastReminder', {
                  when: when(readers.remindedAt)
                })}
              </span>
            )}
            {onRemind && (readers.notConfirmed?.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={onRemind}
                className="ml-auto rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                {t('board.must.remind', {
                  n: readers.notConfirmed?.length ?? 0
                })}
              </button>
            )}
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {group(
              t('board.must.confirmed'),
              readers.confirmed ?? [],
              (p) => p.ackedAt
            )}
            {group(t('board.must.notConfirmed'), readers.notConfirmed ?? [])}
          </div>
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        {group(t('board.read'), readers.read, (p) => p.readAt)}
        {group(t('board.notRead'), readers.notRead)}
      </div>
    </div>
  );
}
