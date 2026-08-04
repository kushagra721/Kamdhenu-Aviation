import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';
import KamdhenuMiniList from '../components/KamdhenuMiniList.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuPageActions from '../components/KamdhenuPageActions.jsx';
import { EditIcon, TrashIcon } from '../../components/icons.jsx';

/**
 * A material voucher, IN or OUT. One component for both: the two have the same
 * shape (header + material lines) and differ only in the date field's name and
 * the API object, so a second copy would be two files to keep in step.
 *
 * This replaces the modal the list pages used to open. A modal couldn't hold
 * the line items on a phone without scrolling inside a scroll, and it had no
 * URL — so Edit/Delete had nowhere to live except back on the list row.
 */
export default function KamdhenuVoucherViewPage({ kind }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const isIn = kind === 'IN';
  const api = isIn ? kamdhenuApi.materialIn : kamdhenuApi.materialOut;
  const base = isIn ? '/kamdhenu/material-in' : '/kamdhenu/material-out';
  const dateOf = (v) => (isIn ? v.inDate : v.outDate);

  const [voucher, setVoucher] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(id);
        if (cancelled) return;
        setVoucher(isIn ? res.materialIn : res.materialOut);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load the voucher');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, kind]);

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await api.remove(id);
      toast.success('Voucher deleted');
      navigate(base);
    } catch (err) {
      toast.error(err.message || 'Could not delete the voucher');
      setDeleteBusy(false);
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="panel__empty">
          <span className="spinner" /> Loading voucher…
        </div>
      </div>
    );
  }

  if (error || !voucher) {
    return (
      <div className="page">
        <div className="panel">
          <div className="alert alert--error">{error || 'Voucher not found'}</div>
          <button type="button" className="btn btn--sm" onClick={() => navigate(base)}>
            Back to Material {isIn ? 'IN' : 'OUT'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div className="page__head-text">
          <h1 className="page__title">Voucher {voucher.voucherNumber}</h1>
          <p className="page__subtitle">
            Material {isIn ? 'IN' : 'OUT'} · {voucher.siteName || '—'}
          </p>
        </div>
        <div className="kerp-head-actions hide-on-mobile">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => navigate(`${base}/${id}/edit`)}
          >
            <EditIcon size={15} /> Edit
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm kerp-danger-btn"
            onClick={() => setDeleting(true)}
          >
            <TrashIcon size={15} /> Delete
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Details</h2>
        </div>
        <div className="kerp-detail-grid">
          <div>
            <div className="field__label">Voucher No</div>
            <div>{voucher.voucherNumber}</div>
          </div>
          <div>
            <div className="field__label">Date</div>
            <div>{fmtDate(dateOf(voucher))}</div>
          </div>
          <div>
            <div className="field__label">Site</div>
            <div>{voucher.siteName || '—'}</div>
          </div>
          <div>
            <div className="field__label">Work Order No</div>
            <div>{voucher.poNumber || '—'}</div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Materials</h2>
        </div>
        <KamdhenuMiniList
          columns={[
            { key: 'materialName', label: 'Material', strong: true },
            { key: 'quantity', label: 'Quantity', render: (it) => fmtQty(it.quantity) },
          ]}
          rows={voucher.items || []}
          rowKey={(it, i) => it.id ?? i}
          emptyText="No materials on this voucher."
        />
      </div>

      {/* Same two actions as icons in the mobile header. */}
      <KamdhenuPageActions>
        <button
          type="button"
          className="kerp-hdr-btn"
          onClick={() => navigate(`${base}/${id}/edit`)}
          aria-label="Edit voucher"
        >
          <EditIcon size={18} />
        </button>
        <button
          type="button"
          className="kerp-hdr-btn kerp-hdr-btn--danger"
          onClick={() => setDeleting(true)}
          aria-label="Delete voucher"
        >
          <TrashIcon size={18} />
        </button>
      </KamdhenuPageActions>

      <KamdhenuConfirmDialog
        open={deleting}
        title="Delete voucher"
        message={`Delete ${voucher.voucherNumber}? The stock it moved will be reversed.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(false)}
      />
    </div>
  );
}
