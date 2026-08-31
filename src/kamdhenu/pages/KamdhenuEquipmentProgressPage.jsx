import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { CheckIcon } from '../../components/icons.jsx';

const STATUS_TAG = {
  PENDING: 'kerp-tag--warn',
  IN_PROGRESS: 'tag--open',
  DONE: 'tag--success',
};
const STATUS_LABEL = { PENDING: 'Pending', IN_PROGRESS: 'In Progress', DONE: 'Done' };

/**
 * The Progress screen offers only the OPEN states. `OPEN` is a real server-side
 * value ("anything not DONE"), not an empty "all" — completed units belong to
 * the Equipment Done tab, and listing them in both made one unit look like it
 * was in two places at once.
 */
const STATUSES = ['OPEN', 'PENDING', 'IN_PROGRESS'];
const STATUS_FILTER_LABEL = { OPEN: 'All open', PENDING: 'Pending', IN_PROGRESS: 'In Progress' };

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
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState(null);

  // Staff are locked to their own site server-side; the picker is hidden for
  // them rather than shown with a single, unchangeable option.
  const [siteId, setSiteId] = useState('');
  // Item-wise filter. Equipment is the "item" a unit belongs to, so this is the
  // one filter that answers "how is the Towbar work going" without reading
  // every serial on the page.
  const [equipmentId, setEquipmentId] = useState('');
  // Pinned, never rendered as a control, on the Done tab. On the Progress tab
  // the resting value is OPEN rather than blank — see STATUSES.
  const [status, setStatus] = useState(doneOnly ? 'DONE' : 'OPEN');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  // The equipment list is fetched for EVERYONE (staff included) — a supervisor
  // is locked to their site but still works across several work types. Sites
  // are admin-only, hence the two requests rather than one Promise.all.
  useEffect(() => {
    let cancelled = false;
    kamdhenuApi.equipment
      .listAll()
      .then((res) => !cancelled && setEquipment(res.equipment || []))
      .catch(() => {
        /* the equipment filter just stays empty */
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
      .equipmentProgress({
        page,
        siteId: siteId || undefined,
        equipmentId: equipmentId || undefined,
        status: status || undefined,
        q: q || undefined,
      })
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
  }, [page, siteId, equipmentId, status, q]);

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

  // Each list leads with its own EMPTY-VALUE entry, which is what clears the
  // filter — a placeholder cannot be picked. Status is the exception: `OPEN` is
  // its resting value, so there is nothing to clear back to.
  const siteOptions = [{ value: '', label: 'All sites' }, ...sites.map((s) => ({ value: s.id, label: s.siteName }))];
  const equipmentOptions = [
    { value: '', label: 'All equipment' },
    ...equipment.map((eq) => ({ value: eq.id, label: eq.equipmentName })),
  ];
  const statusOptions = STATUSES.map((v) => ({ value: v, label: STATUS_FILTER_LABEL[v] }));

  const filters = (
    <>
      {!isStaff && (
        <div className="kerp-filter-bar__field">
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
      )}
      <div className="kerp-filter-bar__field">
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
      {!doneOnly && (
        <div className="kerp-filter-bar__field">
          <label className="field__label">Status</label>
          <KamdhenuSelect
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={statusOptions}
            placeholder="All open"
          />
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
              equipmentId: equipmentId || undefined,
              status: status || undefined,
              q: q || undefined,
            })
          ).equipmentProgress || [],
      }}
      // A RESTING value is not a filter the user chose, so neither the Done
      // tab's pinned DONE nor the Progress tab's default OPEN counts towards
      // the badge — a badge reading "1" over an untouched drawer says the list
      // has been narrowed when it has not.
      filterCount={[siteId, equipmentId, doneOnly || status === 'OPEN' ? '' : status].filter(Boolean).length}
      onClearFilters={() => {
        if (!isStaff) setSiteId('');
        setEquipmentId('');
        if (!doneOnly) setStatus('OPEN');
        setPage(1);
      }}
      beforeFilters={
        /* Counts for the current site/equipment/search selection — deliberately
           NOT narrowed by the status filter, so the cards always add up to
           Total. Each card also applies its status, so they double as filters.

           THERE IS NO "DONE" CARD HERE ANY MORE. This screen shows open work
           only, so that card could only ever filter the grid to nothing — and
           the same figure is already the live badge on the Equipment Done tab
           in the sidebar, which is where clicking it should take you. The three
           remaining cards add up to Total for the same reason as before. */
        stats && !doneOnly ? (
          <div className="kerp-stat-row">
            {[
              { key: 'OPEN', label: 'Total Records', value: stats.open, accent: 'indigo' },
              { key: 'PENDING', label: 'Pending', value: stats.pending, accent: 'amber' },
              { key: 'IN_PROGRESS', label: 'In Progress', value: stats.inProgress, accent: 'violet' },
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
