import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { useKerpIsMobile } from '../components/KamdhenuDataTable.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { ArrowLeftIcon, CheckIcon } from '../../components/icons.jsx';
import KamdhenuThumb from '../components/KamdhenuThumb.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';


/**
 * Mark As Done — completes equipment units by uploading their AFTER picture.
 *
 * Two steps: pick a job work that still has pending units, then upload one
 * picture per serial number. Uploading is what completes a unit, so there is
 * no separate "status" control to get out of sync with the pictures.
 *
 * Everything downstream updates itself: the same
 * `PATCH /job-works/:id/units/:unitId/after` endpoint the app already used
 * stamps the unit DONE + doneDate, recomputes the job work's doneQty (and
 * flips it to DONE once every unit is in), and Work Order progress and
 * Equipment Progress are both *derived* from those rows — so neither needs a
 * write of its own.
 *
 * Uploads go through `kamdhenuApi.upload`, the existing Azure blob lane shared
 * with the job-work before-pictures.
 */
export default function KamdhenuMarkDonePage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();
  const isMobile = useKerpIsMobile();

  const [jobWorks, setJobWorks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  // unitId -> uploaded image URL, staged until "Mark Done" is pressed.
  const [pictures, setPictures] = useState({});
  const [uploadingId, setUploadingId] = useState(null);
  const [saving, setSaving] = useState(false);

  // Step 1 lists only job works with work left — a DONE one has nothing to
  // mark, so offering it would be a dead end.
  useEffect(() => {
    let cancelled = false;
    kamdhenuApi.jobWorks
      .listAll({ status: 'IN_PROGRESS' })
      .then((res) => {
        if (cancelled) return;
        setJobWorks((res.jobWorks || []).filter((jw) => jw.status !== 'DONE'));
      })
      .catch((err) => !cancelled && toast.error(err.message || 'Could not load job works'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openJobWork = async (id) => {
    setSelectedId(id);
    setPictures({});
    setLoadingDetail(true);
    try {
      const res = await kamdhenuApi.jobWorks.get(id);
      setDetail(res.jobWork);
    } catch (err) {
      toast.error(err.message || 'Could not load the job work');
      setSelectedId(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const pendingUnits = useMemo(
    () => (detail?.units || []).filter((u) => u.status !== 'DONE'),
    [detail]
  );

  const pickPicture = async (unitId, e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be re-picked after removing it
    if (!file) return;
    // Accept any image type, not just an explicit jpeg/png list: a camera
    // capture can report a vendor mime type (or an empty one) on some Android
    // devices, and rejecting the photo the user just took would be the worst
    // possible failure for this flow. The backend still validates.
    if (file.type && !file.type.startsWith('image/')) {
      toast.error('Please choose an image file');
      return;
    }
    setUploadingId(unitId);
    try {
      const res = await kamdhenuApi.upload([file]);
      const url = res.files?.[0]?.url;
      if (!url) throw new Error('Upload failed');
      setPictures((p) => ({ ...p, [unitId]: url }));
    } catch (err) {
      toast.error(err.message || 'Could not upload the picture');
    } finally {
      setUploadingId(null);
    }
  };

  const readyIds = Object.keys(pictures);

  const markDone = async () => {
    if (!readyIds.length) return;
    setSaving(true);
    try {
      // Sequential, not parallel: each call recomputes the parent job work's
      // doneQty, and concurrent recomputes could read the same stale count.
      for (const unitId of readyIds) {
        await kamdhenuApi.jobWorks.uploadUnitAfter(selectedId, unitId, pictures[unitId]);
      }
      toast.success(
        readyIds.length === 1 ? '1 unit marked done' : `${readyIds.length} units marked done`
      );
      navigate('/kamdhenu/equipment-progress');
    } catch (err) {
      toast.error(err.message || 'Could not mark the units done');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <button
        className="btn btn--ghost btn--sm back-btn"
        onClick={() => (selectedId ? setSelectedId(null) : navigate('/kamdhenu/equipment-progress'))}
      >
        <ArrowLeftIcon size={15} /> {selectedId ? 'Choose another job work' : 'Back to Equipment Progress'}
      </button>

      <div className="page__head page__head--row">
        <div className="page__head-text">
          <h1 className="page__title">Mark As Done</h1>
          <p className="page__subtitle">
            {selectedId
              ? 'Upload the after picture for each unit you are completing.'
              : 'Pick the job work whose units you want to complete.'}
          </p>
        </div>
      </div>

      {/* ---- Step 1: pick a pending job work ---- */}
      {!selectedId && (
        <div className="panel">
          {loading ? (
            <div className="panel__empty">
              <span className="spinner" /> Loading job works…
            </div>
          ) : jobWorks.length === 0 ? (
            <div className="panel__empty">No pending job works — everything is already done.</div>
          ) : (
            <div className="table-wrap kerp-mini-table">
              <table className="task-table">
                <thead>
                  <tr>
                    <th>Job Work No.</th>
                    <th>Date</th>
                    <th>Site</th>
                    <th>Equipment</th>
                    <th>Pending</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {jobWorks.map((jw) => (
                    <tr key={jw.id} className="row-clickable" onClick={() => openJobWork(jw.id)}>
                      <td className="task-table__name">{jw.jwNumber}</td>
                      <td>{fmtDate(jw.workDate)}</td>
                      <td>{jw.siteName || '—'}</td>
                      <td>{jw.equipmentName || '—'}</td>
                      <td>
                        <span className="tag kerp-tag--warn">{jw.pendingQty}</span>
                      </td>
                      <td className="table-actions">
                        <button type="button" className="btn btn--sm">
                          Select
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---- Step 2: one after-picture per serial ---- */}
      {selectedId && (
        <div className="panel">
          {loadingDetail ? (
            <div className="panel__empty">
              <span className="spinner" /> Loading units…
            </div>
          ) : pendingUnits.length === 0 ? (
            <div className="panel__empty">Every unit on this job work is already done.</div>
          ) : (
            <>
              <div className="panel__head">
                <h2 className="panel__title">
                  {detail?.jwNumber} · {detail?.equipmentName}
                </h2>
              </div>
              {/* Mobile: one card per unit. As a table the After Picture
                  column fell off-screen, which hid the camera button — the
                  primary action of this whole screen. */}
              {isMobile ? (
                <div className="kerp-unit-cards">
                  {pendingUnits.map((u) => (
                    <div className="kerp-unit-card" key={u.id}>
                      <div className="kerp-unit-card__head">
                        <span className="kerp-unit-card__serial">{u.serialNumber}</span>
                        <span className={`tag ${pictures[u.id] ? 'tag--success' : 'kerp-tag--warn'}`}>
                          {pictures[u.id] ? 'Ready' : 'Pending'}
                        </span>
                      </div>
                      <div className="kerp-unit-card__sub">{detail?.equipmentName || '—'}</div>
                      {pictures[u.id] ? (
                        <KamdhenuThumb
                          url={pictures[u.id]}
                          alt={`After ${u.serialNumber}`}
                          onRemove={() =>
                            setPictures((p) => {
                              const next = { ...p };
                              delete next[u.id];
                              return next;
                            })
                          }
                        />
                      ) : (
                        <KamdhenuImagePicker
                          onPick={(e) => pickPicture(u.id, e)}
                          disabled={uploadingId !== null}
                          busy={uploadingId === u.id}
                        />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
              <div className="table-wrap kerp-mini-table">
                <table className="task-table">
                  <thead>
                    <tr>
                      <th>Equipment</th>
                      <th>Serial Number</th>
                      <th>Status</th>
                      <th>After Picture</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingUnits.map((u) => (
                      <tr key={u.id} className="kerp-table__row--static">
                        <td>{detail?.equipmentName || '—'}</td>
                        <td className="task-table__name">{u.serialNumber}</td>
                        <td>
                          <span className={`tag ${pictures[u.id] ? 'tag--success' : 'kerp-tag--warn'}`}>
                            {pictures[u.id] ? 'Ready' : 'Pending'}
                          </span>
                        </td>
                        <td>
                          {pictures[u.id] ? (
                            <KamdhenuThumb
                              url={pictures[u.id]}
                              alt={`After ${u.serialNumber}`}
                              onRemove={() =>
                                setPictures((p) => {
                                  const next = { ...p };
                                  delete next[u.id];
                                  return next;
                                })
                              }
                            />
                          ) : (
                            <KamdhenuImagePicker
                              onPick={(e) => pickPicture(u.id, e)}
                              disabled={uploadingId !== null}
                              busy={uploadingId === u.id}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              )}

              <div className="kerp-head-actions" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="btn"
                  disabled={saving || uploadingId !== null || readyIds.length === 0}
                  onClick={markDone}
                >
                  {saving ? (
                    <span className="spinner" />
                  ) : (
                    <>
                      <CheckIcon size={15} /> Mark Done
                      {readyIds.length > 0 ? ` (${readyIds.length})` : ''}
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
