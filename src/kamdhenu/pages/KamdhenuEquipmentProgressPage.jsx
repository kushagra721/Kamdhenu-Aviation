import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';

const STATUS_TAG = {
  PENDING: 'kerp-tag--warn',
  IN_PROGRESS: 'tag--open',
  DONE: 'tag--success',
};
const STATUS_LABEL = { PENDING: 'Pending', IN_PROGRESS: 'In Progress', DONE: 'Done' };

const STATUSES = ['', 'PENDING', 'IN_PROGRESS', 'DONE'];

/**
 * Equipment Progress — one row per physical equipment unit, tracked by serial
 * number, with the job work and work order it belongs to.
 *
 * Read-only by design: every value is derived server-side from job work
 * activity (see kamdhenuEquipmentProgress.service.js), so there is nothing on
 * this screen to edit — it updates itself as job works progress.
 */
export default function KamdhenuEquipmentProgressPage() {
  const toast = useKamdhenuToast();
  const admin = useSelector(selectKamdhenuAdmin);
  const isStaff = admin?.role && admin.role !== 'ADMIN';

  const [rows, setRows] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Staff are locked to their own site server-side; the picker is hidden for
  // them rather than shown with a single, unchangeable option.
  const [siteId, setSiteId] = useState('');
  const [status, setStatus] = useState('');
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
    { key: 'workOrderNumber', label: 'Work Order No.', render: (r) => r.workOrderNumber || '—' },
    { key: 'siteName', label: 'Site', render: (r) => r.siteName || '—' },
    { key: 'equipmentName', label: 'Equipment', render: (r) => r.equipmentName || '—' },
    {
      key: 'serialNumber',
      label: 'Serial Number',
      render: (r) => <span className="task-table__name">{r.serialNumber}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <span className={`tag ${STATUS_TAG[r.status] || ''}`}>{STATUS_LABEL[r.status] || r.status}</span>,
    },
    { key: 'jobWorkNumber', label: 'Job Work Number', render: (r) => r.jobWorkNumber || '—' },
  ];

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div className="page__head-text">
          <h1 className="page__title">Equipment Progress</h1>
          <p className="page__subtitle">Every equipment unit by serial number, updated as job work progresses.</p>
        </div>
      </div>

      <div className="kerp-filter-bar">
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
      </div>

      <div className="panel">
        <KamdhenuDataTable
          columns={columns}
          rows={rows}
          loading={loading}
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Serial, job work or work order number…"
          emptyText="No equipment units recorded yet. They appear here as soon as a job work is created."
        />
      </div>
    </div>
  );
}
