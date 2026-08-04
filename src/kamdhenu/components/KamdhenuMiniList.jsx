import { useKerpIsMobile } from './KamdhenuDataTable.jsx';

/**
 * Small read-only list used inside dashboard/detail panels.
 *
 * Desktop renders the same compact table it always did. Mobile renders one
 * card per row with `label: value` pairs, because these tables have 4–5
 * columns and were overflowing their panel on a phone.
 *
 * Unlike `KamdhenuDataTable` this has no search, paging or row actions — it's
 * for the fixed, already-fetched slices a panel shows. Same `columns` shape
 * though (`{ key, label, render? }`), so moving a list between the two is a
 * rename.
 */
export default function KamdhenuMiniList({
  columns,
  rows,
  rowKey,
  /** Optional rollup ("Total") row. Same shape as a data row; rendered as a
   *  highlighted last table row on desktop and as its own emphasised card on
   *  mobile, where a table footer has nowhere to live. */
  footer,
  emptyText = 'Nothing to show.',
}) {
  const isMobile = useKerpIsMobile();

  if ((!rows || rows.length === 0) && !footer) return <div className="panel__empty">{emptyText}</div>;

  const list = rows || [];
  const cell = (c, row) => (c.render ? c.render(row) : row[c.key] ?? '—');
  const keyFor = (row, i) => (rowKey ? rowKey(row, i) : row.id ?? i);

  if (isMobile) {
    return (
      <div className="kerp-minicards">
        {list.map((row, i) => (
          <div className="kerp-minicard" key={keyFor(row, i)}>
            {columns.map((c) => (
              <div className="kerp-minicard__row" key={c.key}>
                <span className="kerp-minicard__label">{c.label}</span>
                <span className="kerp-minicard__value">{cell(c, row)}</span>
              </div>
            ))}
          </div>
        ))}
        {footer && (
          <div className="kerp-minicard kerp-minicard--total">
            {columns.map((c) => (
              <div className="kerp-minicard__row" key={c.key}>
                <span className="kerp-minicard__label">{c.label}</span>
                <span className="kerp-minicard__value">{cell(c, footer)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="table-wrap kerp-mini-table">
      <table className="task-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((row, i) => (
            <tr key={keyFor(row, i)} className="kerp-table__row--static">
              {columns.map((c) => (
                <td key={c.key} className={c.strong ? 'task-table__name' : undefined}>
                  {cell(c, row)}
                </td>
              ))}
            </tr>
          ))}
          {footer && (
            <tr className="kerp-table__row--static kerp-rollup-row">
              {columns.map((c) => (
                <td key={c.key} className={c.strong ? 'task-table__name' : undefined}>
                  {cell(c, footer)}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
