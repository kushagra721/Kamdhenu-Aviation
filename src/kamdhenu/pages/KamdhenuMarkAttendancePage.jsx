import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import KamdhenuMemberPickerModal from '../components/KamdhenuMemberPickerModal.jsx';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import { scanFace } from '../../native/faceScanner.js';
import { nativePhoto, isCancel } from '../components/kamdhenuCapture.js';
import { isNativeApp } from '../../utils/native.js';
import { CheckIcon, PlusIcon } from '../../components/icons.jsx';

const time = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

/**
 * MARKED ATTENDANCE — one page, two flows, decided by the signed-in role.
 *
 * SUPERVISOR / ADMIN: a searchable list of their site's workers, read-only.
 * MARKING HAPPENS THROUGH THE TOP-RIGHT "Mark In" BUTTON, not from a per-row
 * control. One entry point rather than a button repeated down every row: the
 * picker already searches, already knows each member's next action, and
 * already handles the unenrolled case — a row button duplicated all of that in
 * a column too narrow to say anything useful on a phone.
 *
 * WORKER (MEMBER tier — Painter, Mason…): no list at all. Their own card, a
 * photo, and one button. They cannot select anybody else, and the API ignores
 * a posted `userId` for this tier, so there is nothing to bypass.
 *
 * `nextAction` comes from the server ('IN' | 'OUT' | 'DONE'), so the page never
 * works out which button to draw and can never offer a second IN.
 *
 * WEB MARKS DIRECTLY, ANDROID MATCHES THE FACE FIRST. On the web there is no
 * camera worth using and a supervisor is standing in front of the person, so
 * the punch goes straight through and is recorded as SUPERVISOR. In the app the
 * SELECTED member's face is scanned and checked against *their* enrolment —
 * never the supervisor's — and the record says FACE. The server enforces both:
 * a descriptor that arrives is always verified against the member the punch is
 * for, and an unenrolled member is refused outright.
 */
export default function KamdhenuMarkAttendancePage() {
  const navigate = useNavigate();
  const admin = useSelector(selectKamdhenuAdmin);
  const isWorker = admin?.role === 'MEMBER';

  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [picking, setPicking] = useState(false);

  /** One request per render of this page — the daily bundle already carries
   *  every worker's punch state, so there is no per-row lookup. */
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isWorker) {
        const res = await kamdhenuApi.attendance.today();
        setMe(res);
      } else {
        const res = await kamdhenuApi.attendance.daily({ q: search || undefined, page, pageSize: 20 });
        setRows(res.records || []);
        setTotalPages(res.pagination?.totalPages || 1);
        setTotal(res.pagination?.total || 0);
      }
    } catch (err) {
      setError(err.message || 'Could not load attendance');
    } finally {
      setLoading(false);
    }
  }, [isWorker, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  const nextFor = (r) => (!r.inAt ? 'IN' : !r.outAt ? 'OUT' : 'DONE');

  /**
   * Mark a punch.
   *
   * `file` is the captured photo when there is one. On Android it is also what
   * gets scanned into the descriptor the server verifies; on the web there is
   * no capture and the punch goes through unverified as SUPERVISOR — which is
   * exactly the split the product asks for, and the record distinguishes them.
   */
  const mark = async (userId, direction, file) => {
    setBusyId(userId || 'me');
    setError('');
    try {
      const faceDescriptor = file ? JSON.stringify(await scanFace(file)) : undefined;
      const res = await kamdhenuApi.attendance.mark({ userId, direction, photo: file || undefined, faceDescriptor });
      setPhoto(null);
      setPicking(false);
      setResult({
        tone: 'success',
        title: `Marked ${direction}`,
        message: `${direction === 'IN' ? 'In' : 'Out'} at ${time(res.attendance?.[direction === 'IN' ? 'inAt' : 'outAt'])}.`,
      });
      await load();
    } catch (err) {
      // Dropping the camera is a decision, not a failure — say nothing.
      if (isCancel(err)) return;
      /*
       * The server flags an unenrolled member distinctly from a mismatch, so
       * the dialog can offer the one action that actually helps rather than a
       * dead end. `fields` is where `ApiError`'s details land in the client.
       */
      const notRegistered = err.fields?.faceNotRegistered;
      setResult({
        tone: 'error',
        title: notRegistered ? 'Face is not registered' : 'Could not mark attendance',
        message: notRegistered
          ? 'Face is not registered. Please register the face before marking attendance.'
          : err.message,
        action: notRegistered ? { label: 'Register face', to: '/kamdhenu/attendance/faces' } : null,
      });
    } finally {
      setBusyId(null);
    }
  };

  /**
   * The supervisor's top-right action: pick a member, then punch them.
   *
   * On Android the SELECTED member's face is captured and scanned before the
   * request goes out; on the web it goes straight through. Either way the id
   * sent is the selected member's — the attendance belongs to them, never to
   * the supervisor holding the phone.
   */
  const markSelected = async (member, direction) => {
    const id = member.userId || member.id;
    if (!isNativeApp()) {
      await mark(id, direction);
      return;
    }
    setBusyId(id);
    try {
      const file = await nativePhoto(true, 'rear');
      if (!file) { setBusyId(null); return; }
      setBusyId(null);
      await mark(id, direction, file);
    } catch (err) {
      setBusyId(null);
      if (isCancel(err)) return;
      setResult({ tone: 'error', title: 'Could not open the camera', message: err.message });
    }
  };

  // ---------------------------------------------------------------- worker --
  if (isWorker) {
    const next = me?.nextAction;
    return (
      <KamdhenuListPage title="Marked Attendance">
        <div className="panel kerp-att-self">
          {loading ? (
            <div className="panel__empty"><span className="spinner" /> Loading…</div>
          ) : error ? (
            <div className="alert alert--error">{error}</div>
          ) : (
            <>
              <div className="kerp-att-self__head">
                <h2 className="panel__title">{me?.worker?.name}</h2>
                <p className="kerp-att-self__sub">
                  {me?.worker?.role}
                  {me?.worker?.siteName ? ` · ${me.worker.siteName}` : ''}
                </p>
              </div>

              <div className="kerp-detail-grid">
                <div><span className="kv__k">In</span><span className="kv__v">{time(me?.attendance?.inAt)}</span></div>
                <div><span className="kv__k">Out</span><span className="kv__v">{time(me?.attendance?.outAt)}</span></div>
                <div><span className="kv__k">Work hours</span><span className="kv__v">{me?.attendance?.workHours || '—'}</span></div>
                <div><span className="kv__k">Status</span><span className="kv__v">{me?.attendance?.status || 'Not marked'}</span></div>
              </div>

              {next === 'DONE' ? (
                <div className="panel__empty">Today&apos;s attendance is complete.</div>
              ) : (
                <>
                  {/* The photo is the record of who was at the camera. Once
                      Azure Face is configured it also becomes the verification
                      the server runs — until then it is stored as evidence and
                      the punch is recorded as SELFIE, not FACE. */}
                  <div className="kerp-imgpick__field">
                    <span className="kerp-imgpick__label">Photo for {next}</span>
                    <KamdhenuImagePicker
                      cameraOnly
                      facing="front"
                      onPick={(e) => setPhoto(e.target.files?.[0] || null)}
                      disabled={busyId === 'me'}
                    />
                    {photo && <span className="kerp-att-self__hint">{photo.name} ready.</span>}
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={busyId === 'me' || !photo}
                    onClick={() => mark(null, next, photo)}
                  >
                    {busyId === 'me' ? <span className="spinner" /> : <><CheckIcon size={15} /> Mark {next}</>}
                  </button>
                  {!photo && <p className="kerp-att-self__hint">Take a photo to mark your attendance.</p>}
                </>
              )}
            </>
          )}
        </div>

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

  // ------------------------------------------------------------ supervisor --
  const columns = [
    { key: 'name', label: 'Member', render: (r) => <span className="task-table__name">{r.name}</span> },
    { key: 'role', label: 'Role' },
    { key: 'inAt', label: 'In', render: (r) => time(r.inAt) },
    { key: 'outAt', label: 'Out', render: (r) => time(r.outAt) },
    { key: 'status', label: 'Status', render: (r) => <span className={`tag kerp-att--${String(r.status).toLowerCase()}`}>{r.status}</span> },
  ];

  return (
    <KamdhenuListPage
      title="Marked Attendance"
      search={search}
      onSearchChange={(v) => { setSearch(v); setPage(1); }}
      searchPlaceholder="Search members…"
      count={total}
      countLabel="Members"
      pagination={{ page, totalPages, onPageChange: setPage }}
      create={{ label: 'Mark In', Icon: PlusIcon, onClick: () => setPicking(true) }}
    >
      {error && <div className="alert alert--error">{error}</div>}
      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        mobileColumns={['name', 'inAt', 'outAt', 'status']}
        emptyText="No members found for this site."
      />
      {/* Pick a member, then punch them. The rows it renders come from the
          daily bundle already on screen, so opening this costs no request. */}
      {picking && (
        <KamdhenuMemberPickerModal
          title="Mark attendance"
          members={rows}
          requireFace={isNativeApp()}
          actionFor={nextFor}
          busyId={busyId}
          onSelect={markSelected}
          onAddFace={(m) => {
            setPicking(false);
            navigate('/kamdhenu/attendance/faces', { state: { registerFor: m.userId || m.id } });
          }}
          onClose={() => setPicking(false)}
        />
      )}

      <KamdhenuResultDialog
        open={!!result}
        tone={result?.tone || 'error'}
        title={result?.title}
        message={result?.message}
        actionLabel={result?.action?.label}
        onAction={result?.action ? () => { setResult(null); navigate(result.action.to); } : undefined}
        onClose={() => setResult(null)}
      />
    </KamdhenuListPage>
  );
}
