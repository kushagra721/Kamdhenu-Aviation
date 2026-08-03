import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { HomeIcon, TaskIcon, ActivityIcon, LogoutIcon } from '../../components/icons.jsx';

/** The four fixed destinations. Everything else lives behind "More". */
const PRIMARY = [
  { to: '/kamdhenu/dashboard', label: 'Dashboard', Icon: HomeIcon },
  { to: '/kamdhenu/job-works', label: 'Job Work', Icon: TaskIcon },
  { to: '/kamdhenu/equipment-progress', label: 'Equipment', Icon: ActivityIcon },
];

/**
 * Mobile navigation for the Kamdhenu portal — replaces the sidebar below the
 * layout's mobile breakpoint, on both the web browser and the Android app.
 *
 * Exactly four buttons: Dashboard, Job Work, Equipment Progress and More.
 * "More" opens a sheet holding every *other* destination the signed-in role is
 * allowed, plus Logout.
 *
 * The sheet's contents are derived from the same role-filtered nav the sidebar
 * renders (`items`), rather than a second hardcoded list — so a nav entry added
 * or re-gated in one place can never go missing here. Anything already in the
 * bottom bar is filtered out so it doesn't appear twice.
 */
export default function KamdhenuBottomNav({ items, open, onToggle, onClose, onLogout, admin, role }) {
  const location = useLocation();

  // A sheet that survives navigation would sit over the page it just opened.
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const primaryPaths = new Set(PRIMARY.map((p) => p.to));

  // Flatten sidebar groups into plain links; drop section labels and anything
  // already reachable from the bar itself.
  const moreLinks = [];
  items.forEach((item) => {
    if (item.type === 'link' && !primaryPaths.has(item.to)) {
      moreLinks.push({ to: item.to, label: item.label });
    } else if (item.type === 'group') {
      item.children.forEach((c) => {
        if (!primaryPaths.has(c.to)) moreLinks.push({ to: c.to, label: c.label });
      });
    }
  });

  return (
    <>
      {open && <div className="kerp-sheet__backdrop" onClick={onClose} role="presentation" />}

      {open && (
        <div className="kerp-sheet" role="dialog" aria-label="More">
          <div className="kerp-sheet__grip" />
          <div className="kerp-sheet__head">
            <span className="org-badge sm">{(admin?.name || admin?.email || '?')[0].toUpperCase()}</span>
            <div className="kerp-sheet__who">
              <strong>{admin?.name || admin?.email}</strong>
              <span className={`role-pill ${role === 'ADMIN' ? 'role-pill--admin' : 'role-pill--member'}`}>
                {role}
              </span>
            </div>
          </div>

          <nav className="kerp-sheet__links">
            {moreLinks.map((l) => (
              <NavLink key={l.to} to={l.to} className="kerp-sheet__link">
                {l.label}
              </NavLink>
            ))}
          </nav>

          {/* Logout lives here only — it was removed from the mobile header. */}
          <button type="button" className="kerp-sheet__logout" onClick={onLogout}>
            <LogoutIcon size={16} /> Logout
          </button>
        </div>
      )}

      <nav className="kerp-bottomnav" aria-label="Primary">
        {PRIMARY.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `kerp-bottomnav__item ${isActive ? 'is-active' : ''}`}
          >
            <Icon size={20} />
            <span>{label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`kerp-bottomnav__item ${open ? 'is-active' : ''}`}
          onClick={onToggle}
          aria-expanded={open}
        >
          <span className="kerp-bottomnav__more" aria-hidden="true">•••</span>
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
