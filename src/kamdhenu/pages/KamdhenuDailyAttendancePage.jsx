import { useCallback, useEffect, useState } from 'react';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuAttendanceStats from '../components/KamdhenuAttendanceStats.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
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

  /**
   * A thumbnail that opens full size IN A NEW TAB, or a plain "No image" — a
   * missing picture must not break the row.
   *
   * It used to open an in-page modal. A new tab is what every other picture in
   * this ERP does (Materials, Equipment, Job Work, Mark As Done all go through
   * the same component), and it also gives the viewer the browser's own zoom,
   * rotate and save — which a modal would have had to reimplement badly.
   */
  const pic = (url, who, which) => (
    <KamdhenuImageLink
      url={url}
      className="kerp-att__thumb-img"
      alt={`${which} photo for ${who}`}
      fallback={<span className="kerp-att__nopic">No image</span>}
    />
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
      /*
       * The date sits in `headExtra`, which the shell renders in the SAME row as
       * the search box — the two are one thought ("which people, on which day")
       * and had no reason to be stacked. `headExtra` also keeps the row present
       * on mobile, where the search moves into the header and the row would
       * otherwise collapse and take the date picker with it.
       */
      headExtra={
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
      }
      /* The same five cards the Monthly page leads with — `todayLabel` because
         over one day a "rate" is just present-over-headcount said twice. */
      beforeFilters={<KamdhenuAttendanceStats summary={summary} todayLabel />}
    >
      {error && <div className="alert alert--error">{error}</div>}

      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        emptyText="No attendance records found for this day."
      />

    </KamdhenuListPage>
  );
}
