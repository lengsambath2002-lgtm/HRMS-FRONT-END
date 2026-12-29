'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Add,
  ArrowDown2,
  ArrowUp2,
  Edit2,
  Global,
  Lock,
  MessageText1,
  Notepad2,
  Danger,
  TickCircle,
  Trash
} from 'iconsax-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/select';
import { FormField, Fieldset } from '@/components/ui/form-field';
import { EmptyState } from '@/components/ui/empty-state';
import { PanelSkeleton } from '@/components/ui/skeletons';
import {
  BOARD_COLORS,
  Board,
  BoardInput,
  createBoard,
  deleteBoard,
  listBoards,
  orderBoards,
  updateBoard
} from '@/features/board/api/board';
import { errorMessage } from '@/features/employees/api/management';
import InvitePicker from '@/features/board/components/InvitePicker';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Names for BOARD_COLORS, in the same order (boardSet.colorName.*): swatches announce a name, not a hex code. */
const COLOR_NAMES = [
  'blue',
  'indigo',
  'cyan',
  'green',
  'lime',
  'orange',
  'red',
  'pink',
  'violet',
  'slate'
] as const;

/**
 * Radio cards: a labelled group of 2+ choices, each with a title and a one-line hint. Real radio
 * inputs (arrow keys move between them); the selected card is primary-soft with a bold title.
 */
function RadioCards<V extends string>({
  name,
  legend,
  value,
  options,
  onChange
}: {
  name: string;
  legend: string;
  value: V;
  options: { value: V; title: string; hint: string; icon?: React.ReactNode }[];
  onChange: (v: V) => void;
}) {
  return (
    <Fieldset legend={legend}>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const on = value === o.value;
          return (
            <label
              key={o.value}
              className={`flex min-h-10 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background ${
                on
                  ? 'border-primary bg-primary-soft text-primary-text'
                  : 'border-input text-foreground hover:bg-gray-50 dark:hover:bg-white/5'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={on}
                onChange={() => onChange(o.value)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0">
                <span
                  className={`flex items-center gap-1.5 ${
                    on ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {o.icon}
                  {o.title}
                </span>
                <span
                  className={`block text-xs ${
                    on ? 'text-primary-text' : 'text-muted-foreground'
                  }`}
                >
                  {o.hint}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </Fieldset>
  );
}

const EMPTY: Required<BoardInput> = {
  name: '',
  description: '',
  color: BOARD_COLORS[0],
  active: true,
  visibility: 'PUBLIC',
  departmentIds: [],
  userIds: [],
  whoCanPost: 'MANAGERS',
  allowComments: true,
  allowReactions: true
};

/**
 * "Manage boards" on the Board page: the company's boards. HR adds, edits, orders and deletes them and sets, per board, whether
 * employees see it, who can post, and whether comments and reactions are on. There are no built-in boards.
 */
export default function BoardSettings({
  onChanged
}: {
  /** after any change, so the Board page reloads */
  onChanged?: () => void;
}) {
  const { t } = useI18n();
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<{ open: boolean; board: Board | null }>({
    open: false,
    board: null
  });
  const [removing, setRemoving] = useState<Board | null>(null);

  const load = useCallback(async () => {
    try {
      setBoards((await listBoards()).data?.payload || []);
    } catch (e) {
      toast.error(errorMessage(e, t('boardSet.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);
  const changed = useCallback(() => {
    load();
    onChanged?.();
  }, [load, onChanged]);

  useEffect(() => {
    load();
  }, [load]);

  const move = async (i: number, by: -1 | 1) => {
    const list = [...boards];
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setBoards(list);
    try {
      setBoards(
        (await orderBoards(list.map((b) => b.id))).data?.payload || list
      );
    } catch (e) {
      toast.error(errorMessage(e, t('boardSet.saveFailed')));
      load();
    }
  };

  const toggle = async (b: Board, active: boolean) => {
    setBoards((l) => l.map((x) => (x.id === b.id ? { ...x, active } : x)));
    try {
      await updateBoard(b.id, { active });
      onChanged?.();
    } catch (e) {
      toast.error(errorMessage(e, t('boardSet.saveFailed')));
      load();
    }
  };

  if (loading) return <PanelSkeleton rows={4} />;

  const privateWho = (b: Board) => {
    const names = [
      ...(b.departments || []).map((d) => d.name),
      ...(b.users || []).map((u) => u.name)
    ];
    const extra = names.length - 3;
    return t('boardSet.privateFor', {
      who: names.slice(0, 3).join(', '),
      more: extra > 0 ? ` +${extra}` : ''
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {t('boardSet.intro')}
        </p>
        <Button
          type="button"
          onClick={() => setEdit({ open: true, board: null })}
        >
          <Add size={18} color="currentColor" aria-hidden />
          {t('boardSet.add')}
        </Button>
      </div>

      {boards.length === 0 ? (
        <EmptyState
          icon={<Notepad2 size={36} color="currentColor" />}
          title={t('boardSet.empty')}
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
          {boards.map((b, i) => (
            <li
              key={b.id}
              className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4 ${
                b.active ? '' : 'bg-gray-50 dark:bg-white/5'
              }`}
            >
              <div className="flex flex-col">
                <IconButton
                  size="sm"
                  label={`${t('boardSet.up')}: ${b.name}`}
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  icon={<ArrowUp2 size={16} color="currentColor" />}
                />
                <IconButton
                  size="sm"
                  label={`${t('boardSet.down')}: ${b.name}`}
                  onClick={() => move(i, 1)}
                  disabled={i === boards.length - 1}
                  icon={<ArrowDown2 size={16} color="currentColor" />}
                />
              </div>
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                style={{ background: `${b.color}1F` }}
              >
                <Notepad2 size={20} color={b.color} variant="Bold" />
              </span>
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-medium text-foreground">
                  {b.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {t('boardSet.posts', { n: b.postCount ?? 0 })}
                  </span>
                  {b.visibility === 'PRIVATE' ? (
                    <Badge
                      tone="warning"
                      icon={<Lock size={12} color="currentColor" />}
                    >
                      {privateWho(b)}
                    </Badge>
                  ) : (
                    <Badge
                      tone="neutral"
                      icon={<Global size={12} color="currentColor" />}
                    >
                      {t('boardSet.vis.PUBLIC')}
                    </Badge>
                  )}
                  <Badge tone="neutral">
                    {b.whoCanPost === 'EVERYONE'
                      ? t('boardSet.everyonePosts')
                      : t('boardSet.hrPosts')}
                  </Badge>
                  {!b.allowComments && (
                    <Badge
                      tone="neutral"
                      icon={<MessageText1 size={12} color="currentColor" />}
                    >
                      {t('boardSet.commentsOff')}
                    </Badge>
                  )}
                  {!b.allowReactions && (
                    <Badge tone="neutral">{t('boardSet.reactionsOff')}</Badge>
                  )}
                </div>
                {b.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {b.description}
                  </p>
                )}
              </div>
              <div className="ml-auto flex items-center gap-1">
                <label className="flex min-h-10 cursor-pointer items-center gap-2 pr-1 text-xs font-medium text-secondary-fg">
                  <Switch
                    checked={b.active}
                    onCheckedChange={(v) => toggle(b, v)}
                    aria-label={`${t('boardSet.shown')}: ${b.name}`}
                  />
                  {b.active ? t('boardSet.shown') : t('boardSet.hiddenState')}
                </label>
                <IconButton
                  label={`${t('boardSet.edit')}: ${b.name}`}
                  onClick={() => setEdit({ open: true, board: b })}
                  icon={<Edit2 size={18} color="currentColor" />}
                />
                <IconButton
                  variant="danger"
                  label={`${t('boardSet.delete')}: ${b.name}`}
                  onClick={() => setRemoving(b)}
                  icon={<Trash size={18} color="currentColor" />}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <BoardDialog
        open={edit.open}
        board={edit.board}
        onOpenChange={(open) => setEdit((e) => ({ ...e, open }))}
        onSaved={changed}
      />
      <DeleteDialog
        board={removing}
        boards={boards}
        onClose={() => setRemoving(null)}
        onDeleted={changed}
      />
    </div>
  );
}

export function BoardDialog({
  open,
  board,
  onOpenChange,
  onSaved
}: {
  open: boolean;
  board: Board | null;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [f, setF] = useState<Required<BoardInput>>(EMPTY);
  const [saving, setSaving] = useState(false);
  // inline errors, shown after Save is pressed
  const [errors, setErrors] = useState<{ name?: string; invite?: string }>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF(
      board
        ? {
            name: board.name,
            description: board.description || '',
            color: board.color,
            active: board.active,
            visibility: board.visibility || 'PUBLIC',
            departmentIds: (board.departments || []).map((d) => d.id),
            userIds: (board.users || []).map((u) => u.id),
            whoCanPost: board.whoCanPost,
            allowComments: board.allowComments,
            allowReactions: board.allowReactions
          }
        : EMPTY
    );
    // the Board page's list has no invitations; read them
    if (board && board.visibility === 'PRIVATE' && !board.departments) {
      listBoards()
        .then((r) => {
          const full = r.data?.payload?.find((b) => b.id === board.id);
          if (full)
            setF((x) => ({
              ...x,
              departmentIds: (full.departments || []).map((d) => d.id),
              userIds: (full.users || []).map((u) => u.id)
            }));
        })
        .catch(() => {});
    }
  }, [open, board]);

  const set = <K extends keyof BoardInput>(k: K, v: Required<BoardInput>[K]) =>
    setF((x) => ({ ...x, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: { name?: string; invite?: string } = {};
    if (!f.name.trim()) next.name = t('boardSet.nameRequired');
    if (
      f.visibility === 'PRIVATE' &&
      f.departmentIds.length + f.userIds.length === 0
    )
      next.invite = t('boardSet.inviteNone');
    setErrors(next);
    if (next.name) {
      document.getElementById('bf-name')?.focus();
      return;
    }
    if (next.invite) return;
    setSaving(true);
    try {
      const body = {
        ...f,
        name: f.name.trim(),
        description: f.description?.trim()
      };
      if (board) await updateBoard(board.id, body);
      else await createBoard(body);
      toast.success(t(board ? 'boardSet.saved' : 'boardSet.added'));
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, t('boardSet.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const row = (
    id: string,
    label: string,
    hint: string,
    checked: boolean,
    onChange: (v: boolean) => void
  ) => (
    <div className="flex min-h-12 items-start justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium text-foreground">
          {label}
        </span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        className="mt-0.5 shrink-0"
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>
            {board ? t('boardSet.editTitle') : t('boardSet.addTitle')}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <form
            id="board-form"
            noValidate
            onSubmit={save}
            className="space-y-5 py-2"
          >
            <FormField
              label={t('boardSet.name')}
              required
              error={errors.name}
              id="bf-name"
            >
              <Input
                value={f.name}
                maxLength={60}
                placeholder={t('boardSet.namePlaceholder')}
                onChange={(e) => {
                  set('name', e.target.value);
                  if (errors.name && e.target.value.trim())
                    setErrors((x) => ({ ...x, name: undefined }));
                }}
              />
            </FormField>
            <FormField label={t('boardSet.description')} id="bf-desc">
              <Textarea
                value={f.description || ''}
                maxLength={300}
                rows={2}
                onChange={(e) => set('description', e.target.value)}
                className="resize-none"
              />
            </FormField>
            <Fieldset legend={t('boardSet.color')}>
              <div className="flex flex-wrap gap-1">
                {BOARD_COLORS.map((c, i) => {
                  const on = f.color === c;
                  const name = t(
                    `boardSet.colorName.${COLOR_NAMES[i] ?? 'blue'}`
                  );
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => set('color', c)}
                      aria-label={name}
                      aria-pressed={on}
                      title={name}
                      className="flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        aria-hidden
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-background ${
                          on ? 'ring-2 ring-foreground' : ''
                        }`}
                        style={{ background: c }}
                      >
                        {on && (
                          <TickCircle
                            size={16}
                            color="currentColor"
                            variant="Bold"
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Fieldset>
            <div className="space-y-3">
              <RadioCards
                name="bf-visibility"
                legend={t('boardSet.whoCanSee')}
                value={f.visibility}
                onChange={(v) => {
                  set('visibility', v);
                  if (v === 'PUBLIC')
                    setErrors((x) => ({ ...x, invite: undefined }));
                }}
                options={(['PUBLIC', 'PRIVATE'] as const).map((v) => ({
                  value: v,
                  title: t(`boardSet.vis.${v}`),
                  hint: t(`boardSet.visHint.${v}`),
                  icon:
                    v === 'PRIVATE' ? (
                      <Lock size={14} color="currentColor" aria-hidden />
                    ) : (
                      <Global size={14} color="currentColor" aria-hidden />
                    )
                }))}
              />
              {f.visibility === 'PRIVATE' && (
                <>
                  <InvitePicker
                    departmentIds={f.departmentIds}
                    userIds={f.userIds}
                    onChange={(departmentIds, userIds) => {
                      setF((x) => ({ ...x, departmentIds, userIds }));
                      if (departmentIds.length + userIds.length > 0)
                        setErrors((x) => ({ ...x, invite: undefined }));
                    }}
                  />
                  {errors.invite && (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 text-xs font-medium text-danger-text"
                    >
                      <Danger size={14} color="currentColor" aria-hidden />
                      {errors.invite}
                    </p>
                  )}
                </>
              )}
            </div>
            <RadioCards
              name="bf-post"
              legend={t('boardSet.whoCanPost')}
              value={f.whoCanPost}
              onChange={(w) => set('whoCanPost', w)}
              options={(['MANAGERS', 'EVERYONE'] as const).map((w) => ({
                value: w,
                title: t(`boardSet.post.${w}`),
                hint: t(`boardSet.postHint.${w}`)
              }))}
            />
            <div className="divide-y divide-border border-t border-border">
              {row(
                'bf-active',
                t('boardSet.shown'),
                t('boardSet.shownHint'),
                f.active,
                (v) => set('active', v)
              )}
              {row(
                'bf-comments',
                t('boardSet.comments'),
                t('boardSet.commentsHint'),
                f.allowComments,
                (v) => set('allowComments', v)
              )}
              {row(
                'bf-reactions',
                t('boardSet.reactions'),
                t('boardSet.reactionsHint'),
                f.allowReactions,
                (v) => set('allowReactions', v)
              )}
            </div>
          </form>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            {t('boardSet.cancel')}
          </Button>
          <Button type="submit" form="board-form" loading={saving}>
            {board ? t('boardSet.save') : t('boardSet.add')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Delete a board; if it has posts, they move to another board first. */
function DeleteDialog({
  board,
  boards,
  onClose,
  onDeleted
}: {
  board: Board | null;
  boards: Board[];
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t } = useI18n();
  const others = boards.filter((b) => b.id !== board?.id);
  const [moveTo, setMoveTo] = useState<number | ''>('');
  const [busy, setBusy] = useState(false);
  const posts = board?.postCount ?? 0;

  useEffect(() => {
    if (board) setMoveTo(others[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  const go = async () => {
    if (!board) return;
    setBusy(true);
    try {
      await deleteBoard(
        board.id,
        posts ? Number(moveTo) || undefined : undefined
      );
      toast.success(t('boardSet.deleted'));
      onClose();
      onDeleted();
    } catch (e) {
      toast.error(errorMessage(e, t('boardSet.deleteFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!board} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>
            {t('boardSet.deleteTitle', { name: board?.name ?? '' })}
          </DialogTitle>
          {posts === 0 && (
            <DialogDescription>{t('boardSet.deleteEmpty')}</DialogDescription>
          )}
        </DialogHeader>
        {posts > 0 && (
          <DialogBody className="pb-4">
            {others.length === 0 ? (
              <p
                role="alert"
                className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text"
              >
                {t('boardSet.deleteLast', { n: posts })}
              </p>
            ) : (
              <FormField label={t('boardSet.deleteMove', { n: posts })}>
                <NativeSelect
                  value={moveTo}
                  onChange={(e) => setMoveTo(Number(e.target.value))}
                  aria-label={t('boardSet.moveTo')}
                >
                  {others.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            )}
          </DialogBody>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t('boardSet.cancel')}
          </Button>
          <Button
            variant="danger"
            onClick={go}
            loading={busy}
            disabled={posts > 0 && others.length === 0}
          >
            {t('boardSet.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
