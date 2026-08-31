import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { useKerpIsMobile } from '../components/KamdhenuDataTable.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { geoStampPhoto } from '../components/kamdhenuGeoStamp.js';
import { ArrowLeftIcon, CheckIcon } from '../../components/icons.jsx';
import KamdhenuThumb from '../components/KamdhenuThumb.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuImageAnnotator from '../components/KamdhenuImageAnnotator.jsx';
import KamdhenuMiniList from '../components/KamdhenuMiniList.jsx';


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
    setApprovers({});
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

  // Approver capture, keyed by unit id like `pictures`: { url, name }.
  // Kept separate from `pictures` so a half-filled approver can never be
  // mistaken for a completed after picture, which is what gates Mark Done.
  const [approvers, setApprovers] = useState({});
  const [approverUnit, setApproverUnit] = useState(null); // unit awaiting the annotator

  const setApprover = (unitId, patch) =>
    setApprovers((a) => ({ ...a, [unitId]: { ...(a[unitId] || {}), ...patch } }));

  /** Same flow as Create Job Work: the picked photo goes through the annotator
   *  first, and the name typed on it is the approver's name. */
  const pickApprover = (unitId, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      toast.error('Please choose an image file');
      return;
    }
    setApproverUnit({ unitId, file });
  };

  const uploadApprover = async ({ file, serial }) => {
    const { unitId } = approverUnit;
    setApproverUnit(null);
    setUploadingId(unitId);
    try {
      // Stamped too: an approver photo is a sign-off record, and where and when
      // somebody signed a unit off is exactly what it is asked to prove.
      // AFTER the annotator, which flattens onto a fresh canvas and would
      // otherwise discard the stamp.
      const { file: stamped } = await geoStampPhoto(file);
      const res = await kamdhenuApi.upload([stamped]);
      const url = res.files?.[0]?.url;
      if (!url) throw new Error('Upload failed');
      // The annotator's label doubles as the approver's name.
      setApprover(unitId, { url, name: serial });
    } catch (err) {
      toast.error(err.message || 'Could not upload the approver photo');
    } finally {
      setUploadingId(null);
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
      /*
       * GPS-STAMP THE AFTER PICTURE, the same as attendance and the before
       * picture on the create form. This is the frame that completes the unit —
       * the proof the work was finished, and finished HERE. Place, coordinates
       * and moment are burned into the image so they travel with it.
       *
       * Best effort: no fix, no permission or a geocoder timeout each mean less
       * stamp, never a lost photo (see geoStampPhoto).
       */
      const { file: stamped } = await geoStampPhoto(file);
      const res = await kamdhenuApi.upload([stamped]);
      const url = res.files?.[0]?.url;
      if (!url) throw new Error('Upload failed');
      setPictures((p) => ({ ...p, [unitId]: url }));
    } catch (err) {
      toast.error(err.message || 'Could not upload the picture');
    } finally {
      setUploadingId(null);
    }
  };

  /**
   * A unit may only be completed with BOTH its after picture and its approver
   * capture — photo *and* name. The approver is the sign-off: a unit marked
   * done with nobody attached to it is exactly the record this screen exists to
   * prevent, so an incomplete unit is not "ready" rather than being submitted
   * with blank approver fields.
   *
   * The name comes from the label typed onto the approver photo in the
   * annotator, so in practice the two arrive together — but they are checked
   * separately because a photo can be uploaded and the flow abandoned.
   */
  const isUnitReady = (unitId) =>
    !!pictures[unitId] && !!approvers[unitId]?.url && !!(approvers[unitId]?.name || '').trim();

  const readyIds = Object.keys(pictures).filter(isUnitReady);
  /** Units with an after picture but no approver yet — the actionable gap. */
  const awaitingApprover = Object.keys(pictures).filter((id) => !isUnitReady(id));

  const markDone = async () => {
    if (!readyIds.length) return;
    setSaving(true);
    try {
      // Sequential, not parallel: each call recomputes the parent job work's
      // doneQty, and concurrent recomputes could read the same stale count.
      for (const unitId of readyIds) {
        await kamdhenuApi.jobWorks.uploadUnitAfter(selectedId, unitId, pictures[unitId], {
          approverImageUrl: approvers[unitId]?.url || '',
          approverName: approvers[unitId]?.name || '',
        });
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
            <KamdhenuMiniList
              columns={[
                { key: 'jwNumber', label: 'Job Work No.', strong: true },
                { key: 'workDate', label: 'Date', render: (jw) => fmtDate(jw.workDate) },
                { key: 'siteName', label: 'Site', render: (jw) => jw.siteName || '—' },
                { key: 'equipmentName', label: 'Equipment', render: (jw) => jw.equipmentName || '—' },
                {
                  key: 'pendingQty',
                  label: 'Pending',
                  render: (jw) => <span className="tag kerp-tag--warn">{jw.pendingQty}</span>,
                },
                {
                  key: 'select',
                  label: '',
                  render: (jw) => (
                    <button type="button" className="btn btn--sm" onClick={() => openJobWork(jw.id)}>
                      Select
                    </button>
                  ),
                },
              ]}
              rows={jobWorks}
              emptyText="No pending job works — everything is already done."
            />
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

                      {/* Both blocks carry their own heading. The card stacks
                          two pickers whose buttons are identical, and the
                          desktop table's column headers don't exist here — so
                          without these the user can't tell which photo they are
                          about to take. The heading stays after the picture is
                          uploaded, naming the thumbnail too. */}
                      <div className="kerp-unit-card__field">
                        <span className="kerp-imgpick__label">After Picture</span>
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

                      {/* Approver capture — same annotator flow as Create Job
                          Work: the label typed on the photo is the name. */}
                      <div className="kerp-unit-card__field">
                        <span className="kerp-imgpick__label">Approver Photo</span>
                        {approvers[u.id]?.url ? (
                          <div className="kerp-approver">
                            <KamdhenuThumb
                              url={approvers[u.id].url}
                              alt={`Approver ${u.serialNumber}`}
                              onRemove={() =>
                                setApprovers((a) => {
                                  const next = { ...a };
                                  delete next[u.id];
                                  return next;
                                })
                              }
                            />
                            <span className="kerp-approver__name">{approvers[u.id].name || '—'}</span>
                          </div>
                        ) : (
                          <KamdhenuImagePicker
                            onPick={(e) => pickApprover(u.id, e)}
                            disabled={uploadingId !== null}
                            busy={uploadingId === u.id}
                          />
                        )}
                      </div>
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
                      <th>Approver Photo</th>
                      <th>Approver Name</th>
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
                        <td>
                          {approvers[u.id]?.url ? (
                            <KamdhenuThumb
                              url={approvers[u.id].url}
                              alt={`Approver ${u.serialNumber}`}
                              onRemove={() =>
                                setApprovers((a) => {
                                  const next = { ...a };
                                  delete next[u.id];
                                  return next;
                                })
                              }
                            />
                          ) : (
                            <KamdhenuImagePicker
                              onPick={(e) => pickApprover(u.id, e)}
                              disabled={uploadingId !== null}
                              busy={uploadingId === u.id}
                            />
                          )}
                        </td>
                        <td>{approvers[u.id]?.name || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              )}

              {/* Says WHY the button is inert. A disabled control with no
                  explanation is the most common dead end on this screen — the
                  after picture is uploaded, the row looks finished, and the
                  missing piece is the approver. */}
              {awaitingApprover.length > 0 && (
                <div className="alert alert--warn" style={{ marginTop: 16 }} role="status">
                  {awaitingApprover.length === 1
                    ? '1 unit still needs an approver photo and name before it can be marked done.'
                    : `${awaitingApprover.length} units still need an approver photo and name before they can be marked done.`}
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
      {approverUnit && (
        // Same annotator as Create Job Work, captioned for what it is capturing
        // here: the person signing the unit off, not the unit's serial number.
        <KamdhenuImageAnnotator
          file={approverUnit.file}
          initialSerial={approvers[approverUnit.unitId]?.name || ''}
          onCancel={() => setApproverUnit(null)}
          onApply={uploadApprover}
          title="Approver photo"
          fieldLabel="Approver Name"
          placeholder="e.g. Ramesh Kumar"
          markerPlaceholder="Approver…"
          placeHint="Tap the photo where the approver is."
          missingError="Enter the approver's name."
        />
      )}
    </div>
  );
}
