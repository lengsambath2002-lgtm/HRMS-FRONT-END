/**
 * Demo file store: uploads are kept in the browser as data: URLs (images are scaled down first so
 * localStorage stays small), keyed by the filename the upload returns. `mockFileSrc()` turns a
 * filename or a `.../files/<name>` URL back into something an <img> or link can open.
 */
import { save, table } from './db';

export type DemoFile = {
  filename: string;
  name: string;
  type: string;
  size: number;
  url: string;
  uploadedAt: string;
};

/** Files too large to keep in localStorage: only for this page load (blob: URLs). */
const session = new Map<string, DemoFile>();

const svg = (body: string) =>
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600" viewBox="0 0 1200 600">${body}</svg>`
  );

/** A tiny one-page PDF with a title and a few lines (built by hand, no library). */
function pdf(title: string, lines: string[]) {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => '\\' + c);
  const text = [
    'BT /F1 22 Tf 60 760 Td (' + esc(title) + ') Tj ET',
    ...lines.map(
      (l, i) => `BT /F1 12 Tf 60 ${720 - i * 20} Td (${esc(l)}) Tj ET`
    )
  ].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => (out += String(o).padStart(10, '0') + ' 00000 n \n'));
  out += `trailer\n<< /Size ${
    objs.length + 1
  } /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return (
    'data:application/pdf;base64,' +
    (typeof btoa === 'function'
      ? btoa(out)
      : Buffer.from(out).toString('base64'))
  );
}

const seedFile = (filename: string, type: string, url: string): DemoFile => ({
  filename,
  name: filename,
  type,
  size: Math.round(url.length * 0.75),
  url,
  uploadedAt: '2026-01-05T09:00:00'
});

export const files = () =>
  table<DemoFile[]>('files', () => [
    seedFile(
      'year-end-party-2026.svg',
      'image/svg+xml',
      svg(
        `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#596AF4"/><stop offset="1" stop-color="#9B5CF6"/></linearGradient></defs>
<rect width="1200" height="600" fill="url(#g)"/>
<g fill="#fff" opacity=".18"><circle cx="140" cy="120" r="60"/><circle cx="1040" cy="460" r="90"/><circle cx="980" cy="110" r="30"/><circle cx="260" cy="480" r="40"/></g>
<text x="600" y="280" font-family="Helvetica,Arial,sans-serif" font-size="72" font-weight="700" fill="#fff" text-anchor="middle">Year-end party</text>
<text x="600" y="350" font-family="Helvetica,Arial,sans-serif" font-size="32" fill="#fff" text-anchor="middle" opacity=".9">Friday 18:00 · Rooftop terrace · Food, music and awards</text>`
      )
    ),
    seedFile(
      'public-holidays-2027.pdf',
      'application/pdf',
      pdf('Public holidays 2027', [
        'E-HRMS Demo - company holiday calendar',
        '',
        'The office is closed on the public holidays listed in the Calendar page.',
        'When a holiday falls on a weekend, no extra day is given unless HR announces one.',
        'Overtime on a holiday is paid at the holiday rate (see the Overtime policy).',
        '',
        'Questions: contact HR (hr.admin@example.com).'
      ])
    )
  ]);

/** Last part of a URL or path, decoded: '.../files/a%20b.png' -> 'a b.png'. */
export const fileNameOf = (pathOrUrl: string) => {
  const last =
    String(pathOrUrl || '')
      .split(/[?#]/)[0]
      .split('/')
      .pop() || '';
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

export function findFile(pathOrUrl: string): DemoFile | undefined {
  const name = fileNameOf(pathOrUrl);
  if (!name) return undefined;
  return session.get(name) || files().find((f) => f.filename === name);
}

/** Displayable URL for an uploaded demo file, or null when the name is unknown. */
export function mockFileSrc(pathOrUrl: string): string | null {
  if (!pathOrUrl) return null;
  if (/^(data|blob):/.test(pathOrUrl)) return pathOrUrl;
  return findFile(pathOrUrl)?.url ?? null;
}

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** Scale a photo down to at most `max` px on its longer side (keeps the demo inside localStorage). */
async function shrinkImage(file: Blob, max = 1280): Promise<string | null> {
  if (
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function'
  )
    return null;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * k));
    canvas.height = Math.max(1, Math.round(bmp.height * k));
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const png = file.type === 'image/png' && k === 1 && file.size < 300_000;
    return canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85);
  } catch {
    return null;
  }
}

const KEEP_LIMIT = 1_500_000;

/** Store an uploaded file and return its filename (like the backend's POST /files/upload). */
export async function storeUpload(file: any): Promise<DemoFile> {
  const isBlob = typeof Blob !== 'undefined' && file instanceof Blob;
  const original = String((file && file.name) || 'file').replace(/[\\/]/g, '_');
  const type = (isBlob && file.type) || 'application/octet-stream';
  const filename = `DEMO_${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}_${original}`;
  let url: string | null = null;
  if (isBlob && /^image\/(png|jpe?g|webp|bmp)$/.test(type))
    url = await shrinkImage(file);
  if (!url && isBlob && file.size <= KEEP_LIMIT)
    url = await readAsDataUrl(file);
  const row: DemoFile = {
    filename,
    name: original,
    type,
    size: isBlob ? file.size : 0,
    url: url || (isBlob ? URL.createObjectURL(file) : ''),
    uploadedAt: new Date().toISOString().slice(0, 19)
  };
  if (url && url.length <= KEEP_LIMIT * 1.4) {
    files().push(row);
    save('files');
  } else session.set(filename, row);
  return row;
}

export function removeFile(pathOrUrl: string): boolean {
  const name = fileNameOf(pathOrUrl);
  session.delete(name);
  const rows = files();
  const i = rows.findIndex((f) => f.filename === name);
  if (i < 0) return false;
  rows.splice(i, 1);
  save('files');
  return true;
}
