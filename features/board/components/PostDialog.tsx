'use client';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Bookmark,
  DocumentDownload,
  Eye,
  EyeSlash,
  MessageText1,
  Send2,
  Trash
} from 'iconsax-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
      <DialogContent size="lg">
        <DialogHeader className="space-y-2 border-b border-border pb-4">
          {post ? (
            <>
              <div className="flex flex-wrap items-center gap-2 pr-10">
                <BoardChip name={post.boardName} color={post.boardColor} />
                {post.mustRead && (
                  <Badge tone="must">{t('board.must.chip')}</Badge>
                )}
                {post.isPinned && (
                  <Badge
                    tone="warning"
                    icon={
                      <Bookmark size={12} color="currentColor" variant="Bold" />
                    }
                  >
                    {t('board.pinned')}
                  </Badge>
                )}
                {!post.isActive && (
                  <Badge
                    tone="neutral"
                    icon={<EyeSlash size={12} color="currentColor" />}
                  >
                    {t('board.hidden')}
                  </Badge>
                )}
              </div>
              <DialogTitle className="break-words text-xl font-bold">
                {post.title}
              </DialogTitle>
              <p className="text-sm text-muted-foreground">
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

        <DialogBody className="custom-scroll py-4">
          {!post ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : (
            <div className="space-y-5">
              <BoardContent html={post.html ?? ''} />

              {post.attachmentsImageUrl?.length > 0 && (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {post.attachmentsImageUrl.map((u) => (
                    <li key={u}>
                      <button
                        type="button"
                        onClick={() => setImage(u)}
                        aria-label={t('boardx.openPicture', {
                          name: fileName(u)
                        })}
                        className="block w-full overflow-hidden rounded-lg border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={u}
                          alt=""
                          className="h-28 w-full object-cover transition-transform motion-safe:hover:scale-105"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {post.attachmentsFileUrl?.length > 0 && (
                <ul className="space-y-1.5">
                  {post.attachmentsFileUrl.map((u) => (
                    <li key={u}>
                      <a
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        className="flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-primary-text hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                      >
                        <DocumentDownload
                          size={16}
                          color="currentColor"
                          aria-hidden
                        />
                        <span className="truncate">{fileName(u)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              {post.mustRead && (
                <Banner
                  tone={post.acked ? 'success' : 'must'}
                  title={
                    post.acked ? t('board.must.done') : t('board.must.title')
                  }
                  action={
                    !post.acked && post.isActive ? (
                      <Button
                        type="button"
                        variant="must"
                        onClick={confirmRead}
                        loading={acking}
                      >
                        {t('board.must.confirm')}
                      </Button>
                    ) : undefined
                  }
                >
                  {post.acked ? t('board.must.doneHint') : t('board.must.hint')}
                </Banner>
              )}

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

              {/* comments, and for HR who has read it */}
              <Tabs
                value={tab}
                onValueChange={(v) => setTab(v as 'comments' | 'readers')}
              >
                <TabsList variant="underline" aria-label={t('board.comments')}>
                  <TabsTrigger value="comments">
                    <MessageText1 size={16} color="currentColor" aria-hidden />
                    {t('board.comments')}
                    <span className="tabular-nums text-muted-foreground">
                      ({comments.length})
                    </span>
                  </TabsTrigger>
                  {canManage && (
                    <TabsTrigger value="readers">
                      <Eye size={16} color="currentColor" aria-hidden />
                      {t('board.seenBy', {
                        n: post.readCount,
                        total: post.audience ?? employees
                      })}
                    </TabsTrigger>
                  )}
                </TabsList>
                <TabsContent value="comments" className="space-y-3">
                  {comments.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      {post.allowComments
                        ? t('board.noComments')
                        : t('board.commentsOff')}
                    </p>
                  )}
                  {comments.map((c) => (
                    <div key={c.id} className="group flex gap-3">
                      <span
                        aria-hidden
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-text"
                      >
                        {(c.name || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1 rounded-2xl bg-gray-50 px-3 py-2 dark:bg-white/5">
                        <div className="flex flex-wrap items-center gap-x-2">
                          <span className="text-sm font-semibold text-foreground">
                            {c.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {when(c.createdAt)}
                          </span>
                          {c.canDelete && (
                            // always visible on touch screens; on xl it appears on hover or focus
                            <IconButton
                              size="sm"
                              variant="danger"
                              label={t('board.deleteComment')}
                              onClick={() => remove(c)}
                              icon={<Trash size={16} color="currentColor" />}
                              className="-my-1 ml-auto opacity-100 transition-opacity focus-visible:opacity-100 xl:opacity-0 xl:group-focus-within:opacity-100 xl:group-hover:opacity-100"
                            />
                          )}
                        </div>
                        <p className="whitespace-pre-line break-words text-sm text-secondary-fg">
                          {c.content}
                        </p>
                      </div>
                    </div>
                  ))}
                </TabsContent>
                {canManage && (
                  <TabsContent value="readers">
                    <Readers
                      readers={readers}
                      when={when}
                      onRemind={
                        post.mustRead && post.isActive ? remind : undefined
                      }
                    />
                  </TabsContent>
                )}
              </Tabs>
            </div>
          )}
        </DialogBody>

        {post?.isActive && post.allowComments && tab === 'comments' && (
          <div className="flex shrink-0 items-end gap-2 border-t border-border px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-3">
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
              className="min-h-10 resize-none"
            />
            <Button
              type="button"
              size="icon"
              onClick={send}
              loading={sending}
              disabled={!draft.trim()}
              className="shrink-0"
              aria-label={t('board.send')}
            >
              {!sending && <Send2 size={18} color="currentColor" aria-hidden />}
            </Button>
          </div>
        )}
      </DialogContent>

      {/* a picture at full size */}
      <Dialog open={!!image} onOpenChange={(o) => !o && setImage(null)}>
        <DialogContent
          size="xl"
          className="bg-gray-900 p-2 pt-12"
          closeClassName="text-white hover:bg-white/10 hover:text-white"
        >
          <DialogTitle className="sr-only">
            {image ? fileName(image) : ''}
          </DialogTitle>
          {image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={fileName(image)}
              className="max-h-[78dvh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </Dialog>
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
      <div className="space-y-2">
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
      <h3 className="mb-2 text-sm font-semibold text-foreground">
        {title}{' '}
        <span className="tabular-nums text-muted-foreground">
          ({list.length})
        </span>
      </h3>
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('boardx.nobody')}</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((p) => (
            <li
              key={p.userId}
              className="flex flex-wrap items-center gap-x-2 text-sm"
            >
              <span className="font-medium text-foreground">{p.name}</span>
              {p.department && (
                <span className="text-xs text-muted-foreground">
                  {p.department}
                </span>
              )}
              {time && (
                <span className="ml-auto text-xs tabular-nums text-muted-foreground">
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
    <div className="space-y-5">
      {readers.mustRead && (
        <div className="space-y-3 rounded-2xl border border-rose-200 p-4 dark:border-rose-500/30">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-foreground">
              {t('board.must.confirmations', {
                n: readers.confirmed?.length ?? 0,
                total:
                  (readers.confirmed?.length ?? 0) +
                  (readers.notConfirmed?.length ?? 0)
              })}
            </p>
            {readers.remindedAt && (
              <span className="text-xs text-muted-foreground">
                {t('board.must.lastReminder', {
                  when: when(readers.remindedAt)
                })}
              </span>
            )}
            {onRemind && (readers.notConfirmed?.length ?? 0) > 0 && (
              <Button
                type="button"
                variant="must"
                size="sm"
                onClick={onRemind}
                className="ml-auto"
              >
                {t('board.must.remind', {
                  n: readers.notConfirmed?.length ?? 0
                })}
              </Button>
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
