import { useEffect, useState } from 'react';

const SKELETON_ROWS = 5;

/**
 * THE PORTAL HAS TWO BREAKPOINTS AND THEY ARE NOT INTERCHANGEABLE.
 *
 *   900px — the SHELL: sidebar becomes the bottom bar, the desktop action row
 *           is hidden and its controls move to the header and the FAB.
 *   720px — the CONTENT: tables become stacked cards.
 *
 * A JS decision must key off the same one its CSS does. `useKerpIsMobile` (720)
 * was driving the shell chrome in `KamdhenuListPage` and `KamdhenuPageActions`
 * while every rule that hides that chrome is written at 900 — so between 721px
 * and 900px, which is exactly a tablet, NEITHER side rendered: no create button
 * and no FAB, no search, no filter, import, export or delete, and no Edit or
 * Delete on a detail page. Reported as "the camera icon is missing on tablet".
 */
const CONTENT_QUERY = '(max-width: 720px)';
const SHELL_QUERY = '(max-width: 900px)';

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    setMatches(mql.matches); // the query can change between render and effect
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** True below 720px — the ERP lists swap their tables for stacked cards there.
 *  Exported for pages (e.g. Stock) that render their own tables. */
export function useKerpIsMobile() {
  return useMediaQuery(CONTENT_QUERY);
}

/** True below 900px — the shell is in its mobile arrangement, so page chrome
 *  (create/FAB, search, filter, import, export, delete, detail-page actions)
 *  belongs in the header and the FAB rather than the desktop action row. */
export function useKerpIsShellMobile() {
  return useMediaQuery(SHELL_QUERY);
}

/**
 * Server-driven list table for the ERP pages — search box, horizontal-scroll
 * table, shimmer skeleton while loading and a prev/next pagination footer.
 * Below 720px each row renders as a stacked "label: value" card instead of a
 * table row (no horizontal scrolling on phones); desktop is unchanged.
 *
 * `columns`: [{ key, label, render?(row) }] — `render` wins over `row[key]`.
 * `actions(row)`: optional trailing cell (buttons); row `onRowClick` skips
 * clicks that started inside it.
 *
 * Two mobile-only knobs, because a phone card is not a narrow table row:
 * `mobileColumns` lists the keys worth showing there (a 12-column row becomes
 * an unreadable wall of label/value pairs), and `hideActionsOnMobile` drops the
 * per-row icon buttons in favour of tapping the card — the actions then live on
 * the detail page, where there is room for them. Desktop ignores both.
 */
export default function KamdhenuDataTable({
  columns,
  rows,
  loading,
  // Search and paging are owned by `KamdhenuListPage` — see the note above the
  // return. `page` remains because the S.No column needs the offset.
  page,
  actions,
  onRowClick,
  mobileColumns,
  hideActionsOnMobile = false,
  emptyText = 'Nothing here yet.',
  /** Row selection for bulk actions. Opt-in: a page that passes no
   *  `onSelectionChange` renders exactly as it did before. `selectedIds` is a
   *  Set, so membership tests stay O(1) on a 1,000-row page. */
  selectedIds,
  onSelectionChange,
  /**
   * Serial number column. On by default — every list wants one.
   *
   * Numbering CONTINUES ACROSS PAGES: row 1 of page 3 at 20/page is 41, not 1.
   * A column that restarts at 1 on every page is not a serial number, it is a
   * row index, and it makes "row 7" meaningless the moment anyone pages.
   * `pageSize` is what makes that possible; a page that does not paginate can
   * leave it and `page` alone and the offset is simply 0.
   */
  showSerial = true,
  pageSize = 20,
}) {
  const selectable = typeof onSelectionChange === 'function';
  const selected = selectedIds || new Set();
  const colCount = columns.length + (actions ? 1 : 0) + (selectable ? 1 : 0) + (showSerial ? 1 : 0);
  // 0 when unpaginated, so an `?all=1` list still numbers from 1.
  const serialOffset = ((Math.max(1, page || 1)) - 1) * (pageSize || 0);

  // "Select all" applies to the rows ON SCREEN, not to every row matching the
  // filters — the checkbox is in the header of this page's table, so claiming
  // otherwise would be a lie. Clearing the whole selection is what the separate
  // "Delete all" action is for.
  const pageIds = rows.map((r) => r.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  const toggleRow = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange(next);
  };

  const toggleAllOnPage = () => {
    const next = new Set(selected);
    if (allOnPageSelected) pageIds.forEach((id) => next.delete(id));
    else pageIds.forEach((id) => next.add(id));
    onSelectionChange(next);
  };
  const isMobile = useKerpIsMobile();

  // Keep the caller's declared order rather than the order of `mobileColumns`,
  // so a card reads top-to-bottom the same way the table reads left-to-right.
  const cardColumns =
    isMobile && mobileColumns ? columns.filter((c) => mobileColumns.includes(c.key)) : columns;
  const showCardActions = actions && !hideActionsOnMobile;

  const cellValue = (c, row) => (c.render ? c.render(row) : row[c.key] ?? '—');

  const body = isMobile ? (
    // --- Mobile: card per row ---
    loading ? (
      <div className="kerp-cards">
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={`skel-${i}`} className="kerp-card">
            <span className="kerp-skel" />
            <span className="kerp-skel" style={{ maxWidth: 90 }} />
          </div>
        ))}
      </div>
    ) : rows.length === 0 ? (
      <div className="panel__empty">{emptyText}</div>
    ) : (
      <div className="kerp-cards">
        {rows.map((row, i) => (
          <div
            key={row.id}
            className={`kerp-card ${onRowClick ? 'kerp-card--click' : ''}`}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
          >
            {selectable && (
              <div className="kerp-card__row" onClick={(e) => e.stopPropagation()}>
                <span className="kerp-card__label">Select</span>
                <input
                  type="checkbox"
                  className="kerp-check"
                  checked={selected.has(row.id)}
                  onChange={() => toggleRow(row.id)}
                  aria-label="Select row"
                />
              </div>
            )}
            {/* Same serial as the desktop table, so a number quoted from one
                view means the same thing in the other. */}
            {showSerial && (
              <div className="kerp-card__row">
                <span className="kerp-card__label">S.No</span>
                <span className="kerp-card__value">{serialOffset + i + 1}</span>
              </div>
            )}
            {cardColumns.map((c) => (
              <div key={c.key} className="kerp-card__row">
                <span className="kerp-card__label">{c.label}</span>
                <span className="kerp-card__value">{cellValue(c, row)}</span>
              </div>
            ))}
            {showCardActions && (
              <div className="kerp-card__actions" onClick={(e) => e.stopPropagation()}>
                {actions(row)}
              </div>
            )}
          </div>
        ))}
      </div>
    )
  ) : (
    // --- Desktop: unchanged table ---
    <div className="table-wrap kerp-table__wrap">
      <table className="task-table kerp-table__table">
        <thead>
          <tr>
            {selectable && (
              <th className="kerp-table__check-head">
                <input
                  type="checkbox"
                  className="kerp-check"
                  checked={allOnPageSelected}
                  onChange={toggleAllOnPage}
                  aria-label="Select all rows on this page"
                />
              </th>
            )}
            {showSerial && <th className="kerp-table__sno-head">S.No</th>}
            {columns.map((c) => (
              <th key={c.key}>{c.label}</th>
            ))}
            {actions && <th className="kerp-table__actions-head" aria-label="Actions" />}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            Array.from({ length: SKELETON_ROWS }).map((_, i) => (
              <tr key={`skel-${i}`} className="kerp-table__skel-row">
                {Array.from({ length: colCount }).map((__, j) => (
                  <td key={j}>
                    <span className="kerp-skel" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr className="kerp-table__empty-row">
              <td colSpan={colCount}>
                <div className="panel__empty">{emptyText}</div>
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr
                key={row.id}
                className={onRowClick ? '' : 'kerp-table__row--static'}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {selectable && (
                  <td className="kerp-table__check-cell" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="kerp-check"
                      checked={selected.has(row.id)}
                      onChange={() => toggleRow(row.id)}
                      aria-label="Select row"
                    />
                  </td>
                )}
                {showSerial && <td className="kerp-table__sno">{serialOffset + i + 1}</td>}
                {columns.map((c) => (
                  <td key={c.key}>{cellValue(c, row)}</td>
                ))}
                {actions && (
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="table-actions">{actions(row)}</div>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  /**
   * The table is now JUST the table.
   *
   * Its search box and its prev/next footer both moved up into
   * `KamdhenuListPage`, which puts search on the action row and the pager
   * beside the record count — one row each, above the data. Keeping either here
   * would mean two search boxes and a pager split from the count it belongs
   * with.
   *
   * `page` and `pageSize` stay, and are still required: they are what makes the
   * S.No column continue across pages instead of restarting at 1.
   */
  return <div className="kerp-table">{body}</div>;
}
