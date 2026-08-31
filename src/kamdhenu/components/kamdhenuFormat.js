/** Shared display formatters for the Kamdhenu ERP pages. */

// en-GB gives "01 Aug 26" style parts ("Aug" not "Aug." / "aug"); joined with
// hyphens below for the required dd-MMM-yy display (e.g. "01-Aug-26").
const DATE_FMT = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });

/** ISO string/Date → "01-Aug-26" (dd-MMM-yy; em-dash for empty values). */
export const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const parts = { day: '', month: '', year: '' };
  DATE_FMT.formatToParts(d).forEach((p) => {
    if (p.type in parts) parts[p.type] = p.value;
  });
  return `${parts.day}-${parts.month}-${parts.year}`;
};

/**
 * The same day, with the time of day — "31 Aug 2026, 3:32 PM".
 *
 * Separate from `fmtDate` rather than an option on it: `fmtDate`'s compact
 * `01-Aug-26` is right in a dense list column, and every list in the ERP uses
 * it. This is for the places where the exact MOMENT is the point — a unit's
 * start and completion, where "same day" and "four hours apart" are different
 * facts.
 *
 * `en-GB` for the date parts (it yields "Aug", not "Aug." or "aug") and
 * `en-US` for the time, because several ICU builds emit a lowercase `am`/`pm`
 * for `en-IN` — and one lowercase meridiem among uppercase ones reads as a
 * bug. The same split the attendance card already makes.
 */
const DATETIME_DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});
const DATETIME_TIME_FMT = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** ISO string/Date → "31 Aug 2026, 3:32 PM" (em-dash for empty values). */
export const fmtDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${DATETIME_DATE_FMT.format(d)}, ${DATETIME_TIME_FMT.format(d)}`;
};

const MONEY_FMT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

/** number → "₹1,23,456.78" with Indian digit grouping. */
export const fmtMoney = (n) => MONEY_FMT.format(Number(n) || 0);

const QTY_FMT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

/** number → quantity string with Indian grouping, up to 3 decimals. */
export const fmtQty = (n) => QTY_FMT.format(Number(n) || 0);
