import { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Three-step spreadsheet import: Upload → Validate → Import.
 *
 * ONE COMPONENT FOR EVERY MASTER. What differs between Materials and Equipment
 * is only *what a row means*, so that is all a caller supplies: the column
 * `spec`, a `validateRow` function, and an `onImportBatch` that sends one batch
 * to its own endpoint. Everything else — the stepper, the dropzone, the counts,
 * the batch-size control, the live progress — is identical and lives here.
 *
 * WHY THE THREE STEPS ARE SEPARATE, rather than one "upload and go":
 *   1. **Upload** parses only. A 50,000-row file takes a moment to read and the
 *      user should see it was accepted before anything else happens.
 *   2. **Validate** is read-only and writes nothing. Finding out that 40 rows
 *      have a duplicate code *before* the other 9,960 are committed is the
 *      difference between fixing a spreadsheet and unpicking a database.
 *   3. **Import** is the only step that writes, and it reports as it goes.
 *
 * `xlsx` is imported dynamically: it is ~800KB and only this component needs
 * it, so it must not sit in the bundle every page load — the same treatment
 * `jspdf` already gets in `kamdhenuExport.js`.
 */

const STEPS = ['Upload File', 'Validate', 'Import'];
const BATCH_CHOICES = [500, 1000, 2000, 3000, 4000, 5000];

/** Read the sheet into plain objects keyed by our own field names.
 *  Header matching is case- and space-insensitive so "Material Code",
 *  "material code" and "MATERIALCODE" all land on the same field — the one
 *  thing guaranteed to differ between a template we generate and a file a
 *  human has edited. */
const parseSheet = async (file, spec) => {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const raw = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

  const norm = (s) => String(s).toLowerCase().replace(/[\s_]+/g, '');
  const aliases = new Map();
  spec.forEach((col) => {
    aliases.set(norm(col.label), col.key);
    aliases.set(norm(col.key), col.key);
    (col.aliases || []).forEach((a) => aliases.set(norm(a), col.key));
  });

  return raw.map((row, i) => {
    // `__row` is the number Excel shows: +2 because row 1 is the header and
    // sheets are 1-based. Carried on the row itself so that a caller which
    // GROUPS rows (a work order is many lines) can still report the exact
    // sheet row an error came from, long after the flat index is gone.
    const out = { __row: i + 2 };
    Object.entries(row).forEach(([header, value]) => {
      const key = aliases.get(norm(header));
      if (key) out[key] = typeof value === 'string' ? value.trim() : value;
    });
    return out;
  });
};

export default function KamdhenuImportWizard({
  open,
  onClose,
  title = 'Import',
  /** [{ key, label, required?, aliases? }] — drives the template and header matching. */
  spec,
  /**
   * Optional. Turns the flat, validated rows into the units that are actually
   * imported, so batching can never split one apart.
   *
   * The flat masters need nothing here: one row IS one record. A work order is
   * many rows (one per ordered line) that together form ONE record, and
   * `slice(i, i + batchSize)` across a boundary would cut an order in half and
   * import it as two. With this supplied, the wizard slices the GROUPS.
   */
  groupRows,
  /** (row, index, seen) => string | null — an error message, or null when valid. */
  validateRow,
  /** (rows, batchSize) => Promise<{ imported, failed, errors }> for ONE batch. */
  onImportBatch,
  templateFileName = 'import-template.xlsx',
  /** Extra reference text under the template download (e.g. valid category names). */
  templateNote,
  onDone,
}) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [validation, setValidation] = useState(null); // { valid, invalid, errors }
  const [batchSize, setBatchSize] = useState(1000);
  const [progress, setProgress] = useState(null); // { done, total, success, failed }
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const reset = useCallback(() => {
    setStep(1);
    setFile(null);
    setRows([]);
    setError('');
    setValidation(null);
    setProgress(null);
    setResult(null);
    if (inputRef.current) inputRef.current.value = '';
  }, []);

  const close = () => {
    // Never close mid-write: rows are already committed and a half-reported
    // import is worse than waiting the extra second.
    if (progress && !result) return;
    reset();
    onClose?.();
  };

  const pickFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError('');
    setParsing(true);
    try {
      const parsed = await parseSheet(f, spec);
      if (!parsed.length) {
        setError('That file has no data rows.');
        setFile(null);
        setRows([]);
      } else {
        setFile(f);
        setRows(parsed);
      }
    } catch (err) {
      setError(err?.message || 'Could not read that file.');
      setFile(null);
      setRows([]);
    } finally {
      setParsing(false);
    }
  };

  /** Runs entirely in the browser and writes nothing. */
  const runValidation = () => {
    const errors = [];
    // Duplicates *within the file* are caught here; duplicates against rows
    // already in the database surface at import, where the constraint lives.
    const seen = new Set();
    rows.forEach((row, i) => {
      const message = validateRow(row, i, seen);
      if (message) errors.push({ row: i + 2, message });
    });
    setValidation({ valid: rows.length - errors.length, invalid: errors.length, errors });
    setStep(2);
  };

  const validRows = useMemo(() => {
    if (!validation) return [];
    const bad = new Set(validation.errors.map((e) => e.row));
    return rows.filter((_, i) => !bad.has(i + 2));
  }, [rows, validation]);

  /** What gets batched: one row each by default, or caller-defined groups. */
  const units = useMemo(
    () => (groupRows ? groupRows(validRows) : validRows),
    [groupRows, validRows]
  );

  const startImport = async () => {
    const total = units.length;
    setProgress({ done: 0, total, success: 0, failed: 0 });
    let success = 0;
    let failed = 0;
    const failures = [];
    for (let i = 0; i < total; i += batchSize) {
      const batch = units.slice(i, i + batchSize);
      try {
        // eslint-disable-next-line no-await-in-loop
        const res = await onImportBatch(batch, batchSize);
        success += res.imported || 0;
        failed += res.failed || 0;
        if (res.errors?.length) failures.push(...res.errors);
      } catch (err) {
        failed += batch.length;
        // No usable row number when a whole batch fails (and with grouping the
        // flat index is meaningless anyway) — say so rather than pointing at a
        // row that may have nothing wrong with it.
        failures.push({ row: null, message: err?.message || 'Batch failed' });
      }
      setProgress({ done: Math.min(i + batchSize, total), total, success, failed });
    }
    setResult({ total, success, failed, failures });
    onDone?.();
  };

  const downloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    // One example row so the file is self-explanatory: an empty sheet with only
    // headers leaves the user guessing at the expected format.
    const ws = XLSX.utils.aoa_to_sheet([
      spec.map((c) => c.label),
      spec.map((c) => c.example ?? ''),
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, templateFileName);
  };

  if (!open) return null;

  const pct = progress ? Math.round((progress.done / Math.max(progress.total, 1)) * 100) : 0;
  const batchCalls = Math.max(1, Math.ceil(validRows.length / batchSize));

  // Portaled: `.page` carries a `rise` animation whose transform creates a
  // containing block, so a fixed-position overlay rendered inside it anchors to
  // the page and scrolls with the content instead of covering the viewport.
  return createPortal(
    <div className="kimp__backdrop" onClick={close}>
      <div className="kimp" onClick={(e) => e.stopPropagation()}>
        <div className="kimp__head">
          <h2 className="kimp__title">{title}</h2>
          <button className="kimp__close" onClick={close} aria-label="Close" disabled={!!progress && !result}>
            ×
          </button>
        </div>

        <div className="kimp__steps">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const done = step > n;
            return (
              <div key={label} className={`kimp__step ${step === n ? 'is-active' : ''} ${done ? 'is-done' : ''}`}>
                <span className="kimp__step-dot">{done ? '✓' : n}</span>
                <span className="kimp__step-label">{label}</span>
                {i < STEPS.length - 1 && <span className="kimp__step-line" />}
              </div>
            );
          })}
        </div>

        <div className="kimp__body">
          {error && <div className="kerp-alert kerp-alert--error">{error}</div>}

          {step === 1 && (
            <>
              <h3 className="kimp__h">Upload Your File</h3>
              <p className="kimp__sub">
                Upload your .xlsx file. No validation happens at this stage — just upload and proceed.
              </p>

              {!file ? (
                <button className="kimp__drop" onClick={() => inputRef.current?.click()} disabled={parsing}>
                  <span className="kimp__drop-icon">▤</span>
                  <span className="kimp__drop-title">
                    {parsing ? 'Reading file…' : 'Click to upload .xlsx or .xls file'}
                  </span>
                  <span className="kimp__drop-note">Large files are read in your browser, not uploaded</span>
                </button>
              ) : (
                <>
                  <div className="kimp__file">
                    <span className="kimp__file-icon">▤</span>
                    <div className="kimp__file-meta">
                      <div className="kimp__file-name">{file.name}</div>
                      <div className="kimp__file-rows">{rows.length.toLocaleString()} rows detected</div>
                    </div>
                    <button className="kimp__file-clear" onClick={reset} aria-label="Remove file">
                      ×
                    </button>
                  </div>
                  <button className="kimp__primary kimp__primary--dark" onClick={runValidation}>
                    Run Validation Check →
                  </button>
                </>
              )}

              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xls"
                style={{ display: 'none' }}
                onChange={pickFile}
              />

              <div className="kimp__template">
                <span className="kimp__file-icon">▤</span>
                <div className="kimp__file-meta">
                  <div className="kimp__file-name">Need the import template?</div>
                  <div className="kimp__file-rows">
                    {templateNote || 'Download a pre-filled Excel template with the expected columns.'}
                  </div>
                </div>
                <button className="kimp__download" onClick={downloadTemplate}>
                  Download
                </button>
              </div>
            </>
          )}

          {step === 2 && validation && (
            <>
              <div className="kimp__row-between">
                <div>
                  <h3 className="kimp__h">Validation Results</h3>
                  <p className="kimp__sub">
                    Checked {rows.length.toLocaleString()} rows from <strong>{file?.name}</strong>
                  </p>
                </div>
                <button className="kimp__link" onClick={reset}>
                  ↺ Start Over
                </button>
              </div>

              <div className="kimp__stats">
                <div className="kimp__stat">
                  <div className="kimp__stat-value">{rows.length.toLocaleString()}</div>
                  <div className="kimp__stat-label">TOTAL ROWS</div>
                </div>
                <div className="kimp__stat kimp__stat--ok">
                  <div className="kimp__stat-value">{validation.valid.toLocaleString()}</div>
                  <div className="kimp__stat-label">VALID</div>
                </div>
                <div className={`kimp__stat ${validation.invalid ? 'kimp__stat--bad' : ''}`}>
                  <div className="kimp__stat-value">{validation.invalid.toLocaleString()}</div>
                  <div className="kimp__stat-label">INVALID</div>
                </div>
              </div>

              <div className="kimp__bar">
                <span
                  className="kimp__bar-fill"
                  style={{ width: `${Math.round((validation.valid / Math.max(rows.length, 1)) * 100)}%` }}
                />
              </div>

              {validation.invalid > 0 && (
                <div className="kimp__errors">
                  <div className="kimp__errors-head">
                    {validation.invalid.toLocaleString()} row{validation.invalid === 1 ? '' : 's'} will be skipped
                  </div>
                  <ul className="kimp__errors-list">
                    {validation.errors.slice(0, 50).map((e) => (
                      <li key={e.row}>
                        <strong>Row {e.row}</strong> — {e.message}
                      </li>
                    ))}
                  </ul>
                  {validation.errors.length > 50 && (
                    <div className="kimp__errors-more">…and {validation.errors.length - 50} more</div>
                  )}
                </div>
              )}

              {validation.valid > 0 ? (
                <>
                  <div className="kimp__ready">✓ {validation.valid.toLocaleString()} records ready to import</div>
                  <button className="kimp__primary" onClick={() => setStep(3)}>
                    Proceed to Import {validation.valid.toLocaleString()} Records →
                  </button>
                </>
              ) : (
                <div className="kerp-alert kerp-alert--error">
                  No valid rows to import. Fix the file and start over.
                </div>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <div className="kimp__row-between">
                <div>
                  <h3 className="kimp__h">Import Records</h3>
                  <p className="kimp__sub">
                    Ready to import <strong>{validRows.length.toLocaleString()}</strong> valid records
                  </p>
                </div>
                {!progress && (
                  <button className="kimp__link" onClick={() => setStep(2)}>
                    ← Back
                  </button>
                )}
              </div>

              {!progress && (
                <>
                  <div className="kimp__panel">
                    <div className="kimp__row-between">
                      <div>
                        <div className="kimp__panel-title">Batch Size</div>
                        <div className="kimp__sub">Larger batches = fewer DB calls = faster import</div>
                      </div>
                      <div className="kimp__panel-value">{batchSize.toLocaleString()}</div>
                    </div>
                    <input
                      className="kimp__range"
                      type="range"
                      min={500}
                      max={5000}
                      step={500}
                      value={batchSize}
                      onChange={(e) => setBatchSize(Number(e.target.value))}
                    />
                    <div className="kimp__range-ends">
                      <span>500 (slower, safer)</span>
                      <span>5,000 (fastest)</span>
                    </div>
                    <div className="kimp__chips">
                      {BATCH_CHOICES.map((n) => (
                        <button
                          key={n}
                          className={`kimp__chip ${batchSize === n ? 'is-active' : ''}`}
                          onClick={() => setBatchSize(n)}
                        >
                          {n.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="kimp__stats kimp__stats--2">
                    <div className="kimp__stat kimp__stat--ok">
                      <div className="kimp__stat-label kimp__stat-label--top">Valid Records</div>
                      <div className="kimp__stat-value">{validRows.length.toLocaleString()}</div>
                      <div className="kimp__stat-note">Will be imported</div>
                    </div>
                    <div className="kimp__stat">
                      <div className="kimp__stat-label kimp__stat-label--top">DB Calls Needed</div>
                      <div className="kimp__stat-value">{batchCalls.toLocaleString()}</div>
                      <div className="kimp__stat-note">at batch size {batchSize.toLocaleString()}</div>
                    </div>
                  </div>

                  <button className="kimp__primary" onClick={startImport} disabled={!validRows.length}>
                    Start Import — {validRows.length.toLocaleString()} Records
                  </button>
                </>
              )}

              {progress && (
                <div className="kimp__panel">
                  <div className="kimp__row-between">
                    <div className="kimp__panel-title">
                      {result ? '✓ Import Complete' : 'Importing…'}
                    </div>
                    <div className="kimp__panel-value">{pct}%</div>
                  </div>
                  <div className="kimp__bar">
                    <span className="kimp__bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="kimp__stats kimp__stats--4">
                    <div className="kimp__stat">
                      <div className="kimp__stat-value">{progress.total.toLocaleString()}</div>
                      <div className="kimp__stat-label">Total</div>
                    </div>
                    <div className="kimp__stat kimp__stat--ok">
                      <div className="kimp__stat-value">{progress.success.toLocaleString()}</div>
                      <div className="kimp__stat-label">Success</div>
                    </div>
                    <div className={`kimp__stat ${progress.failed ? 'kimp__stat--bad' : ''}`}>
                      <div className="kimp__stat-value">{progress.failed.toLocaleString()}</div>
                      <div className="kimp__stat-label">Failed</div>
                    </div>
                    <div className="kimp__stat kimp__stat--wait">
                      <div className="kimp__stat-value">
                        {Math.max(progress.total - progress.done, 0).toLocaleString()}
                      </div>
                      <div className="kimp__stat-label">Pending</div>
                    </div>
                  </div>
                </div>
              )}

              {result && (
                <>
                  <div className={`kimp__ready ${result.failed ? 'kimp__ready--warn' : ''}`}>
                    {result.failed ? '!' : '✓'} Import complete!
                    <div className="kimp__ready-sub">
                      {result.success.toLocaleString()} record{result.success === 1 ? '' : 's'} imported
                      {result.failed ? `, ${result.failed.toLocaleString()} failed` : ' successfully'}
                    </div>
                  </div>

                  {result.failures?.length > 0 && (
                    <div className="kimp__errors">
                      <div className="kimp__errors-head">Rows that could not be imported</div>
                      <ul className="kimp__errors-list">
                        {result.failures.slice(0, 50).map((e, i) => (
                          <li key={`${e.row}-${i}`}>
                            {/* A whole-batch failure has no single row to
                                blame — showing "Row null" would be worse than
                                showing just the reason. */}
                            {e.row ? <strong>Row {e.row}</strong> : <strong>Import</strong>} — {e.message}
                          </li>
                        ))}
                      </ul>
                      {result.failures.length > 50 && (
                        <div className="kimp__errors-more">…and {result.failures.length - 50} more</div>
                      )}
                    </div>
                  )}

                  <div className="kimp__actions">
                    <button className="kimp__secondary" onClick={reset}>
                      ↺ Import Another File
                    </button>
                    <button className="kimp__primary kimp__primary--dark" onClick={close}>
                      Done
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
