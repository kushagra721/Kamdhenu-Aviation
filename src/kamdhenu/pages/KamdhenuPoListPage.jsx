import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuImportWizard from '../components/KamdhenuImportWizard.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';

/**
 * ONE ROW PER ORDERED LINE.
 *
 * A work order is a header plus N equipment lines, which a flat sheet cannot
 * hold directly — so the header repeats on every line and **Work Order Ref**
 * says which lines belong together. That ref lives only inside the file; the
 * real KPO- number is minted by the server from the same counter hand-created
 * orders use, so the two share one sequence. A blank ref means the line is its
 * own single-line work order, which is what a simple sheet naturally produces.
 *
 * Site and Equipment are given BY NAME — nobody types uuids into a spreadsheet
 * — and are resolved server-side, case-insensitively.
 */
const IMPORT_SPEC = [
  {
    key: 'ref',
    label: 'Work Order Ref',
    example: 'WO-1',
    aliases: ['ref', 'wo ref', 'work order', 'group', 'order ref'],
  },
  { key: 'siteName', label: 'Site', example: 'Chennai', aliases: ['site', 'site name'] },
  // Dates are stated as ISO in the template because Excel's own m/d/yy is
  // ambiguous; the server also accepts DD/MM/YYYY and refuses anything else
  // rather than guessing a month.
  { key: 'poDate', label: 'WO Date', example: '2026-08-01', aliases: ['date', 'start date', 'po date', 'wo date'] },
  {
    key: 'deliveryDate',
    label: 'Delivery Date',
    example: '2026-09-15',
    aliases: ['delivery', 'delivery date', 'end date'],
  },
  { key: 'equipmentName', label: 'Equipment', example: 'Painting', aliases: ['equipment', 'work type', 'name'] },
  { key: 'quantity', label: 'Quantity', example: '100', aliases: ['qty', 'poq', 'quantity'] },
];

/**
 * Is this a date the server will accept?
 *
 * Mirrors `kamdhenuPo.service.js#parseSheetDate` so an unusable date is caught
 * at the Validate step — which writes nothing — instead of surfacing as a
 * failed row after the import has already started.
 *
 * The RANGE check is the part that matters and is easy to leave out: a regex
 * happily matches `2026-13-01`, and `Date.UTC` does not reject it either — it
 * rolls the month over into January 2027. Shape alone is not validation.
 */
const isSheetDate = (value, required) => {
  if (!value) return !required;
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!iso && !dmy) return false;
  const [y, m, d] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])];
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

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

  const [importOpen, setImportOpen] = useState(false);
  // Bumped after an import to re-run the list effect. This page fetches from an
  // inline effect rather than a named `load()`, so there is nothing else to
  // call once rows have been added.
  const [reloadKey, setReloadKey] = useState(0);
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
  }, [page, q, siteId, reloadKey]);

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

  /**
   * Per-LINE validation, run in the browser before anything is written.
   *
   * Only what one row can be judged on alone: names are checked for presence,
   * not for existence — resolving "Chennai" to a site is the server's job and
   * doing it here would mean shipping every site and equipment name to the
   * browser just to validate. The date is only shape-checked for the same
   * reason the server refuses to guess: `03/04/2026` is March or April
   * depending on who typed it.
   */
  const validateWorkOrderRow = (row) => {
    if (!String(row.siteName || '').trim()) return 'Site is required';
    if (!String(row.equipmentName || '').trim()) return 'Equipment is required';
    if (!isSheetDate(String(row.poDate || '').trim(), true)) {
      return 'WO Date is required, as YYYY-MM-DD or DD/MM/YYYY';
    }
    if (!isSheetDate(String(row.deliveryDate || '').trim(), false)) {
      return 'Delivery Date must be YYYY-MM-DD or DD/MM/YYYY';
    }
    const qty = Number(String(row.quantity ?? '').trim());
    if (!Number.isFinite(qty) || qty <= 0) return 'Quantity must be a number greater than 0';
    return null;
  };

  /**
   * Fold the flat lines into work orders.
   *
   * This is what the wizard batches, so an order can never be split across two
   * requests and imported as two. Rows sharing a Work Order Ref join up in the
   * order they appear; a BLANK ref is deliberately never grouped — two
   * unrelated single-line orders would otherwise merge into one just because
   * neither filled the column in.
   */
  const groupWorkOrderRows = (validRows) => {
    const groups = [];
    const byRef = new Map();
    validRows.forEach((row) => {
      const ref = String(row.ref || '').trim();
      if (ref && byRef.has(ref)) {
        byRef.get(ref).rows.push(row);
        return;
      }
      // `__row` is the sheet row the wizard tagged on — the server echoes it
      // back so an error names a line the user can actually find.
      const group = { ref: ref || null, sheetRow: row.__row ?? null, rows: [row] };
      groups.push(group);
      if (ref) byRef.set(ref, group);
    });
    return groups;
  };

  const importBatch = (batch, batchSize) =>
    kamdhenuApi.purchaseOrders.importGroups({ groups: batch, batchSize });

  return (
    <KamdhenuListPage
      title="Work Orders"
      subtitle="Work-type orders per site — progress comes from job work entries."
      create={{ label: 'Create Work Order', onClick: () => navigate('/kamdhenu/purchase-orders/new') }}
      importAction={{ onClick: () => setImportOpen(true) }}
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

      <KamdhenuImportWizard
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Work Orders"
        spec={IMPORT_SPEC}
        validateRow={validateWorkOrderRow}
        groupRows={groupWorkOrderRows}
        onImportBatch={importBatch}
        templateFileName="work-order-import-template.xlsx"
        onDone={() => {
          setPage(1);
          setReloadKey((k) => k + 1);
        }}
      />
    </KamdhenuListPage>
  );
}
