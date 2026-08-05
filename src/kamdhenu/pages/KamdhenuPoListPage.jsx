import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';

const EXPORT_COLUMNS = [
  { key: 'poNumber', label: 'WO No' },
  { key: 'siteName', label: 'Site' },
  { key: 'poDate', label: 'Start Dt', value: (r) => fmtDate(r.poDate) },
  { key: 'deliveryDate', label: 'Delivery Dt', value: (r) => fmtDate(r.deliveryDate) },
  { key: 'totalDays', label: 'Total Days', value: (r) => r.totalDays ?? '' },
  { key: 'daysWorked', label: 'Days Worked', value: (r) => r.daysWorked ?? '' },
  { key: 'remainingDays', label: 'Remaining Days', value: (r) => r.remainingDays ?? '' },
  { key: 'donePercent', label: 'Complete %', value: (r) => `${r.donePercent}%` },
  { key: 'scheduleStatus', label: 'Status' },
  { key: 'completedDate', label: 'Complete Dt', value: (r) => (r.completedDate ? fmtDate(r.completedDate) : '') },
];

export default function KamdhenuPoListPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [sites, setSites] = useState([]);
  const [siteId, setSiteId] = useState('');

  // Debounced server-side search (matches PO number).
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
        const res = await kamdhenuApi.sites.listAll();
        if (!cancelled) setSites(res.sites || []);
      } catch {
        /* the site filter just stays empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await kamdhenuApi.purchaseOrders.list({ page, q, siteId });
        if (cancelled) return;
        setRows(res.purchaseOrders || []);
        setTotalPages(res.pagination?.totalPages || 1);
        setTotal(res.pagination?.total ?? 0);
      } catch (err) {
        if (!cancelled) toast.error(err.message || 'Could not load work orders');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, siteId]);

  const columns = [
    { key: 'poNumber', label: 'WO No', render: (r) => <span className="task-table__name">{r.poNumber}</span> },
    { key: 'siteName', label: 'Site' },
    { key: 'poDate', label: 'Start Dt', render: (r) => fmtDate(r.poDate) },
    { key: 'deliveryDate', label: 'Delivery Dt', render: (r) => fmtDate(r.deliveryDate) },
    { key: 'totalDays', label: 'T.Days', render: (r) => r.totalDays ?? '—' },
    { key: 'daysWorked', label: 'Days Worked', render: (r) => r.daysWorked ?? '—' },
    {
      key: 'remainingDays',
      label: 'Remaining Days',
      // Negative means the order has run past its delivery window — called out
      // in red, exactly as the reference sheet does.
      render: (r) =>
        r.remainingDays == null ? (
          '—'
        ) : (
          <span className={r.remainingDays < 0 ? 'kerp-days--over' : 'kerp-days--ok'}>{r.remainingDays}</span>
        ),
    },
    { key: 'donePercent', label: 'Complete %', render: (r) => `${r.donePercent}%` },
    {
      key: 'scheduleStatus',
      label: 'Status',
      render: (r) =>
        r.scheduleStatus === 'Complete' ? (
          <span className="tag tag--success">Complete</span>
        ) : (
          <span className="tag kerp-tag--warn">In Progress</span>
        ),
    },
    { key: 'completedDate', label: 'Complete Dt', render: (r) => (r.completedDate ? fmtDate(r.completedDate) : '—') },
  ];

  const filters = (
    <div className="field">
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
  );

  return (
    <KamdhenuListPage
      title="Work Orders"
      subtitle="Work-type orders per site — progress comes from job work entries."
      create={{ label: 'Create Work Order', onClick: () => navigate('/kamdhenu/purchase-orders/new') }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search WO number…"
      count={total}
      countLabel="Work Orders"
      filters={filters}
      exportConfig={{
        filename: 'work-orders',
        title: 'Work Orders',
        columns: EXPORT_COLUMNS,
        fetchRows: async () => (await kamdhenuApi.purchaseOrders.listAll({ q, siteId })).purchaseOrders || [],
      }}
      filterCount={siteId ? 1 : 0}
      onClearFilters={() => {
        setSiteId('');
        setPage(1);
      }}
    >
      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search WO number…"
        // Ten columns is a wall of text on a phone card; the rest are on the
        // detail page, which the row already opens.
        mobileColumns={['poNumber', 'siteName', 'poDate', 'donePercent', 'scheduleStatus']}
        onRowClick={(row) => navigate(`/kamdhenu/purchase-orders/${row.id}`)}
        emptyText="No work orders found."
      />
    </KamdhenuListPage>
  );
}
