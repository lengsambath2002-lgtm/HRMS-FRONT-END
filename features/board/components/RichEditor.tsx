'use client';
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Gallery, Grid2, Link1 } from 'iconsax-react';
import { uploadFiles, buildFileUrl } from '@/lib/api/files';
import { CONTENT_CLASS } from '@/features/board/components/BoardContent';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const KEEP = new Set([
  'P',
  'BR',
  'DIV',
  'SPAN',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'H2',
  'H3',
  'A',
  'IMG',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'TH',
  'TD',
  'CAPTION'
]);
const DROP = new Set([
  'SCRIPT',
  'STYLE',
  'META',
  'LINK',
  'TITLE',
  'HEAD',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'SVG'
]);
const MAX_IMAGE = 10 * 1024 * 1024;

/**
 * Pasted HTML (e.g. from Excel, Word or a web page) reduced to what the editor makes: Excel tables stay tables,
 * colours, fonts and classes go. The server cleans it again on save.
 */
function cleanPaste(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE)
      return (node.textContent || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    if (DROP.has(el.tagName)) return '';
    const inner = Array.from(el.childNodes).map(walk).join('');
    if (!KEEP.has(el.tagName)) return inner;
    const tag = el.tagName.toLowerCase();
    const attrs: string[] = [];
    const align = el.style?.textAlign;
    if (align && ['left', 'center', 'right', 'justify'].includes(align))
      attrs.push(`style="text-align:${align}"`);
    if (tag === 'a') {
      const href = el.getAttribute('href') || '';
      if (/^(https?:|mailto:)/i.test(href))
        attrs.push(`href="${href.replace(/"/g, '&quot;')}" target="_blank"`);
    }
    if (tag === 'img') {
      const src = el.getAttribute('src') || '';
      return /^(https?:\/\/|\/)/i.test(src)
        ? `<img src="${src.replace(/"/g, '&quot;')}" alt="">`
        : '';
    }
    for (const a of ['colspan', 'rowspan']) {
      const v = el.getAttribute(a);
      if (v && /^\d{1,3}$/.test(v)) attrs.push(`${a}="${v}"`);
    }
    if (tag === 'br') return '<br>';
    return `<${tag}${
      attrs.length ? ' ' + attrs.join(' ') : ''
    }>${inner}</${tag}>`;
  };
  return walk(doc.body);
}

type Cmd = {
  key: string;
  label: React.ReactNode;
  title: string;
  run: () => void;
  state?: string;
};

/**
 * A small formatting editor (bold, italic, underline, strike-through, alignment, lists, link, picture, table).
 * Pasting a copied Excel range inserts it as a table. `value` is read when `resetKey` changes.
 */
export default function RichEditor({
  value,
  resetKey,
  onChange,
  placeholder,
  onUploaded
}: {
  value: string;
  resetKey: string | number;
  onChange: (html: string) => void;
  placeholder?: string;
  /** a picture was uploaded into the text (its stored file name) */
  onUploaded?: (filename: string) => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [uploading, setUploading] = useState(false);
  // the link box: where the text was selected, and the address being typed
  const [linkBox, setLinkBox] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const savedRange = useRef<Range | null>(null);

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = value || '';
    // only when another post is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const emit = () => onChange(ref.current?.innerHTML || '');

  const exec = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    emit();
    refresh();
  };

  const refresh = () => {
    const s: Record<string, boolean> = {};
    for (const c of [
      'bold',
      'italic',
      'underline',
      'strikeThrough',
      'justifyLeft',
      'justifyCenter',
      'justifyRight',
      'insertUnorderedList',
      'insertOrderedList'
    ]) {
      try {
        s[c] = document.queryCommandState(c);
      } catch {
        s[c] = false;
      }
    }
    setActive(s);
  };

  useEffect(() => {
    const on = () => {
      if (
        ref.current &&
        ref.current.contains(document.getSelection()?.anchorNode || null)
      )
        refresh();
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  const link = () => {
    const sel = document.getSelection();
    savedRange.current =
      sel && sel.rangeCount && ref.current?.contains(sel.anchorNode)
        ? sel.getRangeAt(0).cloneRange()
        : null;
    setLinkUrl('https://');
    setLinkBox(true);
  };

  const addLink = () => {
    const url = linkUrl.trim();
    if (!/^(https?:\/\/\S+|mailto:\S+)$/i.test(url))
      return toast.error(t('board.editor.linkBad'));
    ref.current?.focus();
    const sel = document.getSelection();
    if (savedRange.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
    const safe = url
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;');
    if (!sel || sel.isCollapsed || !savedRange.current)
      // nothing selected: the address itself becomes the link text
      exec('insertHTML', `<a href="${safe}" target="_blank">${safe}</a>&nbsp;`);
    else exec('createLink', url);
    // links open in a new tab
    ref.current
      ?.querySelectorAll('a:not([target])')
      .forEach((a) => a.setAttribute('target', '_blank'));
    emit();
    setLinkBox(false);
  };

  const table = () => {
    const cells = (tag: string) =>
      `<tr>${`<${tag}><br></${tag}>`.repeat(3)}</tr>`;
    exec(
      'insertHTML',
      `<table><thead>${cells('th')}</thead><tbody>${cells('td')}${cells(
        'td'
      )}</tbody></table><p><br></p>`
    );
  };

  const pickImage = async (files: FileList | null) => {
    const list = Array.from(files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (!list.length) return;
    if (list.some((f) => f.size > MAX_IMAGE))
      return toast.error(t('board.editor.imageTooBig'));
    setUploading(true);
    try {
      for (const { filename } of await uploadFiles(list)) {
        onUploaded?.(filename);
        exec('insertHTML', `<img src="${buildFileUrl(filename)}" alt=""><br>`);
      }
    } catch {
      toast.error(t('board.editor.imageFailed'));
    } finally {
      setUploading(false);
    }
  };

  const paste = (e: React.ClipboardEvent) => {
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    if (e.clipboardData.files?.length) {
      e.preventDefault();
      pickImage(e.clipboardData.files);
      return;
    }
    e.preventDefault();
    if (html) exec('insertHTML', cleanPaste(html));
    else exec('insertText', text);
  };

  const sep = 'sep';
  const cmds: (Cmd | typeof sep)[] = [
    {
      key: 'b',
      label: <b>B</b>,
      title: t('board.editor.bold'),
      run: () => exec('bold'),
      state: 'bold'
    },
    {
      key: 'i',
      label: <i>I</i>,
      title: t('board.editor.italic'),
      run: () => exec('italic'),
      state: 'italic'
    },
    {
      key: 'u',
      label: <u>U</u>,
      title: t('board.editor.underline'),
      run: () => exec('underline'),
      state: 'underline'
    },
    {
      key: 's',
      label: <s>S</s>,
      title: t('board.editor.strike'),
      run: () => exec('strikeThrough'),
      state: 'strikeThrough'
    },
    sep,
    {
      key: 'l',
      label: <AlignIcon kind="left" />,
      title: t('board.editor.left'),
      run: () => exec('justifyLeft'),
      state: 'justifyLeft'
    },
    {
      key: 'c',
      label: <AlignIcon kind="center" />,
      title: t('board.editor.center'),
      run: () => exec('justifyCenter'),
      state: 'justifyCenter'
    },
    {
      key: 'r',
      label: <AlignIcon kind="right" />,
      title: t('board.editor.right'),
      run: () => exec('justifyRight'),
      state: 'justifyRight'
    },
    sep,
    {
      key: 'ul',
      label: <ListIcon kind="bullets" />,
      title: t('board.editor.bullets'),
      run: () => exec('insertUnorderedList'),
      state: 'insertUnorderedList'
    },
    {
      key: 'ol',
      label: <ListIcon kind="numbers" />,
      title: t('board.editor.numbers'),
      run: () => exec('insertOrderedList'),
      state: 'insertOrderedList'
    },
    sep,
    {
      key: 'a',
      label: <Link1 size={16} color="currentColor" />,
      title: t('board.editor.link'),
      run: link
    },
    {
      key: 'img',
      label: <Gallery size={16} color="currentColor" />,
      title: t('board.editor.image'),
      run: () => imgRef.current?.click()
    },
    sep,
    {
      key: 't',
      label: <Grid2 size={16} color="currentColor" />,
      title: t('board.editor.table'),
      run: table
    }
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-input bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30">
      <div
        role="toolbar"
        aria-label={t('board.editor.toolbar')}
        className="flex flex-wrap items-center gap-0.5 border-b border-border bg-gray-50 px-1.5 py-1 dark:bg-white/5"
      >
        {cmds.map((c, i) =>
          c === sep ? (
            <span
              key={`sep${i}`}
              aria-hidden
              className="mx-1 h-5 w-px bg-border"
            />
          ) : (
            <button
              key={c.key}
              type="button"
              title={c.title}
              aria-label={c.title}
              aria-pressed={c.state ? !!active[c.state] : undefined}
              // keep the text selection in the editor
              onMouseDown={(e) => e.preventDefault()}
              onClick={c.run}
              className={`flex h-10 min-w-10 items-center justify-center rounded-lg px-2 text-sm text-secondary-fg transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-9 md:min-w-9 ${
                c.state && active[c.state]
                  ? 'bg-background text-primary-text shadow-sm'
                  : ''
              }`}
            >
              <span aria-hidden className="flex items-center">
                {c.label}
              </span>
            </button>
          )
        )}
        {uploading && (
          <span role="status" className="ml-2 text-xs text-muted-foreground">
            {t('board.editor.uploading')}
          </span>
        )}
        <input
          ref={imgRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            pickImage(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {linkBox && (
        <div
          data-link-box
          className="flex flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2"
        >
          <input
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addLink();
              }
              if (e.key === 'Escape') {
                // close only the link box, not the whole form
                e.preventDefault();
                e.stopPropagation();
                setLinkBox(false);
              }
            }}
            aria-label={t('board.editor.linkPrompt')}
            placeholder="https://"
            className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
          />
          <button
            type="button"
            onClick={addLink}
            className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {t('board.editor.linkAdd')}
          </button>
          <button
            type="button"
            onClick={() => setLinkBox(false)}
            className="h-10 rounded-lg px-4 text-sm font-medium text-secondary-fg transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
          >
            {t('board.form.cancel')}
          </button>
        </div>
      )}
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder}
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onPaste={paste}
        onKeyUp={refresh}
        onMouseUp={refresh}
        className={`${CONTENT_CLASS} max-h-[55vh] min-h-[260px] overflow-y-auto px-4 py-3 outline-none empty:before:pointer-events-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]`}
      />
    </div>
  );
}

function AlignIcon({ kind }: { kind: 'left' | 'center' | 'right' }) {
  const lines =
    kind === 'left'
      ? [16, 10, 14, 8]
      : kind === 'center'
      ? [16, 10, 14, 10]
      : [16, 10, 14, 8];
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      {lines.map((w, i) => {
        const x =
          kind === 'left' ? 0 : kind === 'center' ? (16 - w) / 2 : 16 - w;
        return (
          <rect
            key={i}
            x={x}
            y={2 + i * 3.5}
            width={w}
            height="1.6"
            rx="0.8"
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}

/** Bulleted / numbered list glyph (decorative; the button carries the label). */
function ListIcon({ kind }: { kind: 'bullets' | 'numbers' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      {[3, 8, 13].map((y, i) => (
        <g key={y}>
          {kind === 'bullets' ? (
            <circle cx="2" cy={y} r="1.4" fill="currentColor" />
          ) : (
            <text
              x="0"
              y={y + 2.2}
              fontSize="5.5"
              fontWeight="700"
              fill="currentColor"
            >
              {i + 1}
            </text>
          )}
          <rect
            x="6"
            y={y - 0.8}
            width="10"
            height="1.6"
            rx="0.8"
            fill="currentColor"
          />
        </g>
      ))}
    </svg>
  );
}
