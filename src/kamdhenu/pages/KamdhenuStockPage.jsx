import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { useKerpIsMobile, useKerpIsShellMobile } from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import { fmtQty } from '../components/kamdhenuFormat.js';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';

const STOCK_TAG = {
  OK: 'tag--success',
  LOW: 'kerp-tag--warn',
  OUT_OF_STOCK: 'kerp-tag--danger',
};

const EXPORT_COLUMNS = [
  { key: 'materialName', label: 'Material' },
  { key: 'materialCode', label: 'Code' },
  { key: 'siteName', label: 'Site', value: (r) => r.siteName || 'All sites' },
  { key: 'inQty', label: 'IN Qty' },
  { key: 'outQty', label: 'OUT Qty' },
  { key: 'currentQty', label: 'Stock Qty' },
  { key: 'status', label: 'Status' },
];

export default function KamdhenuStockPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();
  // Two breakpoints, two questions: `isMobile` (720) decides table-vs-cards,
  // `shellMobile` (900) decides whether the shared header is carrying search —
  // this page hand-rolls both, so keying them off one hook put a second search
  // field on screen beside the header's icon on a tablet.
  const isMobile = useKerpIsMobile();
  const shellMobile = useKerpIsShellMobile();
  const admin = useSelector(selectKamdhenuAdmin);
  const isStaff = admin?.role && admin.role !== 'ADMIN';

  const [sites, setSites] = useState([]);
  const [pos, setPos] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const [siteId, setSiteId] = useState(isStaff ? admin?.siteId || '' : '');
  const [poId, setPoId] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [outOnly, setOutOnly] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [sRes, poRes] = await Promise.all([
          kamdhenuApi.sites.listAll(),
          kamdhenuApi.purchaseOrders.listAll(),
        ]);
        if (cancelled) return;
        setSites(sRes.sites || []);
        setPos(poRes.purchaseOrders || []);
      } catch {
        /* the filter dropdowns just stay empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await kamdhenuApi.stock({ siteId, poId, q, outOnly: outOnly ? 1 : undefined });
        if (!cancelled) setRows(res.stock || []);
      } catch (err) {
        if (!cancelled) toast.error(err.message || 'Could not load stock');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId, poId, q, outOnly]);

  const showSiteColumn = !siteId && !poId;
  const outRows = rows.filter((r) => r.status !== 'OK');

  const filters = (
    <>
      <div className="field">
        <label className="field__label">Site</label>
        {/* The leading empty-value entry is what clears the filter again. */}
        <KamdhenuSelect
          value={siteId}
          onChange={setSiteId}
          options={[{ value: '', label: 'All sites' }, ...sites.map((s) => ({ value: s.id, label: s.siteName }))]}
          placeholder="All sites"
          disabled={isStaff}
        />
      </div>
      <div className="field">
        <label className="field__label">Work Order</label>
        <KamdhenuSelect
          value={poId}
          onChange={setPoId}
          options={[
            { value: '', label: 'All work orders' },
            ...pos.map((p) => ({ value: p.id, label: `${p.poNumber} — ${p.siteName}` })),
          ]}
          placeholder="All work orders"
        />
      </div>
      {/* Desktop keeps its inline Search field; on mobile the header's search
          icon drives the same `search` state, so this row is redundant there. */}
      {!shellMobile && (
        <div className="field">
          <label className="field__label">Search</label>
          <input
            className="input"
            type="search"
            placeholder="Material name or code…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}
      <label className="kerp-filter-bar__check">
        <input type="checkbox" checked={outOnly} onChange={(e) => setOutOnly(e.target.checked)} />
        Out of stock only
      </label>
    </>
  );

  return (
    <KamdhenuListPage
      title="Material Stock"
      subtitle="Live stock position — Material IN adds, Material OUT consumes."
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Material name or code…"
      count={loading ? null : rows.length}
      countLabel="Materials"
      filters={filters}
      filterCount={[siteId, poId, outOnly].filter(Boolean).length}
      onClearFilters={() => {
        // A staff member's site is fixed by their assignment — clearing it
        // would show them sites they aren't on.
        if (!isStaff) setSiteId('');
        setPoId('');
        setOutOnly(false);
      }}
      exportConfig={{
        filename: 'material-stock',
        title: 'Material Stock',
        columns: EXPORT_COLUMNS,
        // Stock is unpaginated, so the loaded rows already are the full set.
        rows,
        disabled: loading,
      }}
      afterFilters={
        !loading && outRows.length > 0 ? (
          <div className="kerp-low-banner" role="alert">
            <span className="kerp-low-banner__title">Out of Stock</span>
            <span className="kerp-low-banner__names">
              {outRows.map((r) => `${r.materialName}${r.siteName ? ` (${r.siteName})` : ''}`).join(', ')}
            </span>
          </div>
        ) : null
      }
    >
      {/* `.kerp-table`, NOT `.panel`. This table is hand-rolled (see the note on
          the rows below), so it has to reproduce the shared table's wrapper by
          hand — and it was wrapped in a panel instead, whose own padding and
          border sat inside the table's, leaving this one list visibly inset
          from every other. Structure now matches `KamdhenuDataTable` exactly:
          .kerp-table > .table-wrap.kerp-table__wrap > table.task-table.kerp-table__table */}
      <div className="kerp-table">
        {/* The loading and empty states need the card surface too. `.panel__empty`
            supplies only vertical padding — it used to sit on the panel that
            wrapped this whole block, and with that gone it would float on the
            page background while every other page shows its empty state inside
            the bordered table. */}
        {loading ? (
          <div className="table-wrap kerp-table__wrap kerp-table__state">
            <div className="panel__empty">
              <span className="spinner" /> Loading stock…
            </div>
          </div>
        ) : rows.length === 0 ? (
          <div className="table-wrap kerp-table__wrap kerp-table__state">
            <div className="panel__empty">No stock rows match these filters.</div>
          </div>
        ) : isMobile ? (
          // Mobile: card per stock row — same data, no horizontal scroll.
          <div className="kerp-cards">
            {rows.map((r) => (
              <div key={`${r.materialId}-${r.siteId || 'all'}`} className="kerp-card">
                <div className="kerp-card__row">
                  <span className="kerp-card__label">Material</span>
                  <span className="kerp-card__value task-table__name">{r.materialName}</span>
                </div>
                <div className="kerp-card__row">
                  <span className="kerp-card__label">Code</span>
                  <span className="kerp-card__value">{r.materialCode || '—'}</span>
                </div>
                {showSiteColumn && (
                  <div className="kerp-card__row">
                    <span className="kerp-card__label">Site</span>
                    <span className="kerp-card__value">{r.siteName || 'All sites'}</span>
                  </div>
                )}
                <div className="kerp-card__row">
                  <span className="kerp-card__label">IN Qty</span>
                  <span className="kerp-card__value">{fmtQty(r.inQty)}</span>
                </div>
                <div className="kerp-card__row">
                  <span className="kerp-card__label">OUT Qty</span>
                  <span className="kerp-card__value">{fmtQty(r.outQty)}</span>
                </div>
                <div className="kerp-card__row">
                  <span className="kerp-card__label">Stock Quantity</span>
                  <span className="kerp-card__value">{fmtQty(r.currentQty)}</span>
                </div>
                <div className="kerp-card__row">
                  <span className="kerp-card__label">Status</span>
                  <span className="kerp-card__value">
                    <span className={`tag ${STOCK_TAG[r.status] || ''}`}>{r.status}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="table-wrap kerp-table__wrap">
            <table className="task-table kerp-table__table">
              <thead>
                <tr>
                  <th className="kerp-table__sno-head">S.No</th>
                  <th>Material</th>
                  <th>Code</th>
                  {showSiteColumn && <th>Site</th>}
                  <th>IN Qty</th>
                  <th>OUT Qty</th>
                  <th>Stock Quantity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  /* Stock is a DERIVED view (IN − OUT from the ledger) — there
                     is no stock record to edit or delete, so the row opens the
                     MATERIAL it reports on, which does have a detail page.
                     This table is hand-rolled rather than `KamdhenuDataTable`,
                     so the S.No column and the row click are added here too. */
                  <tr
                    key={`${r.materialId}-${r.siteId || 'all'}`}
                    className={r.materialId ? '' : 'kerp-table__row--static'}
                    onClick={r.materialId ? () => navigate(`/kamdhenu/materials/${r.materialId}`) : undefined}
                  >
                    <td className="kerp-table__sno">{i + 1}</td>
                    <td className="task-table__name">{r.materialName}</td>
                    <td>{r.materialCode || '—'}</td>
                    {showSiteColumn && <td>{r.siteName || 'All sites'}</td>}
                    <td>{fmtQty(r.inQty)}</td>
                    <td>{fmtQty(r.outQty)}</td>
                    <td>{fmtQty(r.currentQty)}</td>
                    <td>
                      <span className={`tag ${STOCK_TAG[r.status] || ''}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </KamdhenuListPage>
  );
}
