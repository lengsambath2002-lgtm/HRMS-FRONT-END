/**
 * A table laid out like one in an official document (title, date, header, merged cells, total row),
 * described once and shown on screen, printed (Save as PDF), or saved as Word or Excel.
 *
 * Rows are written like HTML: each row lists only the cells that start in it; a cell with rowSpan
 * covers the rows below it, colSpan the columns to its right.
 */
export type DocCell = {
  text: string;
  /** a small second line, e.g. "12 people in total" */
  note?: string;
  rowSpan?: number;
  colSpan?: number;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  /** greyed, e.g. "Head office" */
  muted?: boolean;
};

export type DocTable = {
  title: string;
  /** e.g. the company and the date */
  subtitle?: string;
  header: string[];
  rows: DocCell[][];
  /** a closing row, e.g. the total */
  footer?: DocCell[];
  /** relative column widths for Word, PDF and Excel */
  widths?: number[];
};

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const FONT =
  "'Kantumruy Pro', 'Noto Sans Khmer', 'Khmer OS', 'Segoe UI', Arial, sans-serif";

function cellHtml(c: DocCell, tag: 'td' | 'th', footer = false) {
  const attrs = [
    c.rowSpan && c.rowSpan > 1 ? `rowspan="${c.rowSpan}"` : '',
    c.colSpan && c.colSpan > 1 ? `colspan="${c.colSpan}"` : ''
  ]
    .filter(Boolean)
    .join(' ');
  const style = [
    `text-align:${c.align || 'left'}`,
    c.bold || footer ? 'font-weight:bold' : '',
    c.muted ? 'color:#6b7280;font-style:italic' : '',
    footer ? 'background:#f3f4f6' : ''
  ]
    .filter(Boolean)
    .join(';');
  const note = c.note
    ? `<br><span style="font-size:8.5pt;color:#6b7280;font-weight:normal">${esc(
        c.note
      )}</span>`
    : '';
  return `<${tag} ${attrs} style="${style}">${esc(c.text)}${note}</${tag}>`;
}

/** The table as a whole HTML document (for printing and for Word). */
export function docTableHtml(doc: DocTable, forWord = false): string {
  const total = doc.widths?.reduce((a, b) => a + b, 0) || 0;
  const cols = doc.widths
    ? `<colgroup>${doc.widths
        .map((w) => `<col style="width:${((w / total) * 100).toFixed(1)}%">`)
        .join('')}</colgroup>`
    : '';
  const body = doc.rows
    .map((r) => `<tr>${r.map((c) => cellHtml(c, 'td')).join('')}</tr>`)
    .join('\n');
  const foot = doc.footer
    ? `<tr>${doc.footer.map((c) => cellHtml(c, 'td', true)).join('')}</tr>`
    : '';
  // Word reads page size and orientation from these rules
  const wordPage = forWord
    ? `@page Section1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 36pt; }
       div.Section1 { page: Section1; }`
    : '@page { size: A4 landscape; margin: 14mm; }';
  return `<!DOCTYPE html>
<html${
    forWord
      ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
      : ''
  }>
<head>
<meta charset="utf-8">
<title>${esc(doc.title)}</title>
<style>
  ${wordPage}
  body { font-family: ${FONT}; font-size: 10pt; color: #111827; }
  h1 { font-size: 16pt; margin: 0 0 4pt; text-align: center; }
  p.sub { margin: 0 0 12pt; text-align: center; color: #4b5563; font-size: 10pt; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #6b7280; padding: 4pt 6pt; vertical-align: top; }
  th { background: #e5e7eb; text-align: center; font-weight: bold; }
  tr { page-break-inside: avoid; }
  thead { display: table-header-group; }
</style>
</head>
<body><div class="Section1">
<h1>${esc(doc.title)}</h1>
${doc.subtitle ? `<p class="sub">${esc(doc.subtitle)}</p>` : ''}
<table>
${cols}
<thead><tr>${doc.header.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
<tbody>
${body}
${foot}
</tbody>
</table>
</div></body></html>`;
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim();

function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName(fileName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Saves a .doc that Word opens as a normal document (landscape A4, merged cells, borders). */
export function saveDocTableAsWord(doc: DocTable, fileName: string) {
  // the byte order mark keeps Khmer text readable in Word
  const blob = new Blob(['﻿', docTableHtml(doc, true)], {
    type: 'application/msword'
  });
  save(blob, fileName.endsWith('.doc') ? fileName : `${fileName}.doc`);
}

/**
 * Opens the browser's print window with only the table (A4 landscape), where "Save as PDF" makes the
 * PDF. The browser draws Khmer correctly, which PDF libraries do not.
 */
export function printDocTable(doc: DocTable) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const w = frame.contentWindow!;
  w.document.open();
  w.document.write(docTableHtml(doc));
  w.document.close();
  const go = () => {
    w.focus();
    w.print();
    setTimeout(() => frame.remove(), 1000);
  };
  // wait for fonts so the printed text has its real shape
  const fonts = (w.document as any).fonts;
  if (fonts?.ready) fonts.ready.then(() => setTimeout(go, 50));
  else setTimeout(go, 300);
}

/** Saves the table as an .xlsx with the same title, merged cells, borders and total row. */
export async function saveDocTableAsExcel(doc: DocTable, fileName: string) {
  const [excelModule, saverModule] = await Promise.all([
    import('exceljs'),
    import('file-saver')
  ]);
  const em: any = excelModule;
  const sm: any = saverModule;
  const Excel = em.Workbook ? em : em.default;
  const saveAs =
    typeof sm.saveAs === 'function'
      ? sm.saveAs
      : typeof sm.default === 'function'
      ? sm.default
      : sm.default.saveAs;

  const wb = new Excel.Workbook();
  const ws = wb.addWorksheet('Sheet1', {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    }
  });
  const n = doc.header.length;
  const border = {
    top: { style: 'thin', color: { argb: 'FF6B7280' } },
    left: { style: 'thin', color: { argb: 'FF6B7280' } },
    bottom: { style: 'thin', color: { argb: 'FF6B7280' } },
    right: { style: 'thin', color: { argb: 'FF6B7280' } }
  };

  // title and subtitle across the table
  ws.mergeCells(1, 1, 1, n);
  Object.assign(ws.getCell(1, 1), {
    value: doc.title,
    font: { bold: true, size: 14 },
    alignment: { horizontal: 'center' }
  });
  let row = 2;
  if (doc.subtitle) {
    ws.mergeCells(2, 1, 2, n);
    Object.assign(ws.getCell(2, 1), {
      value: doc.subtitle,
      font: { color: { argb: 'FF4B5563' } },
      alignment: { horizontal: 'center' }
    });
    row = 3;
  }
  row++; // an empty line

  doc.header.forEach((h, i) => {
    const c = ws.getCell(row, i + 1);
    c.value = h;
    c.font = { bold: true };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE5E7EB' }
    };
    c.border = border;
  });
  ws.views = [{ state: 'frozen', ySplit: row }];
  const first = row + 1;

  // place HTML-style rows on the grid: skip columns still covered by a cell from above
  const covered = new Map<string, true>();
  const all = doc.footer ? [...doc.rows, doc.footer] : doc.rows;
  all.forEach((cells, r) => {
    const y = first + r;
    let x = 1;
    for (const cell of cells) {
      while (covered.has(`${y}:${x}`)) x++;
      const rs = cell.rowSpan || 1;
      const cs = cell.colSpan || 1;
      for (let dy = 0; dy < rs; dy++)
        for (let dx = 0; dx < cs; dx++)
          covered.set(`${y + dy}:${x + dx}`, true);
      const c = ws.getCell(y, x);
      const num = cell.align === 'right' && /^\d+$/.test(cell.text);
      c.value = num
        ? Number(cell.text)
        : cell.note
        ? `${cell.text}\n${cell.note}`
        : cell.text;
      c.font = {
        bold: !!cell.bold || r === doc.rows.length,
        italic: !!cell.muted,
        color: cell.muted ? { argb: 'FF6B7280' } : undefined
      };
      c.alignment = {
        horizontal: cell.align || 'left',
        vertical: 'top',
        wrapText: true
      };
      if (r === doc.rows.length)
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF3F4F6' }
        };
      if (rs > 1 || cs > 1) ws.mergeCells(y, x, y + rs - 1, x + cs - 1);
      x += cs;
    }
  });
  // borders on every cell of the table, merged ones included
  const last = first + all.length - 1;
  for (let y = first; y <= last; y++)
    for (let x = 1; x <= n; x++) ws.getCell(y, x).border = border;

  const widths = doc.widths || doc.header.map(() => 1);
  const sum = widths.reduce((a, b) => a + b, 0);
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = Math.max(6, Math.round((w / sum) * 150));
  });

  const buf = await wb.xlsx.writeBuffer();
  saveAs(
    new Blob([buf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }),
    safeName(fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`)
  );
}
