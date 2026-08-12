import { isNativeApp } from '../../utils/native.js';

/**
 * CSV export + print helpers for the Kamdhenu ERP list/report pages.
 * `columns` everywhere is `[{ key, label, value? }]` — `value(row)` (when
 * given) wins over `row[key]`, mirroring KamdhenuDataTable's `render`.
 *
 * TWO DELIVERY PATHS, because the browser's own do nothing inside a WebView.
 *
 * On the web an export is `<a download>` for the CSV and `window.open` +
 * `print()` for the PDF. In the Android build **neither works**: the `download`
 * attribute is ignored (a WebView has no download manager) and a popup window
 * has no print UI. Both buttons silently did nothing, with no error — which is
 * exactly how this was reported.
 *
 * Native therefore produces a real file — `.csv` for Excel, a jsPDF-rendered
 * `.pdf` for the list exports — writes it with `@capacitor/filesystem` and
 * hands it to the OS share sheet (`@capacitor/share`), where it can be saved to
 * Files/Drive or sent on. Every one of those imports is dynamic, so the web
 * bundle carries neither the plugins nor the PDF library.
 */

/**
 * Write a file into app storage and open the OS share sheet on it — where it
 * can be saved to Files/Drive or sent on.
 *
 * `base64` writes the payload as binary (that is what omitting `encoding`
 * means to the Filesystem plugin); text files pass UTF-8 instead.
 *
 * Cache, not Documents: this is a throwaway export the user is about to save or
 * send, and Cache needs no storage permission on any API level. Documents maps
 * to the *public* Documents folder on Android, which no app may write to
 * directly from API 29 onwards.
 */
async function saveAndShareNative(fileName, data, title, base64 = false) {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const { uri } = await Filesystem.writeFile({
    path: fileName,
    data,
    directory: Directory.Cache,
    ...(base64 ? {} : { encoding: Encoding.UTF8 }),
  });
  await Share.share({ title, url: uri, dialogTitle: title });
}

/** Binary → base64, chunked so a large PDF can't blow the argument limit. */
function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

/** A document title turned into something a filesystem will accept. */
const safeFileName = (title) =>
  title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'export';

const cellValue = (col, row) => {
  const v = col.value ? col.value(row) : row[col.key];
  return v === null || v === undefined ? '' : String(v);
};

const csvQuote = (s) => `"${s.replace(/"/g, '""')}"`;

/** Builds a CSV (BOM-prefixed so Excel opens it as UTF-8) and downloads it. */
export async function exportCsv(filename, columns, rows) {
  const head = columns.map((c) => csvQuote(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => csvQuote(cellValue(c, row))).join(','));
  // ﻿ = UTF-8 BOM so Excel opens the file with the right encoding.
  const csv = '﻿' + [head, ...body].join('\r\n');
  const name = filename.endsWith('.csv') ? filename : `${filename}.csv`;

  if (isNativeApp()) {
    await saveAndShareNative(name, csv, 'Export');
    return;
  }

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const PRINT_CSS = `
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 24px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .kerp-print-meta { font-size: 11px; color: #64748b; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; text-transform: uppercase; font-size: 10.5px; letter-spacing: 0.04em; }
  @media print { body { margin: 8mm; } }
`;

const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The full printable document, shared by both delivery paths. */
const printDocument = (title, html) =>
  `<!doctype html><html><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width, initial-scale=1">` +
  `<title>${escapeHtml(title)}</title><style>${PRINT_CSS}</style></head>` +
  `<body><h1>${escapeHtml(title)}</h1>` +
  `<div class="kerp-print-meta">Kamdhenu ERP · ${escapeHtml(new Date().toLocaleString('en-IN'))}</div>` +
  `${html}</body></html>`;

/**
 * Delivers a printable document: a print window on the web, a shareable file on
 * Android.
 *
 * This takes **arbitrary HTML** (its one caller is the Work Order detail print,
 * which lays out a header block, a summary table and a totals footer), so the
 * native path writes it as a self-contained `.html` file rather than a PDF:
 * jsPDF's table renderer only understands rows and columns, and rendering real
 * HTML would mean html2canvas and a screenshot-quality result. The file carries
 * its own CSS, so it renders identically wherever it lands and prints to PDF
 * from Chrome. `printTable` — the list pages' Export PDF button — does produce a
 * genuine PDF; see it below.
 */
export async function printSection(title, html) {
  const doc = printDocument(title, html);

  if (isNativeApp()) {
    await saveAndShareNative(`${safeFileName(title)}.html`, doc, title);
    return;
  }

  const win = window.open('', '_blank', 'width=900,height=650');
  if (!win) return; // popup blocked — nothing to do
  win.document.write(doc);
  win.document.close();
  win.focus();
  win.print();
}

/**
 * Renders `columns`/`rows` as a table and delivers it: the browser's print
 * dialog on the web, a real `.pdf` file on Android.
 *
 * The native path builds the PDF with jsPDF rather than reusing `printSection`'s
 * HTML file, because this is what the button labelled **Export PDF** produces —
 * handing over an `.html` and expecting the user to open and re-print it is a
 * different, worse thing. jsPDF is imported dynamically and only from here, so
 * neither the web bundle nor any other screen pays for it.
 *
 * Web is deliberately left on the print dialog: it already produces a correct,
 * selectable PDF through the browser and nobody has to download a library for
 * it.
 */
export async function printTable(title, columns, rows) {
  if (isNativeApp()) {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    // Landscape: these lists are wide (Equipment Progress alone is 9 columns)
    // and portrait squeezes them into unreadable slivers.
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(14);
    doc.text(title, 40, 40);
    doc.setFontSize(9);
    doc.setTextColor(100);
    // ASCII only: jsPDF's built-in fonts are single-byte, so a stray typographic
    // character (·, —) is a coin flip between rendering and coming out as a box.
    doc.text(`Kamdhenu ERP  |  ${new Date().toLocaleString('en-IN')}`, 40, 56);
    autoTable(doc, {
      startY: 70,
      head: [columns.map((c) => c.label)],
      body: rows.map((row) => columns.map((c) => cellValue(c, row))),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      margin: { left: 40, right: 40 },
    });
    await saveAndShareNative(`${safeFileName(title)}.pdf`, toBase64(doc.output('arraybuffer')), title, true);
    return;
  }

  const head = `<tr>${columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr>`;
  const body = rows
    .map((row) => `<tr>${columns.map((c) => `<td>${escapeHtml(cellValue(c, row))}</td>`).join('')}</tr>`)
    .join('');
  await printSection(title, `<table><thead>${head}</thead><tbody>${body}</tbody></table>`);
}

/**
 * ============================================================================
 *  SHEET EXPORT — a real .xlsx, for reports a CSV cannot express
 * ============================================================================
 *
 * `exportCsv` covers every flat list in this ERP and should stay the default.
 * This exists for the ONE shape it cannot carry: a grid with a two-level header
 * where a day spans four columns (Status / In / out / Hrs). CSV has no merged
 * cells, so that header would arrive as two unrelated rows of text and the file
 * would have to be re-assembled by hand in Excel — which is the work the export
 * was meant to remove.
 *
 * `aoa` is an array of rows of plain values; `merges` is `[{s:{r,c}, e:{r,c}}]`
 * in SheetJS's own notation, so a caller composes the sheet rather than
 * describing it through another abstraction.
 *
 * SheetJS is loaded on demand — it is ~800 KB and the spreadsheet importer is
 * the only other thing that wants it, so neither the web bundle nor any other
 * screen pays for it.
 */
export async function exportSheet(filename, aoa, { merges = [], colWidths = [], sheetName = 'Sheet1' } = {}) {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  if (merges.length) sheet['!merges'] = merges;
  if (colWidths.length) sheet['!cols'] = colWidths.map((w) => ({ wch: w }));

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);

  const name = `${safeFileName(filename)}.xlsx`;
  // `array` rather than the library's own writeFile: the same bytes then feed
  // both delivery paths, and the WebView one cannot use a download at all.
  const buffer = XLSX.write(book, { bookType: 'xlsx', type: 'array' });

  if (isNativeApp()) {
    await saveAndShareNative(name, toBase64(buffer), filename, true);
    return;
  }

  const url = URL.createObjectURL(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
