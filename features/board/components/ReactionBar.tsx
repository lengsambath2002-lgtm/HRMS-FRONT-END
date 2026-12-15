'use client';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { EmojiHappy } from 'iconsax-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import {
  REACTIONS,
  reactionEmoji,
  toggleBoardReaction
} from '@/features/board/api/board';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/**
 * The reactions a post has (click one to add or take back yours) and a picker for the others.
 * Calls onChange with the post's new counts after each click.
 */
export default function ReactionBar({
  postId,
  reactions,
  mine,
  onChange,
  disabled
}: {
  postId: number;
  reactions: Record<string, number>;
  mine: string[];
  onChange: (reactions: Record<string, number>, mine: string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const toggle = async (type: string) => {
    if (busy || disabled) return;
    setBusy(true);
    try {
      const r = await toggleBoardReaction(postId, type);
      const p = r.data?.payload;
      if (p) onChange(p.reactions || {}, p.myReactions || []);
    } catch (e) {
      toast.error(errorMessage(e, t('board.reactFailed')));
    } finally {
      setBusy(false);
      setPickerOpen(false);
    }
  };

  const shown = REACTIONS.filter((r) => (reactions[r.type] || 0) > 0);

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      // clicks here must not open the post when the bar sits on a card
      onClick={(e) => e.stopPropagation()}
    >
      {shown.map((r) => {
        const on = mine.includes(r.type);
        return (
          <button
            key={r.type}
            type="button"
            onClick={() => toggle(r.type)}
            disabled={busy || disabled}
            aria-pressed={on}
            title={t(`board.reaction.${r.type}`)}
            className={`flex h-7 items-center gap-1 rounded-full border px-2 text-xs font-medium transition ${
              on
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/50 dark:bg-indigo-500/10 dark:text-indigo-300'
                : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-300 dark:hover:bg-gray-800'
            }`}
          >
            <span className="text-sm leading-none">{r.emoji}</span>
            {reactions[r.type]}
          </button>
        );
      })}
      {!disabled && (
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={t('board.addReaction')}
              title={t('board.addReaction')}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-gray-300 text-gray-500 hover:border-indigo-300 hover:text-indigo-600 dark:border-gray-600"
            >
              <EmojiHappy size={15} color="currentColor" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="flex w-auto gap-1 p-1.5" align="start">
            {REACTIONS.map((r) => (
              <button
                key={r.type}
                type="button"
                onClick={() => toggle(r.type)}
                disabled={busy}
                title={t(`board.reaction.${r.type}`)}
                aria-label={t(`board.reaction.${r.type}`)}
                className={`flex h-9 w-9 items-center justify-center rounded-lg text-xl transition hover:scale-110 hover:bg-gray-100 dark:hover:bg-gray-800 ${
                  mine.includes(r.type)
                    ? 'bg-indigo-50 dark:bg-indigo-500/10'
                    : ''
                }`}
              >
                {reactionEmoji(r.type)}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
