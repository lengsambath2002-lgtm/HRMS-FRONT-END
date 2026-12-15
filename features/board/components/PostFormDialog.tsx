'use client';
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowRight, CloseCircle, Lock, Paperclip2 } from 'iconsax-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Board,
  BoardPost,
  createBoardPost,
  refreshBoardBadge,
  updateBoardPost
} from '@/features/board/api/board';
import RichEditor from '@/features/board/components/RichEditor';
import BoardContent from '@/features/board/components/BoardContent';
import BoardChip from '@/features/board/components/BoardChip';
import { buildFileUrl, deleteFile, uploadFiles } from '@/lib/api/files';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** The server's usual per-file limit (spring.servlet.multipart.max-file-size). */
const MAX_FILE = 10 * 1024 * 1024;

const fileName = (url: string) =>
  decodeURIComponent(url.split('/').pop() || '');

const sameHtml = (a: string, b: string) => {
  if (a === b) return true;
  const d = document.createElement('div');
  d.innerHTML = b;
  return a === d.innerHTML;
};

const isEmptyHtml = (html: string) => {
  if (/<(img|table)\b/i.test(html)) return false;
  const d = document.createElement('div');
  d.innerHTML = html;
  return !(d.textContent || '').trim();
};

/**
 * Write or change a post: board, title, a private question option, formatted content (pasting an Excel range
 * inserts a table), files, and for HR pin / must read / shown. Save a draft (only you see it), preview, or publish.
 * The board list holds only the boards I can post on.
 */
export default function PostFormDialog({
  open,
  post,
  boards,
  canManage,
  defaultBoardId,
  onOpenChange,
  onSaved
}: {
  open: boolean;
  /** null: a new post */
  post: BoardPost | null;
  boards: Board[];
  canManage: boolean;
  defaultBoardId?: number | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [boardId, setBoardId] = useState<number | ''>('');
  const [title, setTitle] = useState('');
  const [html, setHtml] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const [mustRead, setMustRead] = useState(false);
  const [notify, setNotify] = useState(true);
  const [kept, setKept] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState<'draft' | 'publish' | null>(null);
  const [preview, setPreview] = useState(false);
  const [drag, setDrag] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  /** something was typed or changed: closing asks first */
  const [touched, setTouched] = useState(false);
  // "Discard this post?" inside the form (a separate pop-up would open under it)
  const [asking, setAsking] = useState(false);
  /** pictures uploaded into the text while this form is open */
  const pictures = useRef<string[]>([]);

  /** Removes uploaded pictures that are not in the text (all of them when the post is not saved). */
  const dropPictures = (keptHtml: string | null) => {
    for (const f of pictures.current)
      if (keptHtml === null || !keptHtml.includes(buildFileUrl(f)))
        deleteFile(f).catch(() => undefined);
    pictures.current = [];
  };
  const fileRef = useRef<HTMLInputElement>(null);

  const isDraft = !post || post.isDraft;

  useEffect(() => {
    if (!open) return;
    const first =
      boards.find((b) => b.id === defaultBoardId)?.id ?? boards[0]?.id ?? '';
    setBoardId(post?.boardId ?? first);
    setTitle(post?.title ?? '');
    // plain posts from before are shown as formatted text (escaped, with line breaks)
    setHtml(post ? post.html || '' : '');
    setIsPrivate(post?.isPrivate ?? false);
    setIsActive(post?.isActive ?? true);
    setIsPinned(post?.isPinned ?? false);
    setMustRead(post?.mustRead ?? false);
    setNotify(true);
    setKept(
      post
        ? [
            ...(post.attachmentsImageUrl || []),
            ...(post.attachmentsFileUrl || [])
          ].map(fileName)
        : []
    );
    setFiles([]);
    setPreview(false);
    setTouched(false);
    setAsking(false);
    pictures.current = [];
    setResetKey((k) => k + 1);
  }, [open, post, boards, defaultBoardId]);

  // when editing, the post's own board stays choosable even if I could not post there now
  const choices =
    post?.boardId && !boards.some((b) => b.id === post.boardId)
      ? [
          {
            id: post.boardId,
            name: post.boardName || '',
            color: post.boardColor || ''
          } as Board,
          ...boards
        ]
      : boards;
  const board = choices.find((b) => b.id === boardId);

  const close = () => {
    if (saving) return;
    if (touched) return setAsking(true);
    discard();
  };

  const discard = () => {
    setAsking(false);
    dropPictures(null);
    onOpenChange(false);
  };

  const addFiles = (list: FileList | File[] | null) => {
    const all = Array.from(list || []);
    const big = all.filter((f) => f.size > MAX_FILE);
    if (big.length) toast.error(t('board.form.tooBig', { name: big[0].name }));
    setFiles((x) => [...x, ...all.filter((f) => f.size <= MAX_FILE)]);
    setTouched(true);
  };

  const save = async (asDraft: boolean) => {
    if (!boardId) return toast.error(t('board.form.chooseBoard'));
    if (!title.trim()) return toast.error(t('board.form.titleRequired'));
    if (!asDraft && isEmptyHtml(html))
      return toast.error(t('board.form.contentRequired'));
    setSaving(asDraft ? 'draft' : 'publish');
    try {
      const uploaded = files.length
        ? (await uploadFiles(files)).map((f) => f.filename)
        : [];
      const body = {
        boardId: Number(boardId),
        title: title.trim(),
        content: html,
        contentFormat: 'HTML' as const,
        attachments: [...kept, ...uploaded],
        isPrivate,
        isDraft: asDraft,
        ...(canManage ? { isActive, isPinned, mustRead } : {}),
        ...(!asDraft && isDraft ? { notify } : {})
      };
      const r = post
        ? await updateBoardPost(post.id, body)
        : await createBoardPost(body);
      const n = (r.data?.payload as any)?.notified ?? 0;
      toast.success(
        asDraft
          ? t('board.form.draftSaved')
          : n > 0
          ? t('board.form.publishedNotified', { n })
          : post && !post.isDraft
          ? t('board.form.saved')
          : t('board.form.posted')
      );
      dropPictures(html);
      refreshBoardBadge();
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, t('board.form.failed')));
    } finally {
      setSaving(null);
    }
  };

  const check = (
    checked: boolean,
    onChange: (v: boolean) => void,
    label: React.ReactNode,
    hint?: string
  ) => (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 accent-indigo-600"
      />
      <span>
        <span className="font-medium text-gray-800 dark:text-gray-200">
          {label}
        </span>
        {hint && <span className="block text-xs text-gray-500">{hint}</span>}
      </span>
    </label>
  );

  const row = (
    label: React.ReactNode,
    children: React.ReactNode,
    required?: boolean
  ) => (
    <div className="grid gap-1.5 sm:grid-cols-[110px_minmax(0,1fr)] sm:gap-4">
      <span className="pt-2.5 text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <DialogContent
        className="flex max-h-[94vh] flex-col gap-0 p-0 sm:max-w-4xl"
        onEscapeKeyDown={(e) => {
          // Escape in the link box closes only the link box; in the discard question, only the question
          const el = document.activeElement as HTMLElement | null;
          if (el?.closest('[data-link-box]')) e.preventDefault();
          else if (asking) {
            e.preventDefault();
            setAsking(false);
          }
        }}
      >
        {asking && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-black/30 p-4"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setAsking(false);
              }
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="discard-title"
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-900"
            >
              <p
                id="discard-title"
                className="text-base font-semibold text-gray-900 dark:text-white"
              >
                {t('board.form.discardTitle')}
              </p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                {t('board.form.discardConfirm')}
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  autoFocus
                  onClick={() => setAsking(false)}
                >
                  {t('board.form.keepWriting')}
                </Button>
                <Button type="button" variant="destructive" onClick={discard}>
                  {t('board.form.discard')}
                </Button>
              </div>
            </div>
          </div>
        )}
        <DialogHeader className="border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <DialogTitle className="text-xl font-bold">
            {preview
              ? t('board.form.previewTitle')
              : post && !post.isDraft
              ? t('board.form.editTitle')
              : t('board.form.newTitle')}
          </DialogTitle>
        </DialogHeader>

        {preview ? (
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <BoardChip name={board?.name} color={board?.color} />
              {isPrivate && (
                <span className="flex items-center gap-1 font-medium text-gray-500">
                  <Lock size={12} color="currentColor" />
                  {t('board.form.private')}
                </span>
              )}
              {mustRead && canManage && (
                <span className="rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700">
                  {t('board.must.chip')}
                </span>
              )}
              {isPinned && canManage && (
                <span className="font-medium text-amber-600">
                  📌 {t('board.pinned')}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-gray-900 dark:text-white">
              {title || '—'}
            </h2>
            <BoardContent html={html} className="mt-3" />
            {(kept.length > 0 || files.length > 0) && (
              <ul className="mt-4 flex flex-wrap gap-2 text-xs text-gray-600">
                {[...kept, ...files.map((f) => f.name)].map((n, i) => (
                  <li
                    key={`${n}-${i}`}
                    className="flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800"
                  >
                    <Paperclip2 size={12} color="currentColor" />
                    {n}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {row(
              t('board.form.board'),
              <select
                value={boardId}
                onChange={(e) => {
                  setBoardId(Number(e.target.value));
                  setTouched(true);
                }}
                aria-label={t('board.form.board')}
                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                {choices.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>,
              true
            )}
            {row(
              t('board.form.title'),
              <div className="space-y-3">
                <Input
                  value={title}
                  maxLength={200}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTouched(true);
                  }}
                  placeholder={t('board.form.titlePlaceholder')}
                  aria-label={t('board.form.title')}
                  className="h-11 rounded-xl"
                />
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 px-4 py-3 dark:border-gray-700">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => {
                      setIsPrivate(e.target.checked);
                      setTouched(true);
                    }}
                    className="mt-1 h-4 w-4 accent-indigo-600"
                  />
                  <span>
                    <span className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-100">
                      <Lock size={15} color="currentColor" />
                      {t('board.form.private')}
                    </span>
                    <span className="block text-sm text-gray-500">
                      {t('board.form.privateHint')}
                    </span>
                  </span>
                </label>
              </div>,
              true
            )}
            {row(
              t('board.form.content'),
              <RichEditor
                value={html}
                resetKey={resetKey}
                onChange={(h) => {
                  // the browser writes HTML its own way: compare it that way
                  if (sameHtml(h, html)) return;
                  setHtml(h);
                  setTouched(true);
                }}
                placeholder={t('board.form.contentPlaceholder')}
                onUploaded={(f) => {
                  pictures.current.push(f);
                  setTouched(true);
                }}
              />,
              true
            )}
            {row(
              '',
              <div className="space-y-4">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ')
                      fileRef.current?.click();
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    addFiles(e.dataTransfer.files);
                  }}
                  className={`flex cursor-pointer items-center gap-4 rounded-xl border border-dashed px-4 py-4 transition ${
                    drag
                      ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-500/10'
                      : 'border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-800">
                    <Paperclip2 size={20} color="#6B7280" />
                  </span>
                  <span>
                    <span className="block font-semibold text-gray-900 dark:text-gray-100">
                      {t('board.form.attach')}
                    </span>
                    <span className="block text-sm text-gray-500">
                      {t('board.form.attachHint')}
                    </span>
                  </span>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
                {(kept.length > 0 || files.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {kept.map((f) => (
                      <FileChip
                        key={f}
                        name={f}
                        onRemove={() => {
                          setKept((k) => k.filter((x) => x !== f));
                          setTouched(true);
                        }}
                        label={t('board.form.remove')}
                      />
                    ))}
                    {files.map((f, i) => (
                      <FileChip
                        key={`${f.name}-${i}`}
                        name={f.name}
                        onRemove={() =>
                          setFiles((x) => x.filter((_, j) => j !== i))
                        }
                        label={t('board.form.remove')}
                      />
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-x-6 gap-y-3">
                  {canManage &&
                    check(isPinned, setIsPinned, t('board.form.pinned'))}
                  {canManage &&
                    check(
                      mustRead,
                      setMustRead,
                      t('board.form.mustRead'),
                      t('board.form.mustReadHint')
                    )}
                  {canManage &&
                    !isDraft &&
                    check(isActive, setIsActive, t('board.form.shown'))}
                  {isDraft &&
                    !isPrivate &&
                    check(
                      notify,
                      setNotify,
                      t('board.form.notify'),
                      t('board.form.notifyHint')
                    )}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex-row flex-wrap justify-end gap-2 border-t border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="outline"
            onClick={close}
            disabled={!!saving}
            className="flex-1 sm:flex-none"
          >
            {t('board.form.cancel')}
          </Button>
          {isDraft && (
            <Button
              type="button"
              variant="outline"
              onClick={() => save(true)}
              disabled={!!saving}
              className="flex-1 sm:flex-none"
            >
              {saving === 'draft'
                ? t('board.form.saving')
                : t('board.form.saveDraft')}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => setPreview((p) => !p)}
            disabled={!!saving}
            className="flex-1 sm:flex-none"
          >
            {preview ? t('board.form.backToEdit') : t('board.form.preview')}
          </Button>
          <Button
            type="button"
            onClick={() => save(false)}
            disabled={!!saving}
            className="w-full gap-1.5 bg-indigo-600 hover:bg-indigo-700 sm:w-auto"
          >
            <ArrowRight size={16} color="currentColor" />
            {saving === 'publish'
              ? t('board.form.saving')
              : isDraft
              ? t('board.form.publish')
              : t('board.form.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FileChip({
  name,
  onRemove,
  label
}: {
  name: string;
  onRemove: () => void;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
      <Paperclip2 size={12} color="currentColor" />
      <span className="max-w-[12rem] truncate">{name}</span>
      <button type="button" aria-label={label} onClick={onRemove}>
        <CloseCircle size={14} color="currentColor" />
      </button>
    </span>
  );
}
