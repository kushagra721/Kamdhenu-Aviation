import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';
import { EyeIcon, EditIcon, TrashIcon } from '../../components/icons.jsx';

const EXPORT_COLUMNS = [
  { key: 'voucherNumber', label: 'Voucher' },
  { key: 'outDate', label: 'Date', value: (r) => fmtDate(r.outDate) },
  { key: 'poNumber', label: 'WO No', value: (r) => r.poNumber || '' },
  { key: 'siteName', label: 'Site' },
  { key: 'items', label: 'Items', value: (r) => (r.items || []).length },
  {
    key: 'totalQty',
    label: 'Total Qty',
    value: (r) => fmtQty((r.items || []).reduce((sum, it) => sum + Number(it.quantity || 0), 0)),
  },
];

export default function KamdhenuMaterialOutListPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  // Site / work order / date range — all already honoured server-side by the
  // list endpoint; only the controls were missing.
  const [sites, setSites] = useState([]);
  const [pos, setPos] = useState([]);
  const [siteId, setSiteId] = useState('');
  const [poId, setPoId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filterParams = {
    siteId: siteId || undefined,
    poId: poId || undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const activeFilterCount = [siteId, poId, from, to].filter(Boolean).length;
  const clearFilters = () => {
    setSiteId('');
    setPoId('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);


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
      const res = await kamdhenuApi.materialOut.list({ page, q, ...filterParams }, { signal: controller.signal });
      setRows(res.materialOuts || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not load material OUT vouchers');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, siteId, poId, from, to]);

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.materialOut.remove(deleting.id);
      toast.success('Voucher deleted — stock restored accordingly');
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete the voucher');
    } finally {
      setDeleteBusy(false);
    }
  };

  // Filter dropdown options, loaded once.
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
        /* the dropdowns just stay empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filters = (
    <>
      <div className="field">
        <label className="field__label">Site</label>
        <select className="input" value={siteId} onChange={(e) => { setSiteId(e.target.value); setPage(1); }}>
          <option value="">All sites</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{s.siteName}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="field__label">Work Order</label>
        <select className="input" value={poId} onChange={(e) => { setPoId(e.target.value); setPage(1); }}>
          <option value="">All work orders</option>
          {pos.map((p) => (
            <option key={p.id} value={p.id}>{p.poNumber} — {p.siteName}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="field__label">From</label>
        <input className="input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
      </div>
      <div className="field">
        <label className="field__label">To</label>
        <input className="input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </div>
    </>
  );

  const columns = [
    {
      key: 'voucherNumber',
      label: 'Voucher',
      render: (r) => <span className="task-table__name">{r.voucherNumber}</span>,
    },
    { key: 'outDate', label: 'Date', render: (r) => fmtDate(r.outDate) },
    { key: 'poNumber', label: 'WO No', render: (r) => r.poNumber || '—' },
    { key: 'siteName', label: 'Site' },
    { key: 'items', label: 'Items', render: (r) => (r.items || []).length },
  ];

  return (
    <KamdhenuListPage
      title="Material OUT"
      subtitle="Outward material against a work order — each voucher reduces the site's stock."
      create={{ label: 'New OUT Voucher', onClick: () => navigate('/kamdhenu/material-out/new') }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search voucher number…"
      count={total}
      countLabel="Vouchers"
      filters={filters}
      filterCount={activeFilterCount}
      onClearFilters={clearFilters}
      exportConfig={{
        filename: 'material-out',
        title: 'Material OUT',
        columns: EXPORT_COLUMNS,
        fetchRows: async () => (await kamdhenuApi.materialOut.listAll({ q, ...filterParams })).materialOuts || [],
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
        searchPlaceholder="Search voucher number…"
        emptyText="No material OUT vouchers yet."
        // Actions live on the detail page on a phone; the card opens it on tap.
        mobileColumns={['voucherNumber', 'outDate', 'siteName', 'poNumber']}
        hideActionsOnMobile
        onRowClick={(row) => navigate(`/kamdhenu/material-out/${row.id}`)}
        actions={(row) => (
          <>
            <button
              type="button"
              className="icon-btn"
              title="View"
              onClick={() => navigate(`/kamdhenu/material-out/${row.id}`)}
            >
              <EyeIcon size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Edit"
              onClick={() => navigate(`/kamdhenu/material-out/${row.id}/edit`)}
            >
              <EditIcon size={15} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--danger"
              title="Delete"
              onClick={() => setDeleting(row)}
            >
              <TrashIcon size={15} />
            </button>
          </>
        )}
      />


      <KamdhenuConfirmDialog
        open={!!deleting}
        title="Delete OUT voucher"
        message={`Delete ${deleting?.voucherNumber}? Stock at ${deleting?.siteName} will be restored accordingly. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </KamdhenuListPage>
  );
}
