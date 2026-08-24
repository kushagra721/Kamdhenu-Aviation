import { NavLink, useLocation } from 'react-router-dom';
import { HomeIcon, TaskIcon, ActivityIcon, MoreIcon, CameraIcon } from '../../components/icons.jsx';

/**
 * Mobile navigation for the Kamdhenu portal — replaces the sidebar below the
 * layout's mobile breakpoint, on both the web browser and the Android app.
 *
 * Five destinations: Dashboard, Job Work, Attendance, Equipment Progress and
 * More. "More" is a real route (`KamdhenuMorePage`) rather than the bottom
 * sheet it used to be, so it can hold the profile, the role's remaining menus
 * and support links with room to breathe — and so the back button behaves.
 *
 * ATTENDANCE EARNS A SLOT because it is the one thing every tier does daily and
 * on a phone: a worker punches in and out, a supervisor marks their site. It
 * was otherwise two taps deep behind More, which is the wrong depth for the
 * most frequent action of the day. It sits mid-bar rather than at an end
 * because that is the easiest reach on a one-handed grip.
 *
 * NO ROLE GATING HERE, deliberately. `/attendance/mark` is `roles: ALL` in
 * `kamdhenuNav.js`, and the page itself already renders two different things —
 * a roster for a supervisor, a single self-service card for a worker. A bar
 * whose item count changed with the signed-in role would also reflow the other
 * four items, which is disorienting for anyone who switches accounts.
 */
const ITEMS = [
  { to: '/kamdhenu/dashboard', label: 'Dashboard', Icon: HomeIcon },
  { to: '/kamdhenu/job-works', label: 'Job Work', Icon: TaskIcon },
  // `match` widens the highlight beyond the one route `to` points at — Daily,
  // Monthly and Register Face are all reachable from More, and without this the
  // bar goes completely unlit on those pages, which reads as "you are nowhere".
  // The other four need no such prefix: NavLink already matches descendants, so
  // /more/profile lights More on its own.
  { to: '/kamdhenu/attendance/mark', label: 'Attendance', Icon: CameraIcon, match: '/kamdhenu/attendance' },
  // Same reason as Attendance above: Equipment Done and the Equipment master
  // are reached from More and are not descendants of `to`, so without the
  // prefix the bar goes unlit on both.
  {
    to: '/kamdhenu/equipment-progress',
    label: 'Equipment',
    Icon: ActivityIcon,
    match: '/kamdhenu/equipment',
  },
  { to: '/kamdhenu/more', label: 'More', Icon: MoreIcon },
];

export default function KamdhenuBottomNav() {
  const { pathname } = useLocation();

  return (
    <nav className="kerp-bottomnav" aria-label="Primary">
      {ITEMS.map(({ to, label, Icon, match }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `kerp-bottomnav__item ${isActive || (match && pathname.startsWith(match)) ? 'is-active' : ''}`
          }
        >
          <Icon size={20} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
