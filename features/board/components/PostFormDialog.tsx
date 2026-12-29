'use client';
import { Fragment, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  Bookmark,
  CloseCircle,
  Danger,
  Lock,
  Paperclip2
} from 'iconsax-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { FormField, Fieldset } from '@/components/ui/form-field';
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
  // "Discard this post?": a nested AlertDialog on top of the form
  const [asking, setAsking] = useState(false);
  // inline errors, shown after Save draft / Publish is pressed
  const [errors, setErrors] = useState<{
    board?: string;
    title?: string;
    content?: string;
  }>({});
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
    setErrors({});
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
    const next: typeof errors = {};
    if (!boardId) next.board = t('board.form.chooseBoard');
    if (!title.trim()) next.title = t('board.form.titleRequired');
    if (!asDraft && isEmptyHtml(html))
      next.content = t('board.form.contentRequired');
    setErrors(next);
    if (next.board || next.title || next.content) {
      // back to the form (not the preview) and to the first field to fix
      setPreview(false);
      const first = next.board
        ? 'pf-board'
        : next.title
        ? 'pf-title'
        : 'pf-content';
      setTimeout(() => {
        const el = document.getElementById(first);
        (el?.querySelector('[contenteditable]') as HTMLElement | null)?.focus();
        if (first !== 'pf-content') el?.focus();
      }, 0);
      return;
    }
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
    <label className="flex min-h-10 cursor-pointer items-start gap-3 rounded-lg py-1.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
      />
      <span className="min-w-0">
        <span className="font-medium text-foreground">{label}</span>
        {hint && (
          <span className="block text-xs text-muted-foreground">{hint}</span>
        )}
      </span>
    </label>
  );

  const options = [
    canManage && check(isPinned, setIsPinned, t('board.form.pinned')),
    canManage &&
      check(
        mustRead,
        setMustRead,
        t('board.form.mustRead'),
        t('board.form.mustReadHint')
      ),
    canManage &&
      !isDraft &&
      check(isActive, setIsActive, t('board.form.shown')),
    isDraft &&
      !isPrivate &&
      check(
        notify,
        setNotify,
        t('board.form.notify'),
        t('board.form.notifyHint')
      )
  ].filter(Boolean);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <DialogContent
        size="xl"
        onEscapeKeyDown={(e) => {
          // Escape in the link box closes only the link box
          const el = document.activeElement as HTMLElement | null;
          if (el?.closest('[data-link-box]')) e.preventDefault();
        }}
      >
        <DialogHeader className="border-b border-border pb-4">
          <DialogTitle className="text-xl font-bold">
            {preview
              ? t('board.form.previewTitle')
              : post && !post.isDraft
              ? t('board.form.editTitle')
              : t('board.form.newTitle')}
          </DialogTitle>
        </DialogHeader>

        {preview ? (
          <DialogBody className="py-5">
            <div className="flex flex-wrap items-center gap-2">
              <BoardChip name={board?.name} color={board?.color} />
              {isPrivate && (
                <Badge
                  tone="neutral"
                  icon={<Lock size={12} color="currentColor" />}
                >
                  {t('board.form.private')}
                </Badge>
              )}
              {mustRead && canManage && (
                <Badge tone="must">{t('board.must.chip')}</Badge>
              )}
              {isPinned && canManage && (
                <Badge
                  tone="warning"
                  icon={
                    <Bookmark size={12} color="currentColor" variant="Bold" />
                  }
                >
                  {t('board.pinned')}
                </Badge>
              )}
            </div>
            <h2 className="mt-3 break-words text-xl font-bold text-foreground">
              {title || '—'}
            </h2>
            <BoardContent html={html} className="mt-3" />
            {(kept.length > 0 || files.length > 0) && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {[...kept, ...files.map((f) => f.name)].map((n, i) => (
                  <li key={`${n}-${i}`}>
                    <Badge
                      tone="neutral"
                      icon={<Paperclip2 size={12} color="currentColor" />}
                    >
                      {n}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </DialogBody>
        ) : (
          <DialogBody className="space-y-5 py-5">
            <FormField
              label={t('board.form.board')}
              required
              error={errors.board}
              id="pf-board"
            >
              <NativeSelect
                value={boardId}
                onChange={(e) => {
                  setBoardId(Number(e.target.value));
                  setTouched(true);
                  setErrors((x) => ({ ...x, board: undefined }));
                }}
                aria-label={t('board.form.board')}
              >
                {choices.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              label={t('board.form.title')}
              required
              error={errors.title}
              id="pf-title"
            >
              <Input
                value={title}
                maxLength={200}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTouched(true);
                  if (e.target.value.trim())
                    setErrors((x) => ({ ...x, title: undefined }));
                }}
                placeholder={t('board.form.titlePlaceholder')}
              />
            </FormField>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background ${
                isPrivate
                  ? 'border-primary bg-primary-soft'
                  : 'border-input hover:bg-gray-50 dark:hover:bg-white/5'
              }`}
            >
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => {
                  setIsPrivate(e.target.checked);
                  setTouched(true);
                }}
                className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-primary"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Lock size={16} color="currentColor" aria-hidden />
                  {t('board.form.private')}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {t('board.form.privateHint')}
                </span>
              </span>
            </label>
            <div className="space-y-1.5">
              <p
                id="pf-content-label"
                className="text-sm font-medium text-secondary-fg"
              >
                {t('board.form.content')}
                <span
                  aria-hidden
                  className="ml-0.5 text-red-600 dark:text-red-400"
                >
                  *
                </span>
              </p>
              <div id="pf-content">
                <RichEditor
                  value={html}
                  resetKey={resetKey}
                  onChange={(h) => {
                    // the browser writes HTML its own way: compare it that way
                    if (sameHtml(h, html)) return;
                    setHtml(h);
                    setTouched(true);
                    if (!isEmptyHtml(h))
                      setErrors((x) => ({ ...x, content: undefined }));
                  }}
                  placeholder={t('board.form.contentPlaceholder')}
                  onUploaded={(f) => {
                    pictures.current.push(f);
                    setTouched(true);
                  }}
                />
              </div>
              {errors.content && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-medium text-danger-text"
                >
                  <Danger size={14} color="currentColor" aria-hidden />
                  {errors.content}
                </p>
              )}
            </div>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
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
                className={`flex w-full items-center gap-4 rounded-2xl border border-dashed px-4 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                  drag
                    ? 'border-primary bg-primary-soft'
                    : 'border-input hover:bg-gray-50 dark:hover:bg-white/5'
                }`}
              >
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-secondary-fg dark:bg-white/10"
                >
                  <Paperclip2 size={20} color="currentColor" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-foreground">
                    {t('board.form.attach')}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t('board.form.attachHint')}
                  </span>
                </span>
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              {(kept.length > 0 || files.length > 0) && (
                <ul className="flex flex-wrap gap-2">
                  {kept.map((f) => (
                    <FileChip
                      key={f}
                      name={f}
                      onRemove={() => {
                        setKept((k) => k.filter((x) => x !== f));
                        setTouched(true);
                      }}
                      label={t('boardx.removeName', { name: f })}
                    />
                  ))}
                  {files.map((f, i) => (
                    <FileChip
                      key={`${f.name}-${i}`}
                      name={f.name}
                      onRemove={() =>
                        setFiles((x) => x.filter((_, j) => j !== i))
                      }
                      label={t('boardx.removeName', { name: f.name })}
                    />
                  ))}
                </ul>
              )}
            </div>
            {options.length > 0 && (
              <Fieldset legend={t('boardx.options')}>
                <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  {options.map((o, i) => (
                    <Fragment key={i}>{o}</Fragment>
                  ))}
                </div>
              </Fieldset>
            )}
          </DialogBody>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={close}
            disabled={!!saving}
          >
            {t('board.form.cancel')}
          </Button>
          {isDraft && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => save(true)}
              disabled={!!saving && saving !== 'draft'}
              loading={saving === 'draft'}
            >
              {saving === 'draft'
                ? t('board.form.saving')
                : t('board.form.saveDraft')}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={() => setPreview((p) => !p)}
            disabled={!!saving}
          >
            {preview ? t('board.form.backToEdit') : t('board.form.preview')}
          </Button>
          <Button
            type="button"
            onClick={() => save(false)}
            disabled={!!saving && saving !== 'publish'}
            loading={saving === 'publish'}
          >
            {saving !== 'publish' && (
              <ArrowRight size={16} color="currentColor" aria-hidden />
            )}
            {saving === 'publish'
              ? t('board.form.saving')
              : isDraft
              ? t('board.form.publish')
              : t('board.form.save')}
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* "Discard this post?" on top of the form; Keep writing has focus, so Enter is safe */}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('board.form.discardTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('board.form.discardConfirm')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus>
              {t('board.form.keepWriting')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={discard}>
              {t('board.form.discard')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
    <li className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-background py-0.5 pl-3 pr-0.5 text-xs font-medium text-secondary-fg">
      <Paperclip2 size={12} color="currentColor" aria-hidden />
      <span className="max-w-[12rem] truncate">{name}</span>
      <button
        type="button"
        aria-label={label}
        onClick={onRemove}
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-full after:absolute after:-inset-1 after:content-[''] hover:bg-gray-100 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10"
      >
        <CloseCircle size={16} color="currentColor" aria-hidden />
      </button>
    </li>
  );
}
