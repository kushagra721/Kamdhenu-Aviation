import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import Modal from '../../components/Modal.jsx';
import { isNativeApp } from '../../utils/native.js';
import { liveScanFace, base64ToFile } from '../../native/faceScanner.js';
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
 *
 * ============================================================================
 *  ENROLMENT USES THE SAME LIVE SCANNER AS MARK IN / OUT — and that is the fix
 * ============================================================================
 *
 * It used to open the ordinary camera picker: take a photo, look at it, press
 * Confirm. Nothing checked the distance, the angle, the light or the focus, so
 * whatever the person happened to take became their reference vector forever.
 * That is what made attendance fail in the field — the probes were fine and the
 * ENROLMENTS were not, and no matching threshold can recover a reference
 * captured at arm's length, half-turned, in shadow.
 *
 * The scanner runs its alignment gate instead and fires by itself only once the
 * face is centred in the oval, close enough, facing forward, eyes open, evenly
 * lit, held still — and, on the captured still, sharp. Registration passes
 * `strict`, which tightens every one of those and holds for twice as long: a
 * bad probe costs one retry, a bad enrolment costs every punch that follows.
 *
 * There is therefore no preview-and-confirm step any more. The gate IS the
 * confirmation, and it judges the things a human glancing at a thumbnail
 * cannot.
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
  // Who is being enrolled right now — used only to name them in the busy
  // overlay and the result. The scanner itself is a full-screen native
  // activity, so there is no in-page capture UI any more.
  const [target, setTarget] = useState(null);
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
    startRegister(only);
    // `rows` is the trigger: it is what turns an id into a member to enrol.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, isWorker, registerFor, native]);

  /**
   * Enrol one member: open the aligned scanner, store what it captured.
   *
   * ONE STEP, deliberately. The old flow was capture → look at a thumbnail →
   * Confirm, and that middle step was theatre: a person glancing at a 200px
   * preview cannot judge whether the face is sharp enough, square-on enough or
   * large enough for the model, which is precisely what was going wrong. The
   * scanner's gate judges exactly those things and will not fire until they
   * hold, so its capture IS the confirmation.
   *
   * `busy` guards re-entry: the native activity takes a moment to appear, and
   * a second tap in that window would start a second scan.
   */
  const startRegister = async (member) => {
    if (!native) {
      setWebBlocked(true);
      return;
    }
    if (busy) return;
    setTarget(member);
    setBusy(true);
    try {
      const scan = await liveScanFace({
        title: `Register — ${member.name}`,
        // Every limit tightened, and held for twice as long. See liveScanFace.
        strict: true,
      });
      // Backing out of a camera is a normal thing to do and must not read as a
      // failure — no dialog, nothing changed.
      if (!scan) return;

      /*
       * The descriptor is the 128-float embedding the ANDROID layer produced
       * for this capture. Without it there is nothing to match against later,
       * so the server refuses the registration rather than storing a picture
       * that looks enrolled but can never verify anybody.
       */
      await kamdhenuApi.attendance.registerFace({
        userId: member.id,
        // The frame the scanner actually measured — so the picture on file and
        // the vector on file are the same moment, which the old two-step flow
        // could not guarantee.
        photo: base64ToFile(scan.photo, `face-${member.id}.jpg`) || undefined,
        faceDescriptor: JSON.stringify(scan.descriptor),
      });
      setResult({
        tone: 'success',
        title: 'Face registered',
        message: `${member.name}'s face is now on file. Ask them to mark attendance once to confirm it works.`,
      });
      await load();
    } catch (err) {
      setResult({ tone: 'error', title: 'Could not register the face', message: err.message });
    } finally {
      setBusy(false);
      setTarget(null);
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

      {/*
        No capture modal any more — the scanner is a full-screen native activity
        with its own oval, hints and hold. This covers only the gap AFTER it
        closes, while the descriptor and photo upload, so the page does not sit
        there looking as though the scan did nothing.
      */}
      {busy && target && (
        <Modal title={`Registering ${target.name}`} onClose={undefined}>
          <p className="modal__intro">
            <span className="spinner" /> Saving the captured face…
          </p>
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
