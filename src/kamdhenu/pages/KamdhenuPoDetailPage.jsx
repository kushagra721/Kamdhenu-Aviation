import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuProgress from '../components/KamdhenuProgress.jsx';
import KamdhenuMiniList from '../components/KamdhenuMiniList.jsx';
import KamdhenuPageActions from '../components/KamdhenuPageActions.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';
import { printSection } from '../components/kamdhenuExport.js';
import { ArrowLeftIcon, EditIcon, TrashIcon, DownloadIcon } from '../../components/icons.jsx';

const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The Work Order Details lines. The three quantity columns PARTITION the
 * ordered quantity — Done + Progress + Pending === WO Qty:
 *
 *   Progress — started via job work but not yet finished; FALLS as units
 *              complete, which is the whole point (it used to show the
 *              never-decreasing "ever started" figure and looked stuck).
 *   Done     — units whose after picture is in.
 *   Pending  — not started at all.
 *
 * `inProgressQty` / `inProgressPercent` are named for what they hold; the
 * COLUMN keeps the label "Progress" the users know it by. See
 * `kamdhenuPo.service.js#shapePo` for why the figure is a subtraction.
 */
const PO_ITEM_COLUMNS = [
  { key: 'equipmentName', label: 'Equipment', strong: true },
  { key: 'quantity', label: 'WO Qty', render: (it) => fmtQty(it.quantity) },
  { key: 'inProgressQty', label: 'Progress Qty', render: (it) => fmtQty(it.inProgressQty) },
  { key: 'inProgressPercent', label: 'Progress %', render: (it) => `${it.inProgressPercent}%` },
  { key: 'doneQty', label: 'Done Qty', render: (it) => fmtQty(it.doneQty) },
  { key: 'donePercent', label: 'Done %', render: (it) => <KamdhenuProgress percent={it.donePercent} /> },
  { key: 'pendingQty', label: 'Pending Qty', render: (it) => fmtQty(it.pendingQty) },
  { key: 'pendingPercent', label: 'Pending %', render: (it) => `${it.pendingPercent}%` },
];

export default function KamdhenuPoDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [po, setPo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [materialIns, setMaterialIns] = useState([]);
  const [materialOuts, setMaterialOuts] = useState([]);
  const [jobWorks, setJobWorks] = useState([]);
  const [busy, setBusy] = useState(''); // '' | 'delete' | 'print'
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await kamdhenuApi.purchaseOrders.get(id);
        if (cancelled) return;
        setPo(res.purchaseOrder);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load the work order');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    // Context lists — non-fatal when they fail.
    (async () => {
      try {
        const [miRes, moRes, jwRes] = await Promise.all([
          kamdhenuApi.materialIn.listAll({ poId: id }),
          kamdhenuApi.materialOut.listAll({ poId: id }),
          kamdhenuApi.jobWorks.listAll({ poId: id }),
        ]);
        if (cancelled) return;
        setMaterialIns(miRes.materialIns || []);
        setMaterialOuts(moRes.materialOuts || []);
        setJobWorks(jwRes.jobWorks || []);
      } catch {
        /* the context panels just stay empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const doDelete = async () => {
    setBusy('delete');
    try {
      await kamdhenuApi.purchaseOrders.remove(id);
      toast.success('Work order deleted');
      navigate('/kamdhenu/purchase-orders');
    } catch (err) {
      toast.error(err.message || 'Could not delete the work order');
      setBusy('');
      setConfirmDelete(false);
    }
  };

  const doPrint = async () => {
    setBusy('print');
    try {
      let company = {};
      try {
        company = (await kamdhenuApi.settings()).settings || {};
      } catch {
        /* print without the company header if settings are unavailable */
      }
      const itemsRows = (po.items || [])
        .map(
          (it, i) =>
            `<tr><td>${i + 1}</td><td>${esc(it.equipmentName)}</td><td>${fmtQty(it.quantity)}</td>` +
            `<td>${fmtQty(it.doneQty)}</td><td>${it.donePercent}%</td>` +
            `<td>${fmtQty(it.pendingQty)}</td><td>${it.pendingPercent}%</td></tr>`
        )
        .join('');
      const html =
        `<div style="margin-bottom:16px">` +
        `<div style="font-size:16px;font-weight:800">${esc(company.companyName || 'Kamdhenu Construction')}</div>` +
        (company.address ? `<div style="font-size:12px">${esc(company.address)}</div>` : '') +
        `</div>` +
        `<table style="margin-bottom:16px"><tbody>` +
        `<tr><th>Work Order No</th><td>${esc(po.poNumber)}</td><th>Site</th><td>${esc(po.siteName)}</td></tr>` +
        `<tr><th>WO Date</th><td>${esc(fmtDate(po.poDate))}</td><th>Delivery Date</th><td>${esc(
          fmtDate(po.deliveryDate)
        )}</td></tr>` +
        `</tbody></table>` +
        `<table><thead><tr><th>#</th><th>Equipment</th><th>WO Qty</th><th>Done Qty</th><th>Done %</th>` +
        `<th>Pending Qty</th><th>Pending %</th></tr></thead>` +
        `<tbody>${itemsRows}</tbody><tfoot>` +
        `<tr><td colspan="2" style="font-weight:800">Total</td>` +
        `<td style="font-weight:800">${fmtQty(po.totalQty)}</td>` +
        `<td style="font-weight:800">${fmtQty(po.totalDoneQty)}</td>` +
        `<td style="font-weight:800">${po.donePercent}%</td>` +
        `<td style="font-weight:800">${fmtQty(po.totalPendingQty)}</td><td></td></tr>` +
        `</tfoot></table>` +
        (company.invoiceNotes ? `<p style="font-size:11px;margin-top:16px">${esc(company.invoiceNotes)}</p>` : '');
      await printSection(`Work Order ${po.poNumber}`, html);
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="panel">
          <div className="panel__empty">
            <span className="spinner" /> Loading work order…
          </div>
        </div>
      </div>
    );
  }

  if (error || !po) {
    return (
      <div className="page">
        <div className="panel">
          <div className="alert alert--error">{error || 'Work order not found'}</div>
          <button type="button" className="btn btn--sm" onClick={() => navigate('/kamdhenu/purchase-orders')}>
            Back to Work Order list
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div className="page__head-text">
          <button type="button" className="link-btn" onClick={() => navigate('/kamdhenu/purchase-orders')}>
            <ArrowLeftIcon size={14} /> All work orders
          </button>
          <h1 className="page__title">{po.poNumber}</h1>
          <p className="page__subtitle">
            {po.siteName} · WO {fmtDate(po.poDate)}
            {po.deliveryDate ? ` · Delivery ${fmtDate(po.deliveryDate)}` : ''}
          </p>
        </div>
        <div className="kerp-head-actions hide-on-mobile">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={!!busy}
            onClick={() => navigate(`/kamdhenu/purchase-orders/${id}/edit`)}
          >
            <EditIcon size={15} /> Edit
          </button>
          <button type="button" className="btn btn--ghost btn--sm" disabled={!!busy} onClick={doPrint}>
            Print / PDF
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={!!busy}
            onClick={() => setConfirmDelete(true)}
          >
            <TrashIcon size={15} /> Delete
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Work Order Details</h2>
          <KamdhenuProgress percent={po.donePercent} />
        </div>

        <KamdhenuMiniList
          columns={PO_ITEM_COLUMNS}
          rows={po.items || []}
          rowKey={(it) => it.id}
          footer={{
            equipmentName: 'Total',
            quantity: po.totalQty,
            inProgressQty: po.progressQty,
            inProgressPercent: po.progressPercent,
            doneQty: po.totalDoneQty,
            donePercent: po.donePercent,
            pendingQty: po.totalPendingQty,
            pendingPercent:
              po.totalQty > 0 ? Math.round((po.totalPendingQty / po.totalQty) * 1000) / 10 : 0,
          }}
          emptyText="No equipment lines on this work order."
        />
      </div>

      {/* Material Stock for this work order — IN, OUT and the balance, straight
          from the stock ledger, so it always agrees with the Material Stock
          page rather than being recomputed here. */}
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Material Stock</h2>
        </div>
        {(po.materialStock || []).length === 0 ? (
          <div className="panel__empty">No material movement recorded against this work order yet.</div>
        ) : (
          <KamdhenuMiniList
            columns={[
              { key: 'materialName', label: 'Material', strong: true },
              { key: 'materialCode', label: 'Code', render: (m) => m.materialCode || '—' },
              { key: 'inQty', label: 'IN Qty', render: (m) => fmtQty(m.inQty) },
              { key: 'outQty', label: 'OUT Qty', render: (m) => fmtQty(m.outQty) },
              { key: 'currentQty', label: 'Stock Quantity', render: (m) => fmtQty(m.currentQty) },
            ]}
            rows={po.materialStock}
            rowKey={(m) => m.materialId}
          />
        )}
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Material IN against this Work Order</h2>
        </div>
        {materialIns.length === 0 ? (
          <div className="panel__empty">No material IN vouchers yet.</div>
        ) : (
          <KamdhenuMiniList
            columns={[
              { key: 'voucherNumber', label: 'Voucher', strong: true },
              { key: 'inDate', label: 'Date', render: (mi) => fmtDate(mi.inDate) },
              { key: 'items', label: 'Items', render: (mi) => (mi.items || []).length },
            ]}
            rows={materialIns}
          />
        )}
      </div>

      {/* Material OUT, mirroring the IN panel above it — same columns, same
          shape — so the two sides of this work order's material movement read
          the same way. The balance of the two is the Material Stock panel. */}
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Material OUT against this Work Order</h2>
        </div>
        {materialOuts.length === 0 ? (
          <div className="panel__empty">No material OUT vouchers yet.</div>
        ) : (
          <KamdhenuMiniList
            columns={[
              { key: 'voucherNumber', label: 'Voucher', strong: true },
              { key: 'outDate', label: 'Date', render: (mo) => fmtDate(mo.outDate) },
              { key: 'items', label: 'Items', render: (mo) => (mo.items || []).length },
            ]}
            rows={materialOuts}
          />
        )}
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Job Works against this Work Order</h2>
        </div>
        {jobWorks.length === 0 ? (
          <div className="panel__empty">No job work entries yet.</div>
        ) : (
          <KamdhenuMiniList
            columns={[
              { key: 'jwNumber', label: 'JW No', strong: true },
              { key: 'workDate', label: 'Date', render: (jw) => fmtDate(jw.workDate) },
              { key: 'equipmentName', label: 'Equipment' },
              { key: 'startQty', label: 'Start Qty', render: (jw) => fmtQty(jw.startQty) },
              { key: 'doneQty', label: 'Done Qty', render: (jw) => fmtQty(jw.doneQty) },
              {
                key: 'status',
                label: 'Status',
                render: (jw) =>
                  jw.status === 'DONE' ? (
                    <span className="tag tag--success">Done</span>
                  ) : (
                    <span className="tag kerp-tag--warn">In Progress</span>
                  ),
              },
            ]}
            rows={jobWorks}
          />
        )}
      </div>

      {/* The same three actions as icons in the mobile header. Print keeps its
          own icon rather than a label — there is no room for text at 360px. */}
      <KamdhenuPageActions>
        <button
          type="button"
          className="kerp-hdr-btn"
          disabled={!!busy}
          onClick={() => navigate(`/kamdhenu/purchase-orders/${id}/edit`)}
          aria-label="Edit work order"
        >
          <EditIcon size={18} />
        </button>
        <button
          type="button"
          className="kerp-hdr-btn"
          disabled={!!busy}
          onClick={doPrint}
          aria-label="Print or save as PDF"
        >
          <DownloadIcon size={18} />
        </button>
        <button
          type="button"
          className="kerp-hdr-btn kerp-hdr-btn--danger"
          disabled={!!busy}
          onClick={() => setConfirmDelete(true)}
          aria-label="Delete work order"
        >
          <TrashIcon size={18} />
        </button>
      </KamdhenuPageActions>

      <KamdhenuConfirmDialog
        open={confirmDelete}
        title="Delete work order"
        message={`Delete ${po.poNumber} permanently? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={busy === 'delete'}
        onConfirm={doDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
