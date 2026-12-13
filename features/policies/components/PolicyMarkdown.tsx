'use client';
import React from 'react';

/**
 * A small, safe Markdown renderer for policy documents (no HTML is ever injected). Supports headings (# ## ###),
 * paragraphs, bullet and numbered lists, > notes, --- dividers, pipe tables, **bold**, *italic*, `code` and
 * [links](https://...).
 */

export type Heading = { id: string; level: number; text: string };

const slug = (s: string, used: Map<string, number>) => {
  const base =
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '') || 'section';
  const n = used.get(base) || 0;
  used.set(base, n + 1);
  return n ? `${base}-${n}` : base;
};

/** The document's headings, for a table of contents. */
export function headingsOf(md: string): Heading[] {
  const used = new Map<string, number>();
  return (md || '')
    .split('\n')
    .map((l) => /^(#{1,3})\s+(.+)$/.exec(l.trim()))
    .filter(Boolean)
    .map((m) => ({
      level: m![1].length,
      text: m![2].replace(/[*_`]/g, ''),
      id: slug(m![2].replace(/[*_`]/g, ''), used)
    }));
}

function inline(text: string, key = 'i'): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re =
    /(\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[2])
      out.push(
        <strong key={k} className="font-semibold text-gray-900 dark:text-white">
          {inline(m[2], k)}
        </strong>
      );
    else if (m[3] || m[4]) out.push(<em key={k}>{inline(m[3] || m[4], k)}</em>);
    else if (m[5])
      out.push(
        <code
          key={k}
          className="rounded bg-gray-100 px-1 py-0.5 text-[0.9em] dark:bg-gray-800"
        >
          {m[5]}
        </code>
      );
    else if (m[6]) {
      const safe = /^(https?:|mailto:|\/)/i.test(m[7]);
      out.push(
        safe ? (
          <a
            key={k}
            href={m[7]}
            target={m[7].startsWith('/') ? undefined : '_blank'}
            rel="noreferrer"
            className="text-indigo-600 underline underline-offset-2"
          >
            {m[6]}
          </a>
        ) : (
          m[6]
        )
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

export default function PolicyMarkdown({ source }: { source: string }) {
  const lines = (source || '').replace(/\r/g, '').split('\n');
  const used = new Map<string, number>();
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let k = 0;

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t) {
      i++;
      continue;
    }
    const h = /^(#{1,3})\s+(.+)$/.exec(t);
    if (h) {
      const level = h[1].length;
      const id = slug(h[2].replace(/[*_`]/g, ''), used);
      const cls =
        level === 1
          ? 'mt-8 mb-3 text-xl font-bold text-gray-900 dark:text-white'
          : level === 2
          ? 'mt-6 mb-2 text-lg font-semibold text-gray-900 dark:text-white'
          : 'mt-5 mb-2 text-base font-semibold text-gray-800 dark:text-gray-100';
      const Tag = `h${level + 1}` as unknown as keyof JSX.IntrinsicElements;
      blocks.push(
        <Tag key={k++} id={id} className={`${cls} scroll-mt-24`}>
          {inline(h[2])}
        </Tag>
      );
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(t)) {
      blocks.push(
        <hr key={k++} className="my-6 border-gray-200 dark:border-gray-700" />
      );
      i++;
      continue;
    }
    if (t.startsWith('>')) {
      const body: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>'))
        body.push(lines[i++].trim().replace(/^>\s?/, ''));
      blocks.push(
        <div
          key={k++}
          className="my-4 rounded-r-lg border-l-4 border-indigo-400 bg-indigo-50/60 px-4 py-3 text-gray-700 dark:bg-indigo-500/10 dark:text-gray-200"
        >
          {body.map((b, j) => (
            <p key={j}>{inline(b)}</p>
          ))}
        </div>
      );
      continue;
    }
    if (
      t.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|?\s*:?-{2,}/.test(lines[i + 1].trim())
    ) {
      const head = cells(t);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|'))
        rows.push(cells(lines[i++]));
      blocks.push(
        <div
          key={k++}
          className="my-4 overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700"
        >
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left dark:bg-gray-800">
              <tr>
                {head.map((c, j) => (
                  <th
                    key={j}
                    className="px-3 py-2 font-semibold text-gray-700 dark:text-gray-200"
                  >
                    {inline(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr
                  key={ri}
                  className="border-t border-gray-100 dark:border-gray-800"
                >
                  {head.map((_, j) => (
                    <td
                      key={j}
                      className="px-3 py-2 text-gray-700 dark:text-gray-300"
                    >
                      {inline(r[j] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    if (/^[-*]\s+/.test(t) || /^\d+[.)]\s+/.test(t)) {
      const ordered = /^\d+[.)]\s+/.test(t);
      const items: string[] = [];
      while (
        i < lines.length &&
        (ordered ? /^\d+[.)]\s+/ : /^[-*]\s+/).test(lines[i].trim())
      ) {
        items.push(
          lines[i++].trim().replace(ordered ? /^\d+[.)]\s+/ : /^[-*]\s+/, '')
        );
      }
      const L = ordered ? 'ol' : 'ul';
      blocks.push(
        <L
          key={k++}
          className={`my-3 space-y-1.5 pl-6 text-gray-700 dark:text-gray-300 ${
            ordered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {items.map((it, j) => (
            <li key={j}>{inline(it)}</li>
          ))}
        </L>
      );
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s|>|\||[-*]\s|\d+[.)]\s|-{3,}$)/.test(lines[i].trim())
    )
      para.push(lines[i++].trim());
    if (!para.length) {
      // a line that looks like the start of a block but is not one (e.g. a lone "|"): show it as text
      para.push(lines[i++].trim());
    }
    blocks.push(
      <p key={k++} className="my-3 leading-7 text-gray-700 dark:text-gray-300">
        {para.map((p, j) => (
          <React.Fragment key={j}>
            {j > 0 && <br />}
            {inline(p)}
          </React.Fragment>
        ))}
      </p>
    );
  }
  return <div className="text-[15px]">{blocks}</div>;
}
