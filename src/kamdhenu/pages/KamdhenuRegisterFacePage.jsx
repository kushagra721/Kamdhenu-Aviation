import { useCallback, useEffect, useState } from 'react';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import Modal from '../../components/Modal.jsx';
import { isNativeApp } from '../../utils/native.js';
import { scanFace } from '../../native/faceScanner.js';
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
 */
export default function KamdhenuRegisterFacePage() {
  const native = isNativeApp();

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
    { key: 'name', label: 'Member', render: (r) => <span className="task-table__name">{r.name}</span> },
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

      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        mobileColumns={['name', 'role', 'faceRegistered', 'action']}
        emptyText="No members found."
      />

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
            <KamdhenuImagePicker onPick={(e) => setPhoto(e.target.files?.[0] || null)} />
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
