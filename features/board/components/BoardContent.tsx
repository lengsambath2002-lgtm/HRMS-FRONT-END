'use client';

/** Styles for formatted post content, shared by the editor and the post view. */
export const CONTENT_CLASS =
  'break-words text-sm leading-relaxed text-foreground ' +
  '[&_p]:my-1 [&_h2]:mb-1 [&_h2]:mt-3 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:mt-2 [&_h3]:font-semibold ' +
  '[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 ' +
  '[&_a]:text-primary-text [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-secondary-fg ' +
  '[&_img]:my-2 [&_img]:inline-block [&_img]:max-h-[480px] [&_img]:max-w-full [&_img]:rounded-lg ' +
  '[&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_table]:text-left ' +
  '[&_td]:border [&_td]:border-input [&_td]:px-2 [&_td]:py-1 [&_td]:align-top ' +
  '[&_th]:border [&_th]:border-input [&_th]:bg-gray-50 [&_th]:px-2 [&_th]:py-1 [&_th]:font-semibold dark:[&_th]:bg-white/5';

/**
 * A post's content. `html` comes from the server, which cleans formatted posts (only safe tags and
 * attributes are kept) and escapes plain ones, so it is safe to show as HTML.
 */
export default function BoardContent({
  html,
  className = ''
}: {
  html: string;
  className?: string;
}) {
  return (
    <div
      className={`${CONTENT_CLASS} overflow-x-auto ${className}`}
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
