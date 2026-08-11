import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';

const time = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
const dayLabel = (d) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * MONTHLY ATTENDANCE — one worker, one month, every calendar day present.
 *
 * A day with no record shows as ABSENT rather than being missing, so the month
 * is always complete and the totals add up. Days that have not happened yet
 * are marked `future` by the server and carry no status — a Thursday next week
 * is not an absence.
 *
 * A worker (MEMBER tier) gets their own month whatever they ask for; the
 * server forces the id, so there is no picker for them to misuse.
 */
export default function KamdhenuMonthlyAttendancePage() {
  const admin = useSelector(selectKamdhenuAdmin);
  const isWorker = admin?.role === 'MEMBER';

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [userId, setUserId] = useState('');
  const [members, setMembers] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // The member picker's options. Only a supervisor/admin has one, so a worker
  // never pays for this request.
  useEffect(() => {
    if (isWorker) return;
    kamdhenuApi.attendance
      .faces({ pageSize: 100 })
      .then((res) => {
        setMembers(res.members || []);
        setUserId((cur) => cur || res.members?.[0]?.id || '');
      })
      .catch(() => setMembers([]));
  }, [isWorker]);

  const load = useCallback(async () => {
    if (!isWorker && !userId) return;
    setLoading(true);
    setError('');
    try {
      const res = await kamdhenuApi.attendance.monthly({ month, year, userId: isWorker ? undefined : userId });
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load attendance');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [isWorker, userId, month, year]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    { key: 'date', label: 'Date', render: (r) => <span className="task-table__name">{dayLabel(r.date)}</span> },
    { key: 'inAt', label: 'In', render: (r) => time(r.inAt) },
    { key: 'outAt', label: 'Out', render: (r) => time(r.outAt) },
    { key: 'workHours', label: 'Work Hour', render: (r) => r.workHours || '—' },
    {
      key: 'status',
      label: 'Status',
      render: (r) =>
        r.status ? <span className={`tag kerp-att--${String(r.status).toLowerCase()}`}>{r.status}</span> : <span className="kerp-att__nopic">—</span>,
    },
  ];

  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - i);

  return (
    <KamdhenuListPage
      title="Monthly Attendance"
      count={data?.summary?.workingDays ?? null}
      countLabel="Days so far"
      filters={
        <>
          <div className="field">
            <label className="field__label">Month</label>
            <select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {MONTHS.map((label, i) => <option key={label} value={i + 1}>{label}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label">Year</label>
            <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {/* Withheld from a worker — the server pins them to their own record,
              so a picker could only ever mislead. */}
          {!isWorker && (
            <div className="field">
              <label className="field__label">Member</label>
              <select className="input" value={userId} onChange={(e) => setUserId(e.target.value)}>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          )}
        </>
      }
      beforeFilters={
        data && (
          <div className="kerp-att__monthhead">
            <div>
              <h2 className="panel__title">{data.worker?.name}</h2>
              <p className="kerp-att-self__sub">
                {MONTHS[data.month - 1]} {data.year}
                {data.worker?.siteName ? ` · ${data.worker.siteName}` : ''}
              </p>
            </div>
            <div className="kerp-att__summary">
              <span><strong>{data.summary.present}</strong> Present</span>
              <span><strong>{data.summary.incomplete}</strong> Incomplete</span>
              <span><strong>{data.summary.absent}</strong> Absent</span>
              <span><strong>{data.summary.totalHours}</strong> Total</span>
            </div>
          </div>
        )
      }
    >
      {error && <div className="alert alert--error">{error}</div>}
      <KamdhenuDataTable
        columns={columns}
        rows={data?.days || []}
        loading={loading}
        showSerial={false}
        emptyText="No attendance records for this month."
      />
    </KamdhenuListPage>
  );
}
