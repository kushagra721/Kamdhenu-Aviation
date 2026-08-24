import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { CheckIcon } from '../../components/icons.jsx';

const STATUS_TAG = {
  PENDING: 'kerp-tag--warn',
  IN_PROGRESS: 'tag--open',
  DONE: 'tag--success',
};
const STATUS_LABEL = { PENDING: 'Pending', IN_PROGRESS: 'In Progress', DONE: 'Done' };

const STATUSES = ['', 'PENDING', 'IN_PROGRESS', 'DONE'];

const EXPORT_COLUMNS = [
  { key: 'startDate', label: 'Start Date', value: (r) => fmtDate(r.startDate) },
  { key: 'workOrderNumber', label: 'Work Order No', value: (r) => r.workOrderNumber || '' },
  { key: 'siteName', label: 'Site', value: (r) => r.siteName || '' },
  { key: 'equipmentName', label: 'Equipment', value: (r) => r.equipmentName || '' },
  { key: 'serialNumber', label: 'Serial Number' },
  { key: 'doneDate', label: 'Done Date', value: (r) => (r.doneDate ? fmtDate(r.doneDate) : '') },
  { key: 'daysWorked', label: 'Days Worked', value: (r) => r.daysWorked ?? '' },
  { key: 'status', label: 'Status', value: (r) => STATUS_LABEL[r.status] || r.status },
  { key: 'jobWorkNumber', label: 'Job Work No', value: (r) => r.jobWorkNumber || '' },
];

/**
 * Equipment Progress — one row per physical equipment unit, tracked by serial
 * number, with the job work and work order it belongs to.
 *
 * Read-only by design: every value is derived server-side from job work
 * activity (see kamdhenuEquipmentProgress.service.js), so there is nothing on
 * this screen to edit — it updates itself as job works progress.
 *
 * `doneOnly` serves the **Equipment Done** tab from this same component. It is
 * the same rows through the same endpoint with `status=DONE` pinned, so the two
 * screens cannot disagree about what a unit's status is or what a column means.
 * Three things change with it, each because the set is now single-status:
 *   - the Status FILTER is withheld — a control whose only usable value is
 *     already applied is a control that does nothing;
 *   - the four STAT CARDS are withheld — they are a breakdown, and a breakdown
 *     of one status is the total said twice. The count moves to the meta row;
 *   - **Mark As Done** goes, since nothing on this page is still to be done.
 */
export default function KamdhenuEquipmentProgressPage({ doneOnly = false }) {
  const toast = useKamdhenuToast();
  const navigate = useNavigate();
  const admin = useSelector(selectKamdhenuAdmin);
  const isStaff = admin?.role && admin.role !== 'ADMIN';

  const [rows, setRows] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState(null);

  // Staff are locked to their own site server-side; the picker is hidden for
  // them rather than shown with a single, unchangeable option.
  const [siteId, setSiteId] = useState('');
  // Pinned, never rendered as a control, on the Done tab.
  const [status, setStatus] = useState(doneOnly ? 'DONE' : '');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (isStaff) return undefined;
    let cancelled = false;
    kamdhenuApi.sites
      .listAll()
      .then((res) => !cancelled && setSites(res.sites || []))
      .catch(() => {
        /* the site filter just stays empty */
      });
    return () => {
      cancelled = true;
    };
  }, [isStaff]);

  // Debounced search — one request per pause, not per keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    kamdhenuApi
      .equipmentProgress({ page, siteId: siteId || undefined, status: status || undefined, q: q || undefined })
      .then((res) => {
        if (cancelled) return;
        setRows(res.equipmentProgress || []);
        setTotalPages(res.pagination?.totalPages || 1);
        setStats(res.stats || null);
      })
      .catch((err) => !cancelled && toast.error(err.message || 'Could not load equipment progress'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, siteId, status, q]);

  const columns = [
    { key: 'startDate', label: 'Start Date', render: (r) => fmtDate(r.startDate) },
    {
      key: 'workOrderNumber',
      label: 'Work Order No.',
      // Opens the work order this unit belongs to — same route the Work Order
      // list uses, so there's one detail page, not a second copy.
      render: (r) =>
        r.workOrderNumber && r.poId ? (
          <button
            type="button"
            className="link-btn"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/kamdhenu/purchase-orders/${r.poId}`);
            }}
          >
            {r.workOrderNumber}
          </button>
        ) : (
          r.workOrderNumber || '—'
        ),
    },
    { key: 'siteName', label: 'Site', render: (r) => r.siteName || '—' },
    { key: 'equipmentName', label: 'Equipment', render: (r) => r.equipmentName || '—' },
    {
      key: 'serialNumber',
      label: 'Serial Number',
      render: (r) => <span className="task-table__name">{r.serialNumber}</span>,
    },
    { key: 'doneDate', label: 'Done Date', render: (r) => (r.doneDate ? fmtDate(r.doneDate) : '—') },
    { key: 'daysWorked', label: 'Days Worked', render: (r) => r.daysWorked ?? '—' },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <span className={`tag ${STATUS_TAG[r.status] || ''}`}>{STATUS_LABEL[r.status] || r.status}</span>,
    },
    {
      key: 'jobWorkNumber',
      label: 'Job Work Number',
      // Opens the job work this unit belongs to, where its before/after
      // pictures are listed.
      render: (r) =>
        r.jobWorkNumber && r.jobWorkId ? (
          <button
            type="button"
            className="link-btn"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/kamdhenu/job-works/${r.jobWorkId}`);
            }}
          >
            {r.jobWorkNumber}
          </button>
        ) : (
          r.jobWorkNumber || '—'
        ),
    },
  ];

  const filters = (
    <>
      {!isStaff && (
        <div className="kerp-filter-bar__field">
          <label className="field__label">Site</label>
          <select
            className="input"
            value={siteId}
            onChange={(e) => {
              setSiteId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.siteName}
              </option>
            ))}
          </select>
        </div>
      )}
      {!doneOnly && (
        <div className="kerp-filter-bar__field">
          <label className="field__label">Status</label>
          <select
            className="input"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {STATUSES.map((s) => (
              <option key={s || 'all'} value={s}>
                {s ? STATUS_LABEL[s] : 'All statuses'}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );

  return (
    <KamdhenuListPage
      title={doneOnly ? 'Equipment Done' : 'Equipment Progress'}
      subtitle={
        doneOnly
          ? 'Every equipment unit whose after picture is in — the completed work.'
          : 'Every equipment unit by serial number, updated as job work progresses.'
      }
      create={
        doneOnly
          ? undefined
          : {
              label: 'Mark As Done',
              Icon: CheckIcon,
              onClick: () => navigate('/kamdhenu/equipment-progress/mark-done'),
            }
      }
      // The stat cards lead with Total Records on the Progress tab, so the meta
      // row carries the pager alone there. With the cards gone, the count is
      // the only thing left saying how much of it there is.
      count={doneOnly ? (stats?.done ?? null) : undefined}
      countLabel="Done"
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Serial, job work or work order number…"
      // No `count` here — the stat cards above already lead with Total
      // Records, so the meta row carries the pager alone.
      pagination={{ page, totalPages, onPageChange: setPage }}
      filters={filters}
      exportConfig={{
        filename: doneOnly ? 'equipment-done' : 'equipment-progress',
        title: doneOnly ? 'Equipment Done' : 'Equipment Progress',
        columns: EXPORT_COLUMNS,
        fetchRows: async () =>
          (
            await kamdhenuApi.equipmentProgress({
              all: 1,
              siteId: siteId || undefined,
              status: status || undefined,
              q: q || undefined,
            })
          ).equipmentProgress || [],
      }}
      // The pinned DONE is not something the user chose, so it must not show as
      // an active filter — a badge reading "1" over a drawer with one control
      // in it says the site has been narrowed when it has not.
      filterCount={[siteId, doneOnly ? '' : status].filter(Boolean).length}
      onClearFilters={() => {
        if (!isStaff) setSiteId('');
        if (!doneOnly) setStatus('');
        setPage(1);
      }}
      beforeFilters={
        /* Counts for the current site/search selection — deliberately NOT
           narrowed by the status filter, so the four cards always add up to
           Total. Each card also applies its status, so they double as filters. */
        stats && !doneOnly ? (
          <div className="kerp-stat-row">
            {[
              { key: '', label: 'Total Records', value: stats.total, accent: 'indigo' },
              { key: 'PENDING', label: 'Pending', value: stats.pending, accent: 'amber' },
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
    >
      <div className="panel">
        <KamdhenuDataTable
          columns={columns}
          rows={rows}
          loading={loading}
          page={page}
          emptyText={
            doneOnly
              ? 'Nothing completed yet. A unit lands here once its after picture is in.'
              : 'No equipment units recorded yet. They appear here as soon as a job work is created.'
          }
        />
      </div>
    </KamdhenuListPage>
  );
}
