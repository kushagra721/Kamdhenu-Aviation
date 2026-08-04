import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';
import Modal from '../../components/Modal.jsx';
import { EyeIcon, EditIcon, TrashIcon } from '../../components/icons.jsx';

export default function KamdhenuMaterialOutListPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  const [viewing, setViewing] = useState(null); // full voucher (with items)
  const [viewLoading, setViewLoading] = useState(false);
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
      const res = await kamdhenuApi.materialOut.list({ page, q }, { signal: controller.signal });
      setRows(res.materialOuts || []);
      setTotalPages(res.pagination?.totalPages || 1);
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
  }, [page, q]);

  const openView = async (row) => {
    setViewLoading(true);
    setViewing(row);
    try {
      const res = await kamdhenuApi.materialOut.get(row.id);
      setViewing(res.materialOut || row);
    } catch (err) {
      toast.error(err.message || 'Could not load the voucher');
    } finally {
      setViewLoading(false);
    }
  };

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
        actions={(row) => (
          <>
            <button type="button" className="icon-btn" title="View items" onClick={() => openView(row)}>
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

      {viewing && (
        <Modal title={`Voucher ${viewing.voucherNumber}`} onClose={() => setViewing(null)}>
          <div className="kerp-detail-grid">
            <div>
              <div className="field__label">Date</div>
              <div>{fmtDate(viewing.outDate)}</div>
            </div>
            <div>
              <div className="field__label">Site</div>
              <div>{viewing.siteName || '—'}</div>
            </div>
            <div>
              <div className="field__label">Work Order No</div>
              <div>{viewing.poNumber || '—'}</div>
            </div>
          </div>
          {viewLoading ? (
            <div className="panel__empty">
              <span className="spinner" /> Loading items…
            </div>
          ) : (
            <div className="table-wrap kerp-mini-table" style={{ marginTop: 14 }}>
              <table className="task-table">
                <thead>
                  <tr>
                    <th>Material</th>
                    <th>Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewing.items || []).map((it, i) => (
                    <tr key={i} className="kerp-table__row--static">
                      <td className="task-table__name">{it.materialName}</td>
                      <td>{fmtQty(it.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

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
