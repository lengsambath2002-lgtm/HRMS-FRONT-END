'use client';
import { BOARD_COLORS } from '@/features/board/api/board';

/**
 * A post's board as a small chip: the board's own colour as the dot and a light tint, with the
 * name in readable gray text (a board colour as text could fail contrast). 12px, rounded-full.
 */
export default function BoardChip({
  name,
  color
}: {
  name?: string | null;
  color?: string | null;
}) {
  if (!name) return null;
  const c = color || BOARD_COLORS[0];
  return (
    <span
      className="inline-flex max-w-[14rem] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium text-foreground"
      style={{ background: `${c}1F` }}
    >
      <span
        aria-hidden
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: c }}
      />
      <span className="truncate">{name}</span>
    </span>
  );
}
