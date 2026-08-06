import { useState } from 'react';
import { exportCsv, printTable } from './kamdhenuExport.js';
import { useKamdhenuToast } from './KamdhenuToast.jsx';
import { DownloadIcon } from '../../components/icons.jsx';

/**
 * Export Excel / Export PDF for a list page.
 *
 * **`fetchRows` is the important prop.** Every paginated list holds only the
 * current page in state, so exporting `rows` would silently produce a file with
 * 20 of 500 records — and it would look successful. A page therefore passes
 * `fetchRows`, which re-requests the same query unpaginated (`listAll`, i.e.
 * `?all=1`) with the filters currently applied, so the file matches what the
 * user is looking at rather than what happens to be on screen.
 *
 * `rows` alone is enough for the unpaginated pages (Stock, Equipment Progress),
 * where the page already holds everything.
 *
 * Note the server caps `?all=1` at `MAX_UNBOUNDED_ROWS`; the toast says so when
 * a fetch comes back at the cap, because a truncated export that claims to be
 * complete is worse than no export.
 */
const CAP = 1000;

export default function KamdhenuExportButtons({
  filename,
  title,
  columns,
  rows,
  fetchRows,
  disabled = false,
  /** One "Export" button with an Excel/PDF menu instead of two side-by-side
   *  buttons — for the unified action toolbar, where every other action is a
   *  single button and two export buttons would unbalance the row. Pages that
   *  do not opt in keep the original pair. */
  compact = false,
}) {
  const toast = useKamdhenuToast();
  const [busy, setBusy] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const run = async (kind) => {
    setBusy(kind);
    try {
      const data = fetchRows ? await fetchRows() : rows || [];
      if (!data.length) {
        toast.error('Nothing to export for these filters');
        return;
      }
      if (kind === 'csv') await exportCsv(filename, columns, data);
      else await printTable(title, columns, data);
      if (data.length >= CAP) {
        toast.error(`Export capped at ${CAP.toLocaleString()} rows — narrow the filters for the rest`);
      }
    } catch (err) {
      toast.error(err.message || 'Could not export');
    } finally {
      setBusy('');
    }
  };

  if (compact) {
    return (
      <div className="kerp-export kerp-export--compact">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          disabled={disabled || !!busy}
          onClick={() => setMenuOpen((o) => !o)}
        >
          {busy ? <span className="spinner" /> : <DownloadIcon size={15} />} Export
        </button>
        {menuOpen && (
          <>
            {/* A transparent full-screen layer closes the menu on any outside
                click without a document listener that would also have to
                un-register itself. */}
            <button
              type="button"
              className="kerp-export__scrim"
              aria-label="Close export menu"
              onClick={() => setMenuOpen(false)}
            />
            <div className="kerp-export__menu">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  run('csv');
                }}
              >
                Excel (.csv)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  run('pdf');
                }}
              >
                PDF
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="kerp-export">
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={disabled || !!busy}
        onClick={() => run('csv')}
      >
        {busy === 'csv' ? <span className="spinner" /> : <DownloadIcon size={15} />}
        <span className="kerp-export__word">Export </span>Excel
      </button>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={disabled || !!busy}
        onClick={() => run('pdf')}
      >
        {busy === 'pdf' ? <span className="spinner" /> : <DownloadIcon size={15} />}
        <span className="kerp-export__word">Export </span>PDF
      </button>
    </div>
  );
}
