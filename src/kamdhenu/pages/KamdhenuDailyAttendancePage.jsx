import { useCallback, useEffect, useState } from 'react';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import Modal from '../../components/Modal.jsx';
import { ChevronRightIcon } from '../../components/icons.jsx';

const time = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—';

const iso = (d) => d.toISOString().slice(0, 10);
const shift = (value, days) => {
  const d = new Date(`${value}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
};
const pretty = (value) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/**
 * DAILY ATTENDANCE — every worker in scope for one day.
 *
 * Columns are exactly In / Out / In Pic / Out Pic / Work Hour / Status, with
 * the member's name leading so a row can be identified at all.
 *
 * Work Hour comes from the SERVER (`workHours`), computed from the two
 * timestamps. It is deliberately not recalculated here: subtracting formatted
 * strings in the browser is the timezone-unsafe arithmetic that gets this
 * wrong, and two implementations would eventually disagree.
 */
export default function KamdhenuDailyAttendancePage() {
  const [date, setDate] = useState(() => iso(new Date()));
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await kamdhenuApi.attendance.daily({ date, q: search || undefined, page, pageSize: 20 });
      setRows(res.records || []);
      setSummary(res.summary || null);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total || 0);
    } catch (err) {
      setError(err.message || 'Could not load attendance');
    } finally {
      setLoading(false);
    }
  }, [date, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  /** A thumbnail that opens full size, or a plain "No image" — a missing
   *  picture must not break the row. */
  const pic = (url, who, which) =>
    url ? (
      <button type="button" className="kerp-att__thumb" onClick={() => setPreview({ url, who, which })}>
        <img src={url} alt={`${which} photo for ${who}`} loading="lazy" />
      </button>
    ) : (
      <span className="kerp-att__nopic">No image</span>
    );

  const columns = [
    { key: 'name', label: 'Member', render: (r) => <span className="task-table__name">{r.name}</span> },
    { key: 'inAt', label: 'In', render: (r) => time(r.inAt) },
    { key: 'outAt', label: 'Out', render: (r) => time(r.outAt) },
    { key: 'inImageUrl', label: 'In Pic', render: (r) => pic(r.inImageUrl, r.name, 'In') },
    { key: 'outImageUrl', label: 'Out Pic', render: (r) => pic(r.outImageUrl, r.name, 'Out') },
    { key: 'workHours', label: 'Work Hour', render: (r) => r.workHours || '—' },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <span className={`tag kerp-att--${String(r.status).toLowerCase()}`}>{r.status}</span>,
    },
  ];

  return (
    <KamdhenuListPage
      title="Daily Attendance"
      search={search}
      onSearchChange={(v) => { setSearch(v); setPage(1); }}
      searchPlaceholder="Search members…"
      count={total}
      countLabel="Members"
      pagination={{ page, totalPages, onPageChange: setPage }}
      beforeFilters={
        <>
          {/* Prev / date / next, with the picker itself as the middle control
              so a distant date needs no repeated tapping. */}
          <div className="kerp-att__datebar">
            <button type="button" className="icon-btn kerp-pager__btn kerp-pager__btn--prev" onClick={() => setDate(shift(date, -1))} aria-label="Previous day">
              <ChevronRightIcon size={16} />
            </button>
            <label className="kerp-att__date">
              <span className="kerp-sr-only">Date</span>
              <input className="input" type="date" value={date} max={iso(new Date())} onChange={(e) => { setDate(e.target.value); setPage(1); }} />
              <span className="kerp-att__date-label">{pretty(date)}</span>
            </label>
            <button type="button" className="icon-btn kerp-pager__btn" disabled={date >= iso(new Date())} onClick={() => setDate(shift(date, 1))} aria-label="Next day">
              <ChevronRightIcon size={16} />
            </button>
          </div>

          {summary && (
            <div className="kerp-att__summary">
              <span><strong>{summary.present}</strong> Present</span>
              <span><strong>{summary.incomplete}</strong> Incomplete</span>
              <span><strong>{summary.absent}</strong> Absent</span>
            </div>
          )}
        </>
      }
    >
      {error && <div className="alert alert--error">{error}</div>}

      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        emptyText="No attendance records found for this day."
      />

      {preview && (
        <Modal title={`${preview.which} photo — ${preview.who}`} onClose={() => setPreview(null)}>
          <img className="kerp-att__preview" src={preview.url} alt={`${preview.which} photo for ${preview.who}`} />
        </Modal>
      )}
    </KamdhenuListPage>
  );
}
