import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtDateTime, fmtQty } from '../components/kamdhenuFormat.js';
import { ArrowLeftIcon, TrashIcon } from '../../components/icons.jsx';
import KamdhenuThumb from '../components/KamdhenuThumb.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuMiniList from '../components/KamdhenuMiniList.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuPageActions from '../components/KamdhenuPageActions.jsx';

const IMAGE_TYPES = ['image/jpeg', 'image/png'];

/* Was a hand-rolled anchor doing the same job as `KamdhenuImageLink`, minus
   `noopener` and minus the stopPropagation every other picture in a clickable
   row needs. Folded in rather than left as a near-copy. */
const thumb = (url, alt) => (
  <KamdhenuImageLink url={url} className="kerp-jw-thumb" alt={alt} fallback="—" />
);

/** Job Work details — header info plus one row PER EQUIPMENT UNIT (serial,
 *  before/after pictures, status, done date and that serial's last done date).
 *  Each pending unit has its own "Upload After Picture" control; the unit
 *  completes individually and the header flips to DONE once every unit is. */
export default function KamdhenuJobWorkViewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [jw, setJw] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadingUnitId, setUploadingUnitId] = useState(null);
  // Delete moved here from the list: on a phone the list rows are tap targets
  // that open this page, and a destructive icon inside a scrolling list of them
  // is asking for accidents.
  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.jobWorks.remove(id);
      toast.success('Job work entry deleted');
      navigate('/kamdhenu/job-works');
    } catch (err) {
      toast.error(err.message || 'Could not delete the job work entry');
      setDeleteBusy(false);
      setDeleting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await kamdhenuApi.jobWorks.get(id);
        if (!cancelled) setJw(res.jobWork);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load the job work entry');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const onPickAfterFile = async (unit, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.error('Only JPEG or PNG images are allowed');
      return;
    }
    setUploadingUnitId(unit.id);
    try {
      const up = await kamdhenuApi.upload([file]);
      const url = up.files?.[0]?.url;
      if (!url) throw new Error('Upload failed');
      const res = await kamdhenuApi.jobWorks.uploadUnitAfter(id, unit.id, url);
      setJw(res.jobWork);
      if (res.jobWork?.status === 'DONE') {
        toast.success(`Job work ${res.jobWork?.jwNumber || ''} completed`.trim());
      } else {
        toast.success(`Unit ${unit.serialNumber} marked done`);
      }
    } catch (err) {
      toast.error(err.message || 'Could not upload the after picture');
    } finally {
      setUploadingUnitId(null);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="panel">
          <div className="panel__empty">
            <span className="spinner" /> Loading job work…
          </div>
        </div>
      </div>
    );
  }

  if (error || !jw) {
    return (
      <div className="page">
        <div className="panel">
          <div className="alert alert--error">{error || 'Job work entry not found'}</div>
          <button type="button" className="btn btn--sm" onClick={() => navigate('/kamdhenu/job-works')}>
            Back to Job Work
          </button>
        </div>
      </div>
    );
  }

  const units = jw.units || [];

  return (
    <div className="page">
      <div className="page__head">
        <div className="page__head-text">
          <button type="button" className="link-btn" onClick={() => navigate('/kamdhenu/job-works')}>
            <ArrowLeftIcon size={14} /> All job works
          </button>
          <h1 className="page__title">Job Work {jw.jwNumber}</h1>
          <p className="page__subtitle">
            {jw.siteName || '—'} · Work Order {jw.poNumber || '—'} · {jw.equipmentName || '—'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn--ghost btn--sm kerp-danger-btn hide-on-mobile"
          onClick={() => setDeleting(true)}
        >
          <TrashIcon size={15} /> Delete
        </button>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Details</h2>
        </div>
        <div className="kerp-detail-grid">
          <div>
            <div className="field__label">JW No</div>
            <div>{jw.jwNumber}</div>
          </div>
          <div>
            <div className="field__label">Work Order No</div>
            <div>{jw.poNumber || '—'}</div>
          </div>
          <div>
            <div className="field__label">Site</div>
            <div>{jw.siteName || '—'}</div>
          </div>
          <div>
            <div className="field__label">Equipment</div>
            <div>{jw.equipmentName || '—'}</div>
          </div>
          <div>
            <div className="field__label">Start Dt</div>
            <div>{fmtDate(jw.workDate)}</div>
          </div>
          <div>
            <div className="field__label">Days Worked</div>
            {/* `days` is already the backend's open-days figure: start date to
                completion, or to today while the job work is still open. */}
            <div>{jw.days ?? '—'}</div>
          </div>
          <div>
            <div className="field__label">Done Date</div>
            <div>{jw.doneDate ? fmtDate(jw.doneDate) : '—'}</div>
          </div>
          <div>
            <div className="field__label">Start Qty</div>
            <div>{fmtQty(jw.startQty)}</div>
          </div>
          <div>
            <div className="field__label">Done Qty</div>
            <div>{fmtQty(jw.doneQty)}</div>
          </div>
          <div>
            <div className="field__label">Status</div>
            <div>
              {jw.status === 'DONE' ? (
                <span className="tag tag--success">Done</span>
              ) : (
                <span className="tag kerp-tag--warn">In Progress</span>
              )}
            </div>
          </div>
          {/* Days Done — how long the job actually took, so it only means
              anything once it is finished. While the job work is still open
              `days` is a running count to today, which is what the "Days
              Worked" field above already shows; rendering the same number
              under a "done" label would claim a completion that hasn't
              happened, so the field is omitted entirely until then.

              This replaced a second "Days" field that rendered the identical
              `jw.days` expression as "Days Worked". */}
          {jw.status === 'DONE' && (
            <div>
              <div className="field__label">Days Done</div>
              <div>{jw.days ?? '—'}</div>
            </div>
          )}
          <div className="kerp-detail-grid__wide">
            <div className="field__label">Workers</div>
            <div>
              {(jw.members || []).length === 0
                ? '—'
                : jw.members.map((m) => `${m.memberName || '—'}${m.role ? ` (${m.role})` : ''}`).join(', ')}
            </div>
          </div>
        </div>
      </div>

      {/* Units — READ ONLY. Completing a unit (uploading its after picture)
          happens on Equipment Progress → Mark As Done; this page only shows
          what was recorded, so there is one place that can change a unit's
          state rather than two. */}
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Units</h2>
        </div>
        <KamdhenuMiniList
          columns={[
            { key: 'serialNumber', label: 'Serial No', strong: true },
            /* The UNIT rows carry the time as well as the day. A unit's start
               and completion are moments, not dates: "same day" and "four hours
               apart" are different facts, and the list above this one already
               gives the day at a glance. The job work's own header keeps the
               compact `fmtDate`. */
            { key: 'startDate', label: 'Start Dt', render: (u) => fmtDateTime(u.startDate) },
            {
              key: 'beforeImageUrl',
              label: 'Before Picture',
              render: (u) => <KamdhenuThumb url={u.beforeImageUrl} alt={`Before ${u.serialNumber}`} />,
            },
            {
              key: 'afterImageUrl',
              label: 'After Picture',
              render: (u) => <KamdhenuThumb url={u.afterImageUrl} alt={`After ${u.serialNumber}`} />,
            },
            {
              key: 'approverImageUrl',
              label: 'Approver Photo',
              render: (u) => <KamdhenuThumb url={u.approverImageUrl} alt={`Approver ${u.serialNumber}`} />,
            },
            { key: 'approverName', label: 'Approver Name', render: (u) => u.approverName || '—' },
            {
              key: 'status',
              label: 'Status',
              render: (u) => (
                <span className={`tag ${u.status === 'DONE' ? 'tag--success' : 'kerp-tag--warn'}`}>
                  {u.status === 'DONE' ? 'Done' : 'Pending'}
                </span>
              ),
            },
            { key: 'doneDate', label: 'Done Dt', render: (u) => fmtDateTime(u.doneDate) },
          ]}
          rows={units}
          emptyText="No units recorded on this job work."
        />
      </div>

      <KamdhenuPageActions>
        <button
          type="button"
          className="kerp-hdr-btn kerp-hdr-btn--danger"
          onClick={() => setDeleting(true)}
          aria-label="Delete job work"
        >
          <TrashIcon size={18} />
        </button>
      </KamdhenuPageActions>

      <KamdhenuConfirmDialog
        open={deleting}
        title="Delete job work entry"
        message={`Delete ${jw.jwNumber}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(false)}
      />
    </div>
  );
}
