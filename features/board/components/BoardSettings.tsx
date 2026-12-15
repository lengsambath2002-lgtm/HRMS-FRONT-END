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
  Trash
} from 'iconsax-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">{t('boardSet.intro')}</p>
        <Button
          type="button"
          onClick={() => setEdit({ open: true, board: null })}
          className="h-9 gap-1.5 bg-indigo-600 hover:bg-indigo-700"
        >
          <Add size={18} color="currentColor" />
          {t('boardSet.add')}
        </Button>
      </div>

      {boards.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-gray-200 py-12 text-center dark:border-gray-800">
          <Notepad2 size={32} color="#9CA3AF" />
          <p className="text-sm text-gray-500">{t('boardSet.empty')}</p>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800">
          {boards.map((b, i) => (
            <li
              key={b.id}
              className={`flex flex-wrap items-center gap-3 px-4 py-3 ${
                b.active ? '' : 'bg-gray-50/70 dark:bg-gray-800/30'
              }`}
            >
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={t('boardSet.up')}
                  className="rounded p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-30"
                >
                  <ArrowUp2 size={14} color="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === boards.length - 1}
                  aria-label={t('boardSet.down')}
                  className="rounded p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-30"
                >
                  <ArrowDown2 size={14} color="currentColor" />
                </button>
              </div>
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ background: `${b.color}1A` }}
              >
                <Notepad2 size={18} color={b.color} variant="Bold" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-gray-900 dark:text-gray-100">
                  {b.name}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  <span>{t('boardSet.posts', { n: b.postCount ?? 0 })}</span>
                  {b.visibility === 'PRIVATE' ? (
                    <span className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                      <Lock size={12} color="currentColor" />
                      {t('boardSet.privateFor', {
                        who: [
                          ...(b.departments || []).map((d) => d.name),
                          ...(b.users || []).map((u) => u.name)
                        ]
                          .slice(0, 3)
                          .join(', '),
                        more: Math.max(
                          0,
                          (b.departments?.length || 0) +
                            (b.users?.length || 0) -
                            3
                        )
                          ? ` +${
                              (b.departments?.length || 0) +
                              (b.users?.length || 0) -
                              3
                            }`
                          : ''
                      })}
                    </span>
                  ) : (
                    <span>{t('boardSet.vis.PUBLIC')}</span>
                  )}
                  <span>
                    {b.whoCanPost === 'EVERYONE'
                      ? t('boardSet.everyonePosts')
                      : t('boardSet.hrPosts')}
                  </span>
                  {!b.allowComments && (
                    <span className="flex items-center gap-1">
                      <MessageText1 size={12} color="currentColor" />
                      {t('boardSet.commentsOff')}
                    </span>
                  )}
                  {!b.allowReactions && (
                    <span>{t('boardSet.reactionsOff')}</span>
                  )}
                  {b.description && (
                    <span className="max-w-xs truncate">{b.description}</span>
                  )}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <Switch
                  checked={b.active}
                  onCheckedChange={(v) => toggle(b, v)}
                  aria-label={t('boardSet.shown')}
                />
                {b.active ? t('boardSet.shown') : t('boardSet.hiddenState')}
              </label>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setEdit({ open: true, board: b })}
                  aria-label={t('boardSet.edit')}
                  title={t('boardSet.edit')}
                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-indigo-600 dark:hover:bg-gray-800"
                >
                  <Edit2 size={16} color="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={() => setRemoving(b)}
                  aria-label={t('boardSet.delete')}
                  title={t('boardSet.delete')}
                  className="rounded-lg p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                >
                  <Trash size={16} color="currentColor" />
                </button>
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

  useEffect(() => {
    if (!open) return;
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
    if (!f.name.trim()) return toast.error(t('boardSet.nameRequired'));
    if (
      f.visibility === 'PRIVATE' &&
      f.departmentIds.length + f.userIds.length === 0
    )
      return toast.error(t('boardSet.inviteNone'));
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
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start justify-between gap-4 py-2.5"
    >
      <span>
        <span className="block text-sm font-medium text-gray-800 dark:text-gray-200">
          {label}
        </span>
        <span className="block text-xs text-gray-500">{hint}</span>
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] flex-col p-0 sm:max-w-lg">
        <DialogHeader className="border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <DialogTitle className="text-lg font-bold">
            {board ? t('boardSet.editTitle') : t('boardSet.addTitle')}
          </DialogTitle>
        </DialogHeader>
        <form
          id="board-form"
          onSubmit={save}
          className="flex-1 space-y-4 overflow-y-auto px-6 py-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="bf-name">{t('boardSet.name')}</Label>
            <Input
              id="bf-name"
              value={f.name}
              maxLength={60}
              placeholder={t('boardSet.namePlaceholder')}
              onChange={(e) => set('name', e.target.value)}
              className="h-10 rounded-lg"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bf-desc">{t('boardSet.description')}</Label>
            <Textarea
              id="bf-desc"
              value={f.description || ''}
              maxLength={300}
              rows={2}
              onChange={(e) => set('description', e.target.value)}
              className="resize-none rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t('boardSet.color')}</Label>
            <div className="flex flex-wrap gap-2">
              {BOARD_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => set('color', c)}
                  aria-label={c}
                  aria-pressed={f.color === c}
                  className={`h-7 w-7 rounded-full ring-offset-2 transition dark:ring-offset-gray-900 ${
                    f.color === c ? 'ring-2 ring-gray-900 dark:ring-white' : ''
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>{t('boardSet.whoCanSee')}</Label>
            <div className="grid grid-cols-2 gap-2">
              {(['PUBLIC', 'PRIVATE'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => set('visibility', v)}
                  aria-pressed={f.visibility === v}
                  className={`rounded-xl border px-3 py-2 text-left text-sm ${
                    f.visibility === v
                      ? 'border-indigo-400 bg-indigo-50 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200'
                      : 'border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    {v === 'PRIVATE' ? (
                      <Lock size={14} color="currentColor" />
                    ) : (
                      <Global size={14} color="currentColor" />
                    )}
                    {t(`boardSet.vis.${v}`)}
                  </span>
                  <span className="block text-xs opacity-70">
                    {t(`boardSet.visHint.${v}`)}
                  </span>
                </button>
              ))}
            </div>
            {f.visibility === 'PRIVATE' && (
              <InvitePicker
                departmentIds={f.departmentIds}
                userIds={f.userIds}
                onChange={(departmentIds, userIds) =>
                  setF((x) => ({ ...x, departmentIds, userIds }))
                }
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label>{t('boardSet.whoCanPost')}</Label>
            <div className="grid grid-cols-2 gap-2">
              {(['MANAGERS', 'EVERYONE'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => set('whoCanPost', w)}
                  aria-pressed={f.whoCanPost === w}
                  className={`rounded-xl border px-3 py-2 text-left text-sm ${
                    f.whoCanPost === w
                      ? 'border-indigo-400 bg-indigo-50 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200'
                      : 'border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300'
                  }`}
                >
                  <span className="block font-medium">
                    {t(`boardSet.post.${w}`)}
                  </span>
                  <span className="block text-xs opacity-70">
                    {t(`boardSet.postHint.${w}`)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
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
        <DialogFooter className="border-t border-gray-100 px-6 py-4 dark:border-gray-800">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            {t('boardSet.cancel')}
          </Button>
          <Button
            type="submit"
            form="board-form"
            disabled={saving}
            className="bg-indigo-600 hover:bg-indigo-700"
          >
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t('boardSet.deleteTitle', { name: board?.name ?? '' })}
          </DialogTitle>
        </DialogHeader>
        {posts === 0 ? (
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {t('boardSet.deleteEmpty')}
          </p>
        ) : others.length === 0 ? (
          <p className="text-sm text-red-600">
            {t('boardSet.deleteLast', { n: posts })}
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {t('boardSet.deleteMove', { n: posts })}
            </p>
            <select
              value={moveTo}
              onChange={(e) => setMoveTo(Number(e.target.value))}
              aria-label={t('boardSet.moveTo')}
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
            >
              {others.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {t('boardSet.cancel')}
          </Button>
          <Button
            onClick={go}
            disabled={busy || (posts > 0 && others.length === 0)}
            className="bg-red-600 hover:bg-red-700"
          >
            {t('boardSet.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
