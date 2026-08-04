import { useEffect, useState } from 'react';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuProgress from '../components/KamdhenuProgress.jsx';
import KamdhenuMiniList from '../components/KamdhenuMiniList.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';

const CARDS = [
  { key: 'totalSites', label: 'Total Sites', accent: 'indigo' },
  { key: 'totalPurchaseOrders', label: 'Total Work Orders', accent: 'violet' },
  { key: 'totalEquipment', label: 'Total Equipment', accent: 'indigo' },
  { key: 'totalMaterials', label: 'Total Materials', accent: 'emerald' },
  { key: 'totalMembers', label: 'Total Members', accent: 'emerald' },
  { key: 'totalJobWorks', label: 'Total Job Works', accent: 'violet' },
  { key: 'outOfStockMaterials', label: 'Out of Stock Materials', accent: 'amber' },
  { key: 'pendingPoQty', label: 'Pending WO Quantity', accent: 'amber', format: fmtQty },
];

export default function KamdhenuDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  /**
   * The dashboard is the heaviest read in the app, so it is the first thing to
   * fail when the database is momentarily out of connection slots — the user
   * saw a bare "Internal server error" on a page that would have worked a second
   * later. A 5xx is retried twice with a short backoff before anything is shown.
   *
   * Only server-side (5xx) and network failures are retried. A 4xx is a real
   * answer — unauthorised, forbidden — and retrying it just delays the message.
   */
  const load = async (attempt = 0) => {
    if (attempt === 0) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await kamdhenuApi.dashboard();
      setData(res);
      setError('');
      setLoading(false);
    } catch (err) {
      const transient = !err.status || err.status >= 500;
      if (transient && attempt < 2) {
        setTimeout(() => load(attempt + 1), 600 * (attempt + 1));
        return;
      }
      setError(err.message || 'Could not load the dashboard');
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <div className="page">
        <div className="stat-grid">
          {CARDS.slice(0, 4).map((c) => (
            <div key={c.key} className={`stat-card stat-card--${c.accent}`}>
              <div className="stat-card__value">
                <span className="kerp-skel kerp-skel--stat" />
              </div>
              <div className="stat-card__label">{c.label}</div>
            </div>
          ))}
        </div>
        <div className="panel">
          <div className="panel__empty">
            <span className="spinner" /> Loading dashboard…
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="panel">
          <div className="alert alert--error">{error}</div>
          {/* Wrapped, not passed directly: `onClick={load}` would hand the
              click event in as `attempt`. */}
          <button type="button" className="btn btn--sm" onClick={() => load()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const cards = data?.cards || {};
  const recentJobWorks = data?.recentJobWorks || [];
  const outOfStockMaterials = data?.outOfStockMaterials || [];
  const latestPoStatus = data?.latestPoStatus || [];
  const siteWiseProgress = data?.siteWiseProgress || [];

  return (
    <div className="page">
      <div className="page__head">
        <h1 className="page__title">Dashboard</h1>
        <p className="page__subtitle">Kamdhenu Construction — job work progress at a glance.</p>
      </div>

      <div className="stat-grid kerp-stat-grid">
        {CARDS.map((c) => (
          <div key={c.key} className={`stat-card stat-card--${c.accent}`}>
            <div className="stat-card__value">
              {c.format ? c.format(cards[c.key] ?? 0) : cards[c.key] ?? 0}
            </div>
            <div className="stat-card__label">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="dash-grid">
        <section className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Recent Job Works</h2>
          </div>
          <KamdhenuMiniList
            rows={recentJobWorks}
            rowKey={(jw, i) => jw.id || `${jw.jwNumber}-${i}`}
            emptyText="No job work entries yet."
            columns={[
              { key: 'jwNumber', label: 'JW No.', strong: true },
              { key: 'workDate', label: 'Date', render: (jw) => fmtDate(jw.workDate) },
              { key: 'siteName', label: 'Site', render: (jw) => jw.siteName || '—' },
              { key: 'equipmentName', label: 'Equipment', render: (jw) => jw.equipmentName || '—' },
              { key: 'doneQty', label: 'Done Qty', render: (jw) => fmtQty(jw.doneQty) },
            ]}
          />
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Out of Stock Materials</h2>
          </div>
          <KamdhenuMiniList
            rows={outOfStockMaterials}
            rowKey={(r, i) => `${r.materialId}-${r.siteId || i}`}
            emptyText="Every material has stock in hand."
            columns={[
              { key: 'materialName', label: 'Material', strong: true },
              { key: 'siteName', label: 'Site', render: (r) => r.siteName || 'All sites' },
              { key: 'currentQty', label: 'Stock', render: (r) => fmtQty(r.currentQty) },
              { key: 'status', label: 'Status', render: () => <span className="tag kerp-tag--danger">OUT</span> },
            ]}
          />
        </section>
      </div>

      <div className="dash-grid">
        <section className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Latest Work Order Status</h2>
          </div>
          <KamdhenuMiniList
            rows={latestPoStatus}
            rowKey={(po, i) => po.id || `${po.poNumber}-${i}`}
            emptyText="No work orders yet."
            columns={[
              { key: 'poNumber', label: 'WO No', strong: true },
              { key: 'siteName', label: 'Site', render: (po) => po.siteName || '—' },
              { key: 'totalQty', label: 'WO Qty', render: (po) => fmtQty(po.totalQty) },
              { key: 'totalDoneQty', label: 'Done Qty', render: (po) => fmtQty(po.totalDoneQty) },
              { key: 'donePercent', label: 'Progress', render: (po) => <KamdhenuProgress percent={po.donePercent} /> },
            ]}
          />
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Site Wise Progress</h2>
          </div>
          <KamdhenuMiniList
            rows={siteWiseProgress}
            rowKey={(s2, i) => s2.siteId || i}
            emptyText="No site progress yet."
            columns={[
              { key: 'siteName', label: 'Site', strong: true, render: (r) => r.siteName || '—' },
              { key: 'totalQty', label: 'Total Qty', render: (r) => fmtQty(r.totalQty) },
              { key: 'doneQty', label: 'Done Qty', render: (r) => fmtQty(r.doneQty) },
              { key: 'donePercent', label: 'Progress', render: (r) => <KamdhenuProgress percent={r.donePercent} /> },
            ]}
          />
        </section>
      </div>
    </div>
  );
}
