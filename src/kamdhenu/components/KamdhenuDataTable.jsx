import { useEffect, useState } from 'react';
import { SearchIcon } from '../../components/icons.jsx';

const SKELETON_ROWS = 5;
const MOBILE_QUERY = '(max-width: 720px)';

/** True below 720px — the ERP lists swap their tables for stacked cards there.
 *  Exported for pages (e.g. Stock) that render their own tables. */
export function useKerpIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (e) => setMobile(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return mobile;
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
  page,
  totalPages,
  onPageChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search…',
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
}) {
  const selectable = typeof onSelectionChange === 'function';
  const selected = selectedIds || new Set();
  const colCount = columns.length + (actions ? 1 : 0) + (selectable ? 1 : 0);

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
        {rows.map((row) => (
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
            rows.map((row) => (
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

  return (
    <div className="kerp-table">
      {onSearchChange && (
        <div className="kerp-table__toolbar">
          <div className="kerp-table__search">
            <SearchIcon size={15} />
            <input
              className="input kerp-table__search-input"
              type="search"
              value={searchValue}
              placeholder={searchPlaceholder}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
        </div>
      )}

      {body}

      {onPageChange && totalPages > 1 && (
        <div className="kerp-table__foot">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={loading || page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </button>
          <span className="kerp-table__page">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={loading || page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
