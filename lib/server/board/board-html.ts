import 'server-only';
import sanitizeHtml from 'sanitize-html';

/**
 * Port of BoardHtml. Formatted post content: only what the editor makes is kept (paragraphs, bold / italic /
 * underline / strike-through, text alignment, lists, links (http, https, mailto; new tab), pictures (http, https or
 * our own /files/ path) and tables). Scripts, event handlers, other styles and everything else are dropped.
 *
 * The OWASP policy is reproduced with sanitize-html: same elements, same attributes and value patterns, only the
 * text-align style, rel="noopener noreferrer" on links, and (as OWASP does) <a> without a usable href, <img> without
 * a usable src and <span> without attributes are left out while their text is kept.
 */

const ALLOWED_TAGS = [
  'p',
  'br',
  'div',
  'span',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'ul',
  'ol',
  'li',
  'blockquote',
  'h2',
  'h3',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'colgroup',
  'col'
];

const URL_PROTOCOLS = ['http', 'https', 'mailto'];
const IMG_SRC = /^(https?:\/\/|\/)[^\s"'<>]*$/i;
const SPAN_NUM = /^\d{1,3}$/;

/** OWASP allowUrlProtocols: a scheme from the list, or a relative URL (no scheme). */
function urlAllowed(raw: string | undefined): boolean {
  if (raw == null) return false;
  const v = raw.trim();
  if (!v) return false;
  const colon = v.indexOf(':');
  if (colon < 0) return true;
  const sep = v.search(/[/?#]/);
  if (sep >= 0 && sep < colon) return true;
  return URL_PROTOCOLS.includes(v.substring(0, colon).toLowerCase());
}

function cellSpans(tagName: string, attribs: sanitizeHtml.Attributes) {
  const a = { ...attribs };
  for (const k of ['colspan', 'rowspan'])
    if (a[k] != null && !SPAN_NUM.test(a[k])) delete a[k];
  return { tagName, attribs: a };
}

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    '*': ['style'],
    a: ['href', { name: 'target', multiple: false, values: ['_blank'] }, 'rel'],
    img: ['src', 'alt', 'width', 'height'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan']
  },
  allowedStyles: {
    '*': {
      'text-align': [/^(left|right|center|justify|start|end|inherit|initial)$/i]
    }
  },
  allowedSchemes: URL_PROTOCOLS,
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowProtocolRelative: true,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: (tagName, attribs) => {
      const a: sanitizeHtml.Attributes = {};
      if (urlAllowed(attribs.href)) a.href = attribs.href;
      else return { tagName, attribs: {} };
      if (attribs.target === '_blank') a.target = '_blank';
      if (attribs.style) a.style = attribs.style;
      a.rel = 'noopener noreferrer';
      return { tagName, attribs: a };
    },
    img: (tagName, attribs) => {
      if (!attribs.src || !IMG_SRC.test(attribs.src))
        return { tagName, attribs: {} };
      return { tagName, attribs };
    },
    td: cellSpans,
    th: cellSpans
  },
  // OWASP skipIfEmpty: these tags are left out without their attributes, their text is kept
  exclusiveFilter: (frame) => {
    const a = frame.attribs ?? {};
    if (frame.tag === 'a' && !a.href) return 'excludeTag';
    if (frame.tag === 'img' && !a.src) return true;
    if (frame.tag === 'span' && Object.keys(a).length === 0)
      return 'excludeTag';
    return false;
  }
};

const BLOCK_END = /<\/(p|div|li|tr|h2|h3|blockquote|table)>|<br\s*\/?>/gi;
const CELL_END = /<\/(td|th)>/gi;
const TAG = /<[^>]*>/g;
/** a web or e-mail address in escaped text (no quotes or angle brackets can be in it) */
const ADDRESS =
  /\b(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi;

export function clean(html: string | null | undefined): string {
  if (html == null) return '';
  return sanitizeHtml(linkify(html), OPTIONS).trim();
}

/** Plain-text web and e-mail addresses become links (new tab). Text inside a link and tag attributes are left alone. */
export function linkify(html: string): string {
  let out = '';
  let i = 0;
  let inLink = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    const text = lt < 0 ? html.substring(i) : html.substring(i, lt);
    out += inLink > 0 ? text : links(text);
    if (lt < 0) break;
    const gt = html.indexOf('>', lt);
    if (gt < 0) {
      out += html.substring(lt);
      break;
    }
    const tag = html.substring(lt, gt + 1);
    const lower = tag.toLowerCase();
    if (lower.startsWith('<a ') || lower === '<a>') inLink++;
    else if (lower.startsWith('</a')) inLink = Math.max(0, inLink - 1);
    out += tag;
    i = gt + 1;
  }
  return out;
}

function links(text: string): string {
  return text.replace(ADDRESS, (a: string) => {
    const href =
      a.includes('@') && !a.toLowerCase().startsWith('http')
        ? 'mailto:' + a
        : a;
    return `<a href="${href}" target="_blank">${a}</a>`;
  });
}

/** Plain text from post content, for previews, search and notifications. */
export function text(
  content: string | null | undefined,
  html: boolean
): string {
  if (content == null) return '';
  if (!html) return content;
  let s = clean(content).replace(CELL_END, ' ');
  s = s.replace(BLOCK_END, '\n');
  s = s.replace(TAG, '');
  s = s
    .split('&nbsp;')
    .join(' ')
    .split('&#160;')
    .join(' ')
    .split('&lt;')
    .join('<')
    .split('&gt;')
    .join('>')
    .split('&#34;')
    .join('"')
    .split('&quot;')
    .join('"')
    .split('&#39;')
    .join("'")
    .split('&#64;')
    .join('@')
    .split('&#43;')
    .join('+')
    .split('&#61;')
    .join('=')
    .split('&#96;')
    .join('`')
    .split('&amp;')
    .join('&');
  return s
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Content ready to show as HTML: formatted posts cleaned again, plain ones escaped with line breaks. */
export function html(
  content: string | null | undefined,
  isHtml: boolean
): string {
  if (content == null) return '';
  if (isHtml) return clean(content);
  const e = content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  // through the cleaner too, so addresses become safe links
  return clean(e.replace(/\r\n/g, '\n').replace(/\n/g, '<br>'));
}

/** Whether formatted content has anything in it (text, a picture or a table). */
export function isEmpty(content: string | null | undefined): boolean {
  const c = clean(content);
  return (
    text(c, true).trim() === '' && !c.includes('<img') && !c.includes('<table')
  );
}
