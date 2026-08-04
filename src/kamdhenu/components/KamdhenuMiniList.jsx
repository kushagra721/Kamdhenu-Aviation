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
export default function KamdhenuMiniList({ columns, rows, rowKey, emptyText = 'Nothing to show.' }) {
  const isMobile = useKerpIsMobile();

  if (!rows || rows.length === 0) return <div className="panel__empty">{emptyText}</div>;

  const cell = (c, row) => (c.render ? c.render(row) : row[c.key] ?? '—');
  const keyFor = (row, i) => (rowKey ? rowKey(row, i) : row.id ?? i);

  if (isMobile) {
    return (
      <div className="kerp-minicards">
        {rows.map((row, i) => (
          <div className="kerp-minicard" key={keyFor(row, i)}>
            {columns.map((c) => (
              <div className="kerp-minicard__row" key={c.key}>
                <span className="kerp-minicard__label">{c.label}</span>
                <span className="kerp-minicard__value">{cell(c, row)}</span>
              </div>
            ))}
          </div>
        ))}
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
          {rows.map((row, i) => (
            <tr key={keyFor(row, i)} className="kerp-table__row--static">
              {columns.map((c) => (
                <td key={c.key} className={c.strong ? 'task-table__name' : undefined}>
                  {cell(c, row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
