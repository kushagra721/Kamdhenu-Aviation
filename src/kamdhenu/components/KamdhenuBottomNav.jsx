import { NavLink } from 'react-router-dom';
import { HomeIcon, TaskIcon, ActivityIcon, MoreIcon } from '../../components/icons.jsx';

/**
 * Mobile navigation for the Kamdhenu portal — replaces the sidebar below the
 * layout's mobile breakpoint, on both the web browser and the Android app.
 *
 * Four destinations: Dashboard, Job Work, Equipment Progress and More. "More"
 * is a real route (`KamdhenuMorePage`) rather than the bottom sheet it used to
 * be, so it can hold the profile, the role's remaining menus and support links
 * with room to breathe — and so the back button behaves.
 */
const ITEMS = [
  { to: '/kamdhenu/dashboard', label: 'Dashboard', Icon: HomeIcon },
  { to: '/kamdhenu/job-works', label: 'Job Work', Icon: TaskIcon },
  { to: '/kamdhenu/equipment-progress', label: 'Equipment', Icon: ActivityIcon },
  { to: '/kamdhenu/more', label: 'More', Icon: MoreIcon },
];

export default function KamdhenuBottomNav() {
  return (
    <nav className="kerp-bottomnav" aria-label="Primary">
      {ITEMS.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => `kerp-bottomnav__item ${isActive ? 'is-active' : ''}`}
        >
          <Icon size={20} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
