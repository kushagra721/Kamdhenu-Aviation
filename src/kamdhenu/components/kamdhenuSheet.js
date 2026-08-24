/**
 * Spreadsheet-cell helpers shared by every grouped importer (work orders,
 * material IN, material OUT).
 *
 * These exist so the wizard's **Validate** step — which writes nothing — can
 * refuse exactly what the server would refuse, and say so before a single row
 * is committed. That only holds while the two agree, so this file is the
 * frontend half of `TaskProNode/src/utils/kamdhenuList.js#parseSheetDate` and
 * has to move with it.
 */

/**
 * Does this cell hold a date the server will accept?
 *
 * Only two shapes, matching `parseSheetDate`: `YYYY-MM-DD` (the template's own
 * format) and day-first `DD/MM/YYYY`. Excel's `m/d/yy` is deliberately refused
 * rather than guessed — 03/04/2026 is March or April depending on who typed it.
 *
 * THE RANGE CHECK IS THE HALF THAT MATTERS. `Date.UTC` does not reject an
 * out-of-range month or day, it ROLLS OVER: 2026-13-01 becomes January 2027 and
 * imports silently. Shape alone is not validation, so the date is built and its
 * parts compared back.
 */
export const isSheetDate = (value, required) => {
  if (!value) return !required;
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!iso && !dmy) return false;
  const [y, m, d] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])];
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/**
 * Fold flat sheet rows into the records they describe, keyed by a "ref" column.
 *
 * This is what the wizard batches, so a record can never be split across two
 * requests and imported as two. Rows sharing a ref join up in the order they
 * appear; a BLANK ref is deliberately never grouped — two unrelated single-line
 * records would otherwise merge into one just because neither filled the
 * column in, which is exactly what a simple sheet produces.
 *
 * `__row` is the sheet row the wizard tagged on. It travels with the group so
 * the server can echo it back and an error names a line the user can find.
 */
export const groupByRef = (rows, refKey = 'ref') => {
  const groups = [];
  const byRef = new Map();
  rows.forEach((row) => {
    const ref = String(row[refKey] || '').trim();
    if (ref && byRef.has(ref)) {
      byRef.get(ref).rows.push(row);
      return;
    }
    const group = { ref: ref || null, sheetRow: row.__row ?? null, rows: [row] };
    groups.push(group);
    if (ref) byRef.set(ref, group);
  });
  return groups;
};
