import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';
import { EyeIcon, TrashIcon } from '../../components/icons.jsx';

/** Export mirrors the on-screen table, flattened to text — no JSX, since these
 *  same columns feed both the CSV and the print view. */
const EXPORT_COLUMNS = [
  { key: 'jwNumber', label: 'JW No' },
  { key: 'workDate', label: 'Date', value: (r) => fmtDate(r.workDate) },
  { key: 'siteName', label: 'Site' },
  { key: 'poNumber', label: 'Work Order No' },
  { key: 'equipmentName', label: 'Equipment' },
  { key: 'startQty', label: 'Start Qty', value: (r) => fmtQty(r.startQty) },
  { key: 'doneQty', label: 'Done Qty', value: (r) => fmtQty(r.doneQty) },
  { key: 'pendingQty', label: 'Pending Qty', value: (r) => fmtQty(r.pendingQty) },
  {
    key: 'units',
    label: 'Units',
    value: (r) => `${fmtQty(r.unitsDone ?? r.doneQty)}/${fmtQty(r.unitsTotal ?? r.startQty)} done`,
  },
  { key: 'doneDate', label: 'Done Date', value: (r) => (r.doneDate ? fmtDate(r.doneDate) : '') },
  { key: 'days', label: 'Days' },
  { key: 'status', label: 'Status', value: (r) => (r.status === 'DONE' ? 'Done' : 'In Progress') },
];

const statusTag = (status) =>
  status === 'DONE' ? (
    <span className="tag tag--success">Done</span>
  ) : (
    <span className="tag kerp-tag--warn">In Progress</span>
  );

export default function KamdhenuJobWorkListPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  // Same shape and same rule as the Equipment Progress cards: a breakdown of
  // the current site / work order / equipment / date selection, NOT narrowed by
  // the status filter — so the cards can tell you something is waiting under
  // the status you are not looking at.
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  const [sites, setSites] = useState([]);
  const [pos, setPos] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [siteId, setSiteId] = useState('');
  const [poId, setPoId] = useState('');
  // Item-wise filter. The API already understood `equipmentId` (see
  // `listJobWorks`); only the control was missing.
  const [equipmentId, setEquipmentId] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Drives the badge on the header's filter icon — search isn't counted,
  // since it has its own icon and its own visible state.
  const activeFilterCount = [siteId, poId, equipmentId, status, from, to].filter(Boolean).length;
  const clearFilters = () => {
    setSiteId('');
    setPoId('');
    setEquipmentId('');
    setStatus('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [sRes, poRes, eqRes] = await Promise.all([
          kamdhenuApi.sites.listAll(),
          kamdhenuApi.purchaseOrders.listAll(),
          kamdhenuApi.equipment.listAll(),
        ]);
        if (cancelled) return;
        setSites(sRes.sites || []);
        setPos(poRes.purchaseOrders || []);
        setEquipment(eqRes.equipment || []);
      } catch {
        /* the filter dropdowns just stay empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);


  // Holds the in-flight list request so a newer one can cancel it: the
  // pages fire a request per (debounced) keystroke, and without this a slow
  // earlier reply can land last and overwrite the newer results.
  const abortRef = useRef(null);
  const load = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const res = await kamdhenuApi.jobWorks.list(
        { page, q, siteId, poId, equipmentId, status, from, to },
        { signal: controller.signal }
      );
      setRows(res.jobWorks || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
      setStats(res.stats || null);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not load job works');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, siteId, poId, equipmentId, status, from, to]);

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.jobWorks.remove(deleting.id);
      toast.success('Job work entry deleted');
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete the job work entry');
    } finally {
      setDeleteBusy(false);
    }
  };

  const columns = [
    { key: 'jwNumber', label: 'JW No', render: (r) => <span className="task-table__name">{r.jwNumber}</span> },
    { key: 'workDate', label: 'Date', render: (r) => fmtDate(r.workDate) },
    { key: 'siteName', label: 'Site' },
    { key: 'poNumber', label: 'Work Order No' },
    { key: 'equipmentName', label: 'Equipment' },
    { key: 'startQty', label: 'Start Qty', render: (r) => fmtQty(r.startQty) },
    { key: 'doneQty', label: 'Done Qty', render: (r) => fmtQty(r.doneQty) },
    { key: 'pendingQty', label: 'Pending Qty', render: (r) => fmtQty(r.pendingQty) },
    {
      key: 'units',
      label: 'Units',
      render: (r) => `${fmtQty(r.unitsDone ?? r.doneQty)}/${fmtQty(r.unitsTotal ?? r.startQty)} done`,
    },
    { key: 'doneDate', label: 'Done Date', render: (r) => (r.doneDate ? fmtDate(r.doneDate) : '—') },
    { key: 'days', label: 'Days' },
    { key: 'status', label: 'Status', render: (r) => statusTag(r.status) },
  ];

  // Every filter's option list leads with an EMPTY-VALUE entry ("All sites",
  // "All") — that is what the user picks to clear it again. A `placeholder`
  // cannot be selected, so dropping it would make a filter one-way.
  const siteOptions = [{ value: '', label: 'All sites' }, ...sites.map((s) => ({ value: s.id, label: s.siteName }))];
  const poOptions = [
    { value: '', label: 'All work orders' },
    ...pos.map((p) => ({ value: p.id, label: `${p.poNumber} — ${p.siteName}` })),
  ];
  const equipmentOptions = [
    { value: '', label: 'All equipment' },
    ...equipment.map((eq) => ({ value: eq.id, label: eq.equipmentName })),
  ];
  const statusOptions = [
    { value: '', label: 'All' },
    { value: 'IN_PROGRESS', label: 'In Progress' },
    { value: 'DONE', label: 'Done' },
  ];

  const filters = (
    <>
      <div className="field">
        <label className="field__label">Site</label>
        <KamdhenuSelect
          value={siteId}
          onChange={(v) => {
            setSiteId(v);
            setPage(1);
          }}
          options={siteOptions}
          placeholder="All sites"
        />
      </div>
      <div className="field">
        <label className="field__label">Work Order</label>
        <KamdhenuSelect
          value={poId}
          onChange={(v) => {
            setPoId(v);
            setPage(1);
          }}
          options={poOptions}
          placeholder="All work orders"
        />
      </div>
      <div className="field">
        <label className="field__label">Equipment</label>
        <KamdhenuSelect
          value={equipmentId}
          onChange={(v) => {
            setEquipmentId(v);
            setPage(1);
          }}
          options={equipmentOptions}
          placeholder="All equipment"
        />
      </div>
      <div className="field">
        <label className="field__label">Status</label>
        <KamdhenuSelect
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={statusOptions}
          placeholder="All"
        />
      </div>
      <div className="field">
        <label className="field__label">From</label>
        <input
          className="input"
          type="date"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <div className="field">
        <label className="field__label">To</label>
        <input
          className="input"
          type="date"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
        />
      </div>
    </>
  );

  return (
    <KamdhenuListPage
      title="Job Work"
      subtitle="Job work entries — started quantity, workers and before/after pictures."
      create={{ label: 'Create Job Work', onClick: () => navigate('/kamdhenu/job-works/new') }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search JW number…"
      count={total}
      pagination={{ page, totalPages, onPageChange: setPage }}
      countLabel="Job Works"
      filters={filters}
      filterCount={activeFilterCount}
      onClearFilters={clearFilters}
      beforeFilters={
        /* Unlike Equipment Progress, these DO filter: this list really can show
           either status, so each card is a usable shortcut and the active one
           is highlighted. Total clears the status filter rather than being
           inert. */
        stats ? (
          <div className="kerp-stat-row">
            {[
              { key: '', label: 'Total Job Works', value: stats.total, accent: 'indigo' },
              { key: 'IN_PROGRESS', label: 'In Progress', value: stats.inProgress, accent: 'violet' },
              { key: 'DONE', label: 'Done', value: stats.done, accent: 'emerald' },
            ].map((c) => (
              <button
                key={c.label}
                type="button"
                className={`stat-card kerp-stat-card kerp-stat-card--${c.accent} ${
                  status === c.key ? 'is-active' : ''
                }`}
                onClick={() => {
                  setStatus(c.key);
                  setPage(1);
                }}
              >
                <span className="kerp-stat-card__value">{c.value}</span>
                <span className="kerp-stat-card__label">{c.label}</span>
              </button>
            ))}
          </div>
        ) : null
      }
      exportConfig={{
        filename: 'job-works',
        title: 'Job Work',
        columns: EXPORT_COLUMNS,
        // Re-fetches unpaginated with the same filters — `rows` holds only the
        // current page, so exporting it would quietly produce a partial file.
        fetchRows: async () =>
          (await kamdhenuApi.jobWorks.listAll({ q, siteId, poId, equipmentId, status, from, to })).jobWorks || [],
      }}
    >
      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        emptyText="No job work entries yet."
        // A phone card showing all 12 columns is a wall of text. These are the
        // ones that identify an entry; everything else is on the detail page,
        // which the card now opens on tap — so the View button is redundant and
        // Delete moves there too (a destructive action next to a tap target on
        // a scrolling list is asking for accidents).
        mobileColumns={['jwNumber', 'workDate', 'siteName', 'equipmentName', 'status']}
        onRowClick={(row) => navigate(`/kamdhenu/job-works/${row.id}`)}
      />

      <KamdhenuConfirmDialog
        open={!!deleting}
        title="Delete job work entry"
        message={`Delete ${deleting?.jwNumber}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </KamdhenuListPage>
  );
}
