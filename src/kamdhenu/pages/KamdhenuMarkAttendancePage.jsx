import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import { scanFace } from '../../native/faceScanner.js';
import { CheckIcon } from '../../components/icons.jsx';

const time = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

/**
 * MARKED ATTENDANCE — one page, two flows, decided by the signed-in role.
 *
 * SUPERVISOR / ADMIN: a searchable list of their site's workers, each row
 * offering the single action that worker's day allows. No face check — the
 * person is standing in front of them.
 *
 * WORKER (MEMBER tier — Painter, Mason…): no list at all. Their own card, a
 * photo, and one button. They cannot select anybody else, and the API ignores
 * a posted `userId` for this tier, so there is nothing to bypass.
 *
 * `nextAction` comes from the server ('IN' | 'OUT' | 'DONE'), so the page never
 * works out which button to draw and can never offer a second IN.
 */
export default function KamdhenuMarkAttendancePage() {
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

  const mark = async (userId, direction, file) => {
    setBusyId(userId || 'me');
    setError('');
    try {
      // A worker's own punch carries a freshly computed embedding; the server
      // compares it to the one stored on their member record. A supervisor
      // marking on someone's behalf sends no descriptor and needs none.
      const faceDescriptor = file ? JSON.stringify(await scanFace(file)) : undefined;
      const res = await kamdhenuApi.attendance.mark({ userId, direction, photo: file || undefined, faceDescriptor });
      setPhoto(null);
      setResult({
        tone: 'success',
        title: `Marked ${direction}`,
        message: `${direction === 'IN' ? 'In' : 'Out'} at ${time(res.attendance?.[direction === 'IN' ? 'inAt' : 'outAt'])}.`,
      });
      await load();
    } catch (err) {
      // A refused punch is something the user must act on, so it opens the
      // dialog rather than flashing past as a toast.
      setResult({ tone: 'error', title: 'Could not mark attendance', message: err.message });
    } finally {
      setBusyId(null);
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
    {
      key: 'action',
      label: 'Action',
      render: (r) => {
        const next = nextFor(r);
        if (next === 'DONE') return <span className="kerp-att__done"><CheckIcon size={14} /> Done</span>;
        return (
          <button
            type="button"
            className={`btn btn--sm ${next === 'OUT' ? 'btn--ghost' : ''}`}
            disabled={busyId === r.userId}
            onClick={() => mark(r.userId, next)}
          >
            {busyId === r.userId ? <span className="spinner" /> : `Mark ${next}`}
          </button>
        );
      },
    },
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
    >
      {error && <div className="alert alert--error">{error}</div>}
      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        mobileColumns={['name', 'inAt', 'outAt', 'status', 'action']}
        emptyText="No members found for this site."
      />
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
