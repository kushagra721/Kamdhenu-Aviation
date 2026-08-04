import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';
import { EyeIcon, EditIcon, TrashIcon } from '../../components/icons.jsx';

export default function KamdhenuMaterialInListPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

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
      const res = await kamdhenuApi.materialIn.list({ page, q }, { signal: controller.signal });
      setRows(res.materialIns || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not load material IN vouchers');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q]);

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.materialIn.remove(deleting.id);
      toast.success('Voucher deleted — stock reduced accordingly');
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete the voucher');
    } finally {
      setDeleteBusy(false);
    }
  };

  const columns = [
    {
      key: 'voucherNumber',
      label: 'Voucher',
      render: (r) => <span className="task-table__name">{r.voucherNumber}</span>,
    },
    { key: 'inDate', label: 'Date', render: (r) => fmtDate(r.inDate) },
    { key: 'poNumber', label: 'WO No', render: (r) => r.poNumber || '—' },
    { key: 'siteName', label: 'Site' },
    { key: 'items', label: 'Items', render: (r) => (r.items || []).length },
  ];

  return (
    <KamdhenuListPage
      title="Material IN"
      subtitle="Inward material against a work order — each voucher adds to the work order site's stock."
      create={{ label: 'New IN Voucher', onClick: () => navigate('/kamdhenu/material-in/new') }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search voucher number…"
      count={total}
      countLabel="Vouchers"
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
        emptyText="No material IN vouchers yet."
        // Actions live on the detail page on a phone; the card opens it on tap.
        mobileColumns={['voucherNumber', 'inDate', 'siteName', 'poNumber']}
        hideActionsOnMobile
        onRowClick={(row) => navigate(`/kamdhenu/material-in/${row.id}`)}
        actions={(row) => (
          <>
            <button
              type="button"
              className="icon-btn"
              title="View"
              onClick={() => navigate(`/kamdhenu/material-in/${row.id}`)}
            >
              <EyeIcon size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Edit"
              onClick={() => navigate(`/kamdhenu/material-in/${row.id}/edit`)}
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
        title="Delete IN voucher"
        message={`Delete ${deleting?.voucherNumber}? Stock at ${deleting?.siteName} will be reduced accordingly. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </KamdhenuListPage>
  );
}
