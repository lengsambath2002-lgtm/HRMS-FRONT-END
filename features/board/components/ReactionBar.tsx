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
    // relative z-10: on a post card the bar sits above the card's stretched "open" button
    <div className="relative z-10 flex flex-wrap items-center gap-1.5">
      {shown.map((r) => {
        const on = mine.includes(r.type);
        return (
          <button
            key={r.type}
            type="button"
            onClick={() => toggle(r.type)}
            disabled={busy || disabled}
            aria-pressed={on}
            aria-label={`${t(`board.reaction.${r.type}`)} ${reactions[r.type]}`}
            title={t(`board.reaction.${r.type}`)}
            className={`flex h-10 items-center gap-1 rounded-full border px-3 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 md:h-8 md:px-2.5 ${
              on
                ? 'border-primary/40 bg-primary-soft text-primary-text'
                : 'border-border bg-background text-secondary-fg hover:bg-gray-50 dark:hover:bg-white/5'
            }`}
          >
            <span aria-hidden className="text-sm">
              {r.emoji}
            </span>
            <span aria-hidden>{reactions[r.type]}</span>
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
              className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-input text-secondary-fg transition-colors hover:border-primary hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background md:h-8 md:w-8"
            >
              <EmojiHappy size={16} color="currentColor" aria-hidden />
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
                aria-pressed={mine.includes(r.type)}
                className={`flex h-10 w-10 items-center justify-center rounded-lg text-xl transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-transform motion-safe:hover:scale-110 dark:hover:bg-white/5 ${
                  mine.includes(r.type) ? 'bg-primary-soft' : ''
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
