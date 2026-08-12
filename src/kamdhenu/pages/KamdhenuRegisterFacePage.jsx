import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import Modal from '../../components/Modal.jsx';
import { isNativeApp } from '../../utils/native.js';
import { scanFace } from '../../native/faceScanner.js';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import { CameraIcon } from '../../components/icons.jsx';

/**
 * REGISTER FACE — enrol a worker's face for attendance verification.
 *
 * **Registration is mobile-app only.** On the web the Register button opens an
 * explanatory modal instead of a camera. The check is `isNativeApp()` — the
 * same signal `main.jsx` uses to choose the native shell — so it is the *app*
 * that is required, not merely a small screen: a phone browser is web too, and
 * blocking by viewport width would be both wrong and easy to defeat by
 * rotating the device.
 *
 * TWO SHAPES, BY ROLE. A SUPERVISOR gets the roster and enrols whoever they
 * pick — the face is stored against the SELECTED member, and the server
 * re-derives that target rather than trusting the posted id. A WORKER gets no
 * list at all: their own card and one button, because the only face they may
 * enrol is their own and a list of one is just a list to scroll past.
 */
export default function KamdhenuRegisterFacePage() {
  const native = isNativeApp();
  const location = useLocation();
  const admin = useSelector(selectKamdhenuAdmin);
  const isWorker = admin?.role === 'MEMBER';
  // Arrives from the Marked Attendance picker's "Add face", so the supervisor
  // lands on the member they were already trying to punch.
  const registerFor = location.state?.registerFor || null;

  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [webBlocked, setWebBlocked] = useState(false);
  const [target, setTarget] = useState(null); // the worker being enrolled
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await kamdhenuApi.attendance.faces({ q: search || undefined, page, pageSize: 20 });
      setRows(res.members || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total || 0);
    } catch (err) {
      setError(err.message || 'Could not load members');
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    load();
  }, [load]);

  /*
   * One target, no choice to make — open the capture straight away.
   *   worker      the only face they may enrol is their own
   *   registerFor the supervisor already chose, on the previous screen
   *
   * THIS USED TO REOPEN FOREVER. `confirm()` clears `target` and then reloads
   * the list; the new `rows` re-ran this effect, which found the same single
   * member and opened the camera again — so finishing a registration launched
   * another one, and the only way out was to leave the page. Two guards, and
   * both are needed:
   *
   *   `openedRef`   fires at most ONCE per visit. This is the actual fix for
   *                 the loop: the post-save reload cannot reopen anything.
   *   faceRegistered  never auto-opens for somebody already enrolled. Landing
   *                 on this page is not a request to REPLACE a face that is
   *                 already on file; the row's Update button is.
   *
   * Re-enrolling deliberately still works — it is just an explicit tap.
   */
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current || target || rows.length === 0) return;
    const only = isWorker ? rows[0] : registerFor ? rows.find((r) => r.id === registerFor) : null;
    if (!only) return;
    openedRef.current = true;
    if (only.faceRegistered) return;
    if (!native) { setWebBlocked(true); return; }
    setPhoto(null);
    setTarget(only);
    // `rows` is the trigger: it is what turns an id into a member to enrol.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, isWorker, registerFor, native]);

  const startRegister = (member) => {
    if (!native) {
      setWebBlocked(true);
      return;
    }
    setPhoto(null);
    setTarget(member);
  };

  const confirm = async () => {
    setBusy(true);
    try {
      /*
       * The descriptor is the 128-float embedding the ANDROID layer produced
       * for this capture — see `scanFace` in native/faceScanner.js. Without it
       * there is nothing to match against later, so the server refuses the
       * registration rather than storing a picture that looks enrolled but
       * can never verify anybody.
       */
      const faceDescriptor = await scanFace(photo);
      await kamdhenuApi.attendance.registerFace({
        userId: target.id,
        photo,
        faceDescriptor: JSON.stringify(faceDescriptor),
      });
      setTarget(null);
      setPhoto(null);
      setResult({ tone: 'success', title: 'Face registered', message: `${target.name}'s face is now on file.` });
      await load();
    } catch (err) {
      setResult({ tone: 'error', title: 'Could not register the face', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Member',
      // The enrolled picture beside the name, so a supervisor scanning the list
      // can see WHO is on file rather than only that somebody is.
      render: (r) => (
        <span className="kerp-face-cell">
          <KamdhenuImageLink
            url={r.faceRegistered ? r.photoUrl : null}
            className="kerp-face-cell__img"
            alt={`${r.name}'s registered face`}
            title="Open the enrolled photo full size"
            fallback={(
              <span className="kerp-face-cell__img kerp-face-cell__img--empty">
                <CameraIcon size={13} />
              </span>
            )}
          />
          <span className="task-table__name">{r.name}</span>
        </span>
      ),
    },
    { key: 'role', label: 'Role' },
    { key: 'siteName', label: 'Site', render: (r) => r.siteName || '—' },
    {
      key: 'faceRegistered',
      label: 'Face',
      render: (r) => (
        <span className={`tag ${r.faceRegistered ? 'kerp-att--present' : 'kerp-att--absent'}`}>
          {r.faceRegistered ? 'Registered' : 'Not registered'}
        </span>
      ),
    },
    {
      key: 'action',
      label: '',
      render: (r) => (
        <button type="button" className="btn btn--sm btn--ghost" onClick={() => startRegister(r)}>
          <CameraIcon size={14} /> {r.faceRegistered ? 'Update' : 'Register'}
        </button>
      ),
    },
  ];

  return (
    <KamdhenuListPage
      title="Register Face"
      search={search}
      onSearchChange={(v) => { setSearch(v); setPage(1); }}
      searchPlaceholder="Search members…"
      count={total}
      countLabel="Members"
      pagination={{ page, totalPages, onPageChange: setPage }}
      beforeFilters={
        !native && (
          <div className="alert alert--warn">
            Face registration needs the mobile app — the face is scanned on the device. You can review who is enrolled
            here, and a supervisor can still mark attendance manually from the web.
          </div>
        )
      }
    >
      {error && <div className="alert alert--error">{error}</div>}

      {isWorker ? (
        <div className="panel kerp-att-self">
          {loading ? (
            <div className="panel__empty"><span className="spinner" /> Loading…</div>
          ) : (
            <>
              <div className="kerp-face-self">
                {/* THE ENROLLED PICTURE. `photoUrl` is what the capture stored
                    alongside the descriptor, so showing it is how somebody
                    confirms the right face is on file — a status word alone
                    cannot tell you it enrolled the person standing next to
                    them. The descriptor itself never leaves the server. */}
                <KamdhenuImageLink
                  url={rows[0]?.faceRegistered ? rows[0]?.photoUrl : null}
                  className="kerp-face-self__img"
                  alt="Your registered face"
                  fallback={(
                    <span className="kerp-face-self__img kerp-face-self__img--empty">
                      <CameraIcon size={22} />
                    </span>
                  )}
                />
                <div className="kerp-att-self__head">
                  <h2 className="panel__title">{rows[0]?.name || admin?.name}</h2>
                  <p className="kerp-att-self__sub">
                    {rows[0]?.faceRegistered
                      ? 'Your face is registered. Capture again to replace it.'
                      : 'No face registered yet.'}
                  </p>
                  {rows[0]?.faceRegistered && rows[0]?.faceRegisteredAt && (
                    <p className="kerp-att-self__sub">
                      Registered {new Date(rows[0].faceRegisteredAt).toLocaleDateString('en-GB', {
                        day: '2-digit', month: 'short', year: 'numeric',
                      })}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => rows[0] && startRegister(rows[0])}
                disabled={!rows[0]}
              >
                <CameraIcon size={15} /> {rows[0]?.faceRegistered ? 'Update my face' : 'Register my face'}
              </button>
            </>
          )}
        </div>
      ) : (
      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        mobileColumns={['name', 'role', 'faceRegistered', 'action']}
        emptyText="No members found."
      />
      )}

      {/* Capture → preview → Retake / Confirm, using the shared picker so the
          native camera path is the one the rest of the app already uses. */}
      {target && (
        <Modal title={`Register face — ${target.name}`} onClose={() => setTarget(null)}>
          <p className="modal__intro">Position the face inside the frame, fill it with the head, and keep the lighting even.</p>
          {photo ? (
            <>
              <img className="kerp-att__preview" src={URL.createObjectURL(photo)} alt="Captured face" />
              <div className="modal__actions">
                <button type="button" className="btn btn--ghost" onClick={() => setPhoto(null)} disabled={busy}>Retake</button>
                <button type="button" className="btn" onClick={confirm} disabled={busy}>
                  {busy ? <span className="spinner" /> : 'Confirm'}
                </button>
              </div>
            </>
          ) : (
            <KamdhenuImagePicker
              cameraOnly
              facing={isWorker ? 'front' : 'rear'}
              onPick={(e) => setPhoto(e.target.files?.[0] || null)}
            />
          )}
        </Modal>
      )}

      {webBlocked && (
        <Modal title="Face registration available on mobile" onClose={() => setWebBlocked(false)}>
          <p className="modal__intro">
            Face registration can only be completed using the mobile application. Please open the Kamdhenu Aviation
            mobile app to register a face.
          </p>
          <div className="modal__actions">
            <button type="button" className="btn" onClick={() => setWebBlocked(false)}>Got it</button>
          </div>
        </Modal>
      )}

      <KamdhenuResultDialog
        open={!!result}
        tone={result?.tone || 'error'}
        title={result?.title}
        message={result?.message}
        onClose={() => setResult(null)}
      />
    </KamdhenuListPage>
  );
}
