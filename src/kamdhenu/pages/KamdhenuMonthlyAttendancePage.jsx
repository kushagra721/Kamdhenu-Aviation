import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import { exportCsv, exportSheet } from '../components/kamdhenuExport.js';
import KamdhenuAttendanceStats from '../components/KamdhenuAttendanceStats.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  SearchIcon,
  DownloadIcon,
  CheckIcon,
  XIcon,
  ClockIcon,
  // Stand-ins rather than new art: GroupsIcon is already this app's "people"
  // glyph and ActivityIcon its trend line.
  GroupsIcon,
  ActivityIcon,
} from '../../components/icons.jsx';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "09:02" for the detailed export. 24-hour and zero-padded so a column of
 *  times sorts and reads as a column rather than a ragged list — the same form
 *  the Daily page's In/Out columns use. */
const time = (value) =>
  value ? new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';

/**
 * The three statuses this ERP actually produces, from `statusFor` on the
 * server: no IN → ABSENT, IN with no OUT → INCOMPLETE, both → PRESENT.
 *
 * The reference design carried Late / Half Day / Leave / Holiday / Weekly Off
 * as well. None of those exist here — there is no shift time to be late
 * against, no leave model and no roster — so they are deliberately absent
 * rather than rendered as cells that could never be filled.
 */
const STATUS = {
  PRESENT: { code: 'P', label: 'Present', cls: 'present' },
  INCOMPLETE: { code: 'I', label: 'Incomplete', cls: 'incomplete' },
  ABSENT: { code: 'A', label: 'Absent', cls: 'absent' },
};

const initials = (name) =>
  String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

/**
 * MONTHLY ATTENDANCE — the whole team as a matrix: workers down the side,
 * every calendar day across, one status per cell.
 *
 * Replaces a one-worker-per-month table that answered "how did this person
 * do". This answers "how did the site do", which is the question a supervisor
 * standing in front of the board actually has.
 *
 * THE FIRST COLUMN IS STICKY and the day grid scrolls under it, because a name
 * is what makes a row readable and 31 columns will never fit. Mobile / Role
 * are sticky too — until you scroll, at which point they collapse away to give
 * the calendar the width instead. See `scrolled` below.
 */
export default function KamdhenuMonthlyAttendancePage() {
  const admin = useSelector(selectKamdhenuAdmin);
  const isWorker = admin?.role === 'MEMBER';
  const isAdmin = admin?.role === 'ADMIN';

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [siteId, setSiteId] = useState('');
  const [sites, setSites] = useState([]);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cell, setCell] = useState(null); // the tapped cell's readout
  const [busyExport, setBusyExport] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef(null);

  /* Collapses Mobile and Role once the grid is scrolled off its start. They
     are identity, useful while you are reading names and pure width once you
     are reading dates — which is exactly when the calendar needs it. */
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  // Only an ADMIN may filter by site — a supervisor is pinned to their own by
  // the server, so a picker could only ever mislead them.
  useEffect(() => {
    if (!isAdmin) return;
    kamdhenuApi.sites
      .listAll()
      .then((res) => setSites(res.sites || []))
      .catch(() => setSites([]));
  }, [isAdmin]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await kamdhenuApi.attendance.monthlyMatrix({
        month, year, page, pageSize: 20,
        q: debounced || undefined,
        siteId: siteId || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load attendance');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [month, year, page, debounced, siteId]);

  useEffect(() => { load(); }, [load]);

  /* Click-outside closes the export menu — the same pattern the rest of this
     app uses for its dropdowns. Bound only while open, so there is no listener
     on the document for the 99% of the time the menu is shut. */
  useEffect(() => {
    if (!exportOpen) return undefined;
    const onDown = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [exportOpen]);

  const stepMonth = (delta) => {
    setPage(1);
    setCell(null);
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    setMonth(d.getUTCMonth() + 1);
    setYear(d.getUTCFullYear());
  };

  const onScroll = (e) => {
    const next = e.currentTarget.scrollLeft > 8;
    // Guarded so a scroll event per frame does not re-render the whole matrix.
    setScrolled((cur) => (cur === next ? cur : next));
  };

  const days = data?.days || [];
  const members = data?.members || [];
  const summary = data?.summary;

  /* Exports what is on screen — this page's members, one column per day —
     rather than re-querying, since the matrix IS the report. */
  const onExport = async () => {
    if (!members.length) return;
    setBusyExport(true);
    try {
      // `exportCsv` takes column descriptors, so the day columns are built the
      // same way the table builds them — one definition of what a cell says.
      const columns = [
        { key: 'name', label: 'Employee' },
        { key: 'mobile', label: 'Mobile' },
        { key: 'role', label: 'Role' },
        { key: 'siteName', label: 'Site' },
        ...days.map((d, i) => ({
          key: `d${d.day}`,
          label: String(d.day).padStart(2, '0'),
          value: (m) => STATUS[m.cells[i]]?.code || '',
        })),
        { key: 'present', label: 'Present' },
        { key: 'incomplete', label: 'Incomplete' },
        { key: 'absent', label: 'Absent' },
      ];
      await exportCsv(`attendance-${year}-${String(month).padStart(2, '0')}`, columns, members);
    } finally {
      setBusyExport(false);
      setExportOpen(false);
    }
  };

  /**
   * DETAILED EXPORT — one four-column block per day: Status / In / out / Hrs.
   *
   * A separate action rather than a replacement, because it answers a different
   * question. The plain export is the month at a glance, one letter per day, and
   * fits on a screen. This is the timesheet behind it, and at 31 days it is 124
   * day columns wide — useful in Excel, unreadable anywhere else.
   *
   * IT RE-QUERIES with `detail=1` and `all=1` rather than exporting what is on
   * screen: the grid holds one page of workers and no timestamps at all, so the
   * data for this simply is not here. `all=1` is what makes the file the whole
   * month for everyone in scope instead of the twenty rows being looked at.
   */
  const onDetailedExport = async () => {
    setBusyExport(true);
    try {
      const res = await kamdhenuApi.attendance.monthlyMatrix({
        month, year, q: debounced || undefined, siteId: siteId || undefined, detail: 1, all: 1,
      });
      const allDays = res.days || [];
      const allMembers = res.members || [];
      if (!allMembers.length) return;

      const LEAD = ['Employee', 'Mobile', 'Role', 'Site'];
      const PER_DAY = ['Status', 'In', 'out', 'Hrs'];

      /*
       * TWO HEADER ROWS. The first carries the identity labels and one day
       * number per block; the second carries the four sub-labels under each.
       * The day number is written once and MERGED across its four columns —
       * repeating it four times would read as four separate days.
       */
      const head1 = [...LEAD, ...allDays.flatMap((d) => [String(d.day).padStart(2, '0'), '', '', '']),
        'Present', 'Incomplete', 'Absent'];
      const head2 = [...LEAD.map(() => ''), ...allDays.flatMap(() => PER_DAY), '', '', ''];

      const body = allMembers.map((m) => {
        const cells = allDays.flatMap((_, i) => {
          const punch = m.punches?.[i] || null;
          return [
            // The same letter the grid shows, from the same status.
            STATUS[m.cells[i]]?.code || '',
            punch ? time(punch.inAt) : '',
            punch ? time(punch.outAt) : '',
            punch?.workHours || '',
          ];
        });
        return [m.name, m.mobile || '', m.role || '', m.siteName || '', ...cells,
          m.present, m.incomplete, m.absent];
      });

      // Each day's number spans its four columns on the first row; the identity
      // and total columns span the two header rows instead.
      const merges = [
        ...LEAD.map((_, c) => ({ s: { r: 0, c }, e: { r: 1, c } })),
        ...allDays.map((_, i) => {
          const c = LEAD.length + i * PER_DAY.length;
          return { s: { r: 0, c }, e: { r: 0, c: c + PER_DAY.length - 1 } };
        }),
        ...[0, 1, 2].map((i) => {
          const c = LEAD.length + allDays.length * PER_DAY.length + i;
          return { s: { r: 0, c }, e: { r: 1, c } };
        }),
      ];

      await exportSheet(
        `attendance-detailed-${year}-${String(month).padStart(2, '0')}`,
        [head1, head2, ...body],
        {
          merges,
          colWidths: [22, 14, 14, 16, ...allDays.flatMap(() => [8, 7, 7, 8]), 11, 12, 9],
          sheetName: `${MONTHS[month - 1]} ${year}`,
        }
      );
    } catch (err) {
      setError(err.message || 'Could not build the detailed export');
    } finally {
      setBusyExport(false);
      setExportOpen(false);
    }
  };

  const monthLabel = `${MONTHS[month - 1]} ${year}`;

  return (
    <div className="page">
      {/* NO PAGE HEADING. The layout's breadcrumb and header already say
          "Attendance / Monthly Attendance"; repeating it here pushed the
          controls into a second column and cost a screenful before any data.
          Dropping it is also what lets month / search / site / export sit on
          ONE row — they were wrapping around the title, not overflowing. */}
      <div className="kerp-mon__bar">
        <div className="kerp-mon__controls">
          <div className="kerp-mon__month">
            <button type="button" className="icon-btn" onClick={() => stepMonth(-1)} aria-label="Previous month">
              <ChevronLeftIcon size={16} />
            </button>
            <span className="kerp-mon__month-label">{monthLabel}</span>
            <button type="button" className="icon-btn" onClick={() => stepMonth(1)} aria-label="Next month">
              <ChevronRightIcon size={16} />
            </button>
          </div>

          {!isWorker && (
            <div className="kerp-mon__search">
              <SearchIcon size={15} />
              <input
                className="input"
                type="search"
                value={search}
                placeholder="Search employee…"
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}

          {isAdmin && (
            <div className="kerp-mon__site">
              {/* The leading empty-value entry is what clears the filter. */}
              <KamdhenuSelect
                value={siteId}
                onChange={(v) => { setSiteId(v); setPage(1); }}
                options={[
                  { value: '', label: 'All sites' },
                  ...sites.map((s) => ({ value: s.id, label: s.siteName })),
                ]}
                placeholder="All sites"
              />
            </div>
          )}

          {/* Two exports behind one control. A second top-level button would
              give equal weight to the 124-column timesheet, which is the
              occasional one — the dropdown keeps the everyday export a single
              click and the detailed one a deliberate choice. */}
          <div className="kerp-mon__export" ref={exportRef}>
            <button
              type="button"
              className="btn"
              onClick={() => setExportOpen((v) => !v)}
              disabled={busyExport || !members.length}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
            >
              {busyExport ? <span className="spinner" /> : <><DownloadIcon size={15} /> Export <ChevronDownIcon size={14} /></>}
            </button>
            {exportOpen && !busyExport && (
              <div className="kerp-mon__export-menu" role="menu">
                <button type="button" role="menuitem" onClick={onExport}>
                  <span>Export</span>
                  <small>One letter per day</small>
                </button>
                <button type="button" role="menuitem" onClick={onDetailedExport}>
                  <span>Detailed export</span>
                  <small>Status, in, out and hours per day</small>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && <div className="alert alert--error">{error}</div>}

      <KamdhenuAttendanceStats summary={summary} />

      <section className="panel kerp-mon__panel">
        <div className="kerp-mon__panel-head">
          <div>
            <h2 className="panel__title">Daily Attendance Matrix</h2>
            <p className="kerp-mon__panel-sub">{monthLabel} · tap any cell for a quick status readout</p>
          </div>
          <ul className="kerp-mon__legend">
            {Object.entries(STATUS).map(([k, v]) => (
              <li key={k}>
                <span className={`kerp-mon__chip kerp-mon__chip--${v.cls}`}>{v.code}</span> {v.label}
              </li>
            ))}
          </ul>
        </div>

        {loading ? (
          <div className="panel__empty"><span className="spinner" /> Loading…</div>
        ) : members.length === 0 ? (
          <div className="panel__empty">No employees found for this month.</div>
        ) : (
          <div
            className={`kerp-mon__scroll ${scrolled ? 'is-scrolled' : ''}`}
            onScroll={onScroll}
          >
            <table className="kerp-mon__table">
              <thead>
                <tr>
                  <th className="kerp-mon__c-name">Employee</th>
                  <th className="kerp-mon__c-id">Mobile</th>
                  <th className="kerp-mon__c-role">Role</th>
                  {days.map((d) => (
                    <th
                      key={d.day}
                      className={`kerp-mon__c-day${d.today ? ' is-today' : ''}${d.weekend ? ' is-weekend' : ''}`}
                    >
                      <span className="kerp-mon__dnum">{String(d.day).padStart(2, '0')}</span>
                      <span className="kerp-mon__dow">{d.dow}</span>
                    </th>
                  ))}
                  <th className="kerp-mon__c-sum kerp-mon__c-sum--present">Present</th>
                  <th className="kerp-mon__c-sum kerp-mon__c-sum--incomplete">Incomp.</th>
                  <th className="kerp-mon__c-sum kerp-mon__c-sum--absent">Absent</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.userId}>
                    <td className="kerp-mon__c-name">
                      <span className="kerp-mon__who">
                        <KamdhenuImageLink
                          url={m.photoUrl}
                          className="kerp-mon__avatar"
                          alt={`${m.name}'s photo`}
                          fallback={<span className="kerp-mon__avatar kerp-mon__avatar--txt">{initials(m.name)}</span>}
                        />
                        <span className="kerp-mon__nm">{m.name}</span>
                      </span>
                    </td>
                    <td className="kerp-mon__c-id">{m.mobile || '—'}</td>
                    <td className="kerp-mon__c-role"><span className="kerp-mon__rolepill">{m.role || '—'}</span></td>

                    {days.map((d, i) => {
                      const st = STATUS[m.cells[i]];
                      return (
                        <td
                          key={d.day}
                          className={`kerp-mon__c-day${d.today ? ' is-today' : ''}${d.weekend ? ' is-weekend' : ''}`}
                        >
                          {st ? (
                            <button
                              type="button"
                              className={`kerp-mon__chip kerp-mon__chip--${st.cls}`}
                              onClick={() => setCell({ name: m.name, day: d.day, label: st.label })}
                              title={`${m.name} · ${String(d.day).padStart(2, '0')} ${MONTHS[month - 1]} · ${st.label}`}
                            >
                              {st.code}
                            </button>
                          ) : (
                            // A day that has not happened yet is not an absence.
                            <span className="kerp-mon__chip kerp-mon__chip--future">·</span>
                          )}
                        </td>
                      );
                    })}

                    <td className="kerp-mon__c-sum kerp-mon__c-sum--present">{m.present}</td>
                    <td className="kerp-mon__c-sum kerp-mon__c-sum--incomplete">{m.incomplete}</td>
                    <td className="kerp-mon__c-sum kerp-mon__c-sum--absent">{m.absent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {cell && (
          <div className="kerp-mon__readout" role="status">
            <strong>{cell.name}</strong> · {String(cell.day).padStart(2, '0')} {monthLabel} · {cell.label}
            <button type="button" className="icon-btn" onClick={() => setCell(null)} aria-label="Dismiss">
              <XIcon size={14} />
            </button>
          </div>
        )}

        {data?.pagination?.totalPages > 1 && (
          <div className="kerp-mon__pager">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeftIcon size={14} /> Prev
            </button>
            <span>Page {data.pagination.page} of {data.pagination.totalPages}</span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={page >= data.pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRightIcon size={14} />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
