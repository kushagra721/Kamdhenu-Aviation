import { GroupsIcon, CheckIcon, ClockIcon, XIcon, ActivityIcon } from '../../components/icons.jsx';

/**
 * THE ATTENDANCE HEADLINE, shared by all three attendance screens.
 *
 * Extracted from the Monthly page, which had it inline. Daily and Mark
 * Attendance answer the same question about a different span, and three copies
 * of "which five numbers, in which order, with which colours" is three chances
 * for the same figure to be labelled differently on two screens.
 *
 * TWO SUMMARY SHAPES ARRIVE HERE and are normalised rather than pushed back on
 * the callers: `/attendance/daily` returns `{total, present, incomplete,
 * absent}` while `/attendance/monthly-matrix` returns `{totalEmployees, …,
 * attendanceRate}`. Both are correct for their endpoint; the component knows
 * about both so neither has to change.
 *
 * **The rate is only shown when it means something.** Over a month it is the
 * attendance rate — present worker-days over worker-days elapsed, which the
 * server computes. Over a single day the same arithmetic is just "present ÷
 * headcount" said twice, so this component derives it only when the server did
 * not, and labels it "Present today" rather than implying a rate over time.
 */
export default function KamdhenuAttendanceStats({ summary, todayLabel = false }) {
  if (!summary) return null;

  const total = summary.totalEmployees ?? summary.total ?? 0;
  const present = summary.present ?? 0;
  const incomplete = summary.incomplete ?? 0;
  const absent = summary.absent ?? 0;

  const rate = summary.attendanceRate !== undefined && summary.attendanceRate !== null
    ? summary.attendanceRate
    : total > 0
      ? Math.round((present / total) * 1000) / 10
      : 0;

  const cards = [
    { key: 'total', label: 'Total employees', value: total, cls: 'slate', Icon: GroupsIcon },
    { key: 'present', label: 'Present', value: present, cls: 'present', Icon: CheckIcon },
    { key: 'incomplete', label: 'Incomplete', value: incomplete, cls: 'incomplete', Icon: ClockIcon },
    { key: 'absent', label: 'Absent', value: absent, cls: 'absent', Icon: XIcon },
    {
      key: 'rate',
      label: todayLabel ? 'Present today' : 'Attendance rate',
      value: `${rate}%`,
      cls: 'rate',
      Icon: ActivityIcon,
    },
  ];

  return (
    <div className="kerp-attstats">
      {cards.map(({ key, label, value, cls, Icon }) => (
        <div key={key} className={`kerp-attstat kerp-attstat--${cls}`}>
          <span className="kerp-attstat-icon"><Icon size={16} /></span>
          <span className="kerp-attstat-value">{value}</span>
          <span className="kerp-attstat-label">{label}</span>
        </div>
      ))}
    </div>
  );
}
