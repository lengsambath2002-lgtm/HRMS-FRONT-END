'use client';

/** A post's board as a small coloured label. */
export default function BoardChip({
  name,
  color
}: {
  name?: string | null;
  color?: string | null;
}) {
  if (!name) return null;
  const c = color || '#596AF4';
  return (
    <span
      className="inline-flex max-w-[12rem] shrink-0 items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
      style={{ background: `${c}1A`, color: c }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {name}
    </span>
  );
}
