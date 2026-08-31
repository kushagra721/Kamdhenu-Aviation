import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import KamdhenuFooter from './components/KamdhenuFooter.jsx';
import KamdhenuBottomNav from './components/KamdhenuBottomNav.jsx';
import { useDispatch, useSelector } from 'react-redux';
import {
  kamdhenuLogout,
  selectKamdhenuAdmin,
  selectKamdhenuRole,
} from '../store/slices/kamdhenuAuthSlice.js';
import { KamdhenuToastProvider } from './components/KamdhenuToast.jsx';
import { applyStatusBarTheme } from '../native/androidShell.js';
import { NAV, navForRole } from './kamdhenuNav.js';
import { useKamdhenuNavCounts } from './kamdhenuNavCounts.js';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ArrowLeftIcon,
  ListIcon,
  LogoutIcon,
} from '../components/icons.jsx';

/** The bottom bar's four destinations. Every other route is an "inner" page
 *  and gets a back button in the mobile header instead of the identity chip —
 *  a detail or form screen needs a way out that isn't the browser gesture. */
/* The bottom bar's own destinations — these keep the identity chip in the
   mobile header, while anything else gets a back button instead. Must stay in
   step with `KamdhenuBottomNav`'s ITEMS: a bar destination missing from here
   renders a back button on a top-level tab, which offers to leave a page the
   user just arrived at from the bar. */
const ROOT_PATHS = [
  '/kamdhenu/dashboard',
  '/kamdhenu/job-works',
  '/kamdhenu/attendance/mark',
  '/kamdhenu/equipment-progress',
  '/kamdhenu/more',
];

const SIDEBAR_KEY = 'kamdhenu_sidebar'; // '1' = collapsed
const THEME_KEY = 'kamdhenu_theme'; // 'dark' | 'light'

const CRUMB_LABELS = {
  dashboard: 'Dashboard',
  'job-works': 'Job Work',
  sites: 'Sites',
  equipment: 'Equipment',
  members: 'Members',
  'purchase-orders': 'Work Orders',
  materials: 'Material Master',
  'material-in': 'Material IN',
  'material-out': 'Material OUT',
  stock: 'Material Stock',
  'equipment-progress': 'Equipment Progress',
  'equipment-done': 'Equipment Done',
  'mark-done': 'Mark As Done',
  // Attendance. Every segment here was missing, so both crumbs fell through to
  // the 'Details' fallback and the header read "Details / Details" on all four
  // pages — and, because `titleFromCrumbs` treats Details as generic, the
  // mobile back-button title was wrong too. A route added without a label here
  // is silently unnamed; the fallback hides it rather than failing.
  attendance: 'Attendance',
  mark: 'Mark Attendance',
  daily: 'Daily Attendance',
  monthly: 'Monthly Attendance',
  faces: 'Register Face',
  reports: 'Reports',
  settings: 'Settings',
  more: 'More',
  profile: 'Profile',
  help: 'Help & Support',
  about: 'About',
  new: 'New',
  edit: 'Edit',
};

const crumbsFromPath = (pathname) => {
  const segments = pathname.split('/').filter(Boolean).filter((s) => s !== 'kamdhenu');
  return segments.map((seg) => CRUMB_LABELS[seg] || 'Details');
};

/** Labels that describe what you're doing rather than where you are — on those
 *  the section name is the more useful header title ("Work Orders", not "New"). */
const GENERIC_CRUMBS = new Set(['Details', 'New', 'Edit']);

/** The name shown beside the mobile back button. */
const titleFromCrumbs = (crumbs) => {
  if (!crumbs.length) return '';
  const last = crumbs[crumbs.length - 1];
  return GENERIC_CRUMBS.has(last) ? crumbs[0] : last;
};

export default function KamdhenuLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const admin = useSelector(selectKamdhenuAdmin);
  const role = useSelector(selectKamdhenuRole) || 'ADMIN';

  /*
   * WHAT THE CHIP SHOWS IS THE JOB, NOT THE PERMISSION TIER.
   *
   * `role` here is the guard tier — ADMIN | SUPERVISOR | MEMBER — and it is what
   * `navForRole` and every route gate need. It is NOT what to print next to
   * somebody's name: a painter's chip read "MEMBER", which is a word about our
   * access model that says nothing about them and does not match the "Painter"
   * shown for the same person everywhere else in the ERP.
   *
   * `workRole` is the free-text job on the staff record ("Painter", "Mason").
   * It is null for the seeded admin account, which has no staff row, so the tier
   * remains the fallback — for them "ADMIN" is genuinely the right word.
   */
  const roleLabel = admin?.workRole || role;

  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === '1');
  const [dark, setDark] = useState(() => localStorage.getItem(THEME_KEY) === 'dark');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({});

  const items = navForRole(role);
  const navCounts = useKamdhenuNavCounts();
  const crumbs = crumbsFromPath(location.pathname);
  // Exact match: `/kamdhenu/job-works` is a root tab, `/kamdhenu/job-works/123`
  // is an inner page.
  const isRootPath = ROOT_PATHS.includes(location.pathname);
  const pageTitle = titleFromCrumbs(crumbs);

  /**
   * Keep the Android status bar on the app's current theme.
   *
   * Task Pro can pin its bar light because it has no dark theme; this one is a
   * user setting, so a toggle that left the bar behind would put a white strip
   * above a dark app — the mismatch that was reported. A no-op on the web.
   */
  useEffect(() => {
    applyStatusBarTheme(dark);
  }, [dark]);

  /**
   * ⚠️ THE DARK CLASS ALSO GOES ON `<body>`, AND THAT IS NOT DECORATION.
   *
   * `.kerp-dark` re-points the shared CSS variables, but it lives on the shell
   * `<div>` — so anything PORTALED TO `<body>` sits outside it and picks up the
   * light `:root` tokens instead. That is every overlay in the portal: the
   * shared `Modal` behind the form/confirm/result dialogs, and now every
   * dropdown, whose menu is portaled so it can escape a transformed ancestor's
   * stacking context. In dark mode they rendered as white panels on a dark app.
   *
   * Mirroring the class onto `<body>` sets the tokens above the portal root, so
   * both subtrees resolve the same values. The existing `.kerp-dark` rules match
   * a `<body>` carrying the class with no change; the class is removed on
   * unmount so the public marketing page is never left dark.
   */
  useEffect(() => {
    document.body.classList.toggle('kerp-dark', !!dark);
    return () => document.body.classList.remove('kerp-dark');
  }, [dark]);

  /**
   * Escape closes the mobile sidebar.
   *
   * Every other overlay here already does this (the shared `Modal` behind the
   * form/confirm/result dialogs, the filter drawer, the image annotator), and
   * the Android back button drives all of them by dispatching Escape — so
   * without this the sidebar would be the one thing back-press could not
   * dismiss. Useful on desktop in its own right.
   */
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  // Auto-expand whichever group owns the current route; close the mobile
  // drawer on every navigation.
  useEffect(() => {
    setMobileOpen(false);
    const owner = NAV.find(
      (item) => item.type === 'group' && item.children.some((c) => location.pathname.startsWith(c.to))
    );
    if (owner) setOpenGroups((prev) => ({ ...prev, [owner.key]: true }));
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
      return next;
    });
  };

  const toggleTheme = () => {
    setDark((d) => {
      const next = !d;
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
      return next;
    });
  };

  const toggleGroup = (key) => {
    if (collapsed) {
      // Expanding a submenu makes no sense icon-only — open the rail first.
      setCollapsed(false);
      localStorage.setItem(SIDEBAR_KEY, '0');
      setOpenGroups((prev) => ({ ...prev, [key]: true }));
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const logout = () => {
    dispatch(kamdhenuLogout());
    navigate('/kamdhenu/login', { replace: true });
  };

  return (
    <KamdhenuToastProvider>
      <div className={`kerp-shell ${collapsed ? 'kerp-shell--collapsed' : ''} ${dark ? 'kerp-dark' : ''}`}>
        <aside className={`kerp-sidebar ${mobileOpen ? 'kerp-sidebar--open' : ''}`}>
          <div className="kerp-sidebar__brand">
            <img
              src="/kamdhenu-aviation-favicon.svg"
              alt="Kamdhenu Aviation"
              width="30"
              height="30"
              style={{ display: 'block', flexShrink: 0 }}
            />
            <span className="kerp-sidebar__brand-name">Kamdhenu Aviation</span>
            <button
              type="button"
              className="kerp-collapse-btn"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRightIcon size={16} /> : <ArrowLeftIcon size={16} />}
            </button>
          </div>

          <nav className="kerp-nav">
            {items.map((item) => {
              if (item.type === 'section') {
                return (
                  <div key={`section-${item.label}`} className="kerp-nav__section">
                    {item.label}
                  </div>
                );
              }
              if (item.type === 'link') {
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={item.label}
                    className={({ isActive }) =>
                      `kerp-nav__item ${isActive ? 'kerp-nav__item--active' : ''}`
                    }
                  >
                    <item.Icon size={18} />
                    <span className="kerp-nav__label">{item.label}</span>
                    {item.countKey && navCounts[item.countKey] != null && (
                      <span className="kerp-nav__badge">{navCounts[item.countKey]}</span>
                    )}
                  </NavLink>
                );
              }
              const open = !!openGroups[item.key];
              const groupActive = item.children.some((c) => location.pathname.startsWith(c.to));
              return (
                <div key={item.key} className="kerp-nav__group">
                  <button
                    type="button"
                    title={item.label}
                    className={`kerp-nav__item kerp-nav__group-btn ${
                      groupActive ? 'kerp-nav__item--active' : ''
                    }`}
                    onClick={() => toggleGroup(item.key)}
                    aria-expanded={open}
                  >
                    <item.Icon size={18} />
                    <span className="kerp-nav__label">{item.label}</span>
                    <span className={`kerp-nav__chevron ${open ? 'kerp-nav__chevron--open' : ''}`}>
                      <ChevronDownIcon size={14} />
                    </span>
                  </button>
                  {open && !collapsed && (
                    <div className="kerp-nav__sub">
                      {item.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          end={child.end}
                          className={({ isActive }) =>
                            `kerp-nav__subitem ${isActive ? 'kerp-nav__subitem--active' : ''}`
                          }
                        >
                          {child.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        {mobileOpen && (
          <div className="kerp-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
        )}

        <div className="kerp-main">
          <header className="kerp-topbar">
            <button
              type="button"
              className="kerp-hamburger hide-on-mobile"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <ListIcon size={20} />
            </button>

            {/* Inner pages get a back button where the identity chip sits on
                the four root tabs — the two never both apply, so they share the
                slot rather than competing for width at 360px. */}
            {!isRootPath && (
              <button
                type="button"
                className="kerp-hdr-btn kerp-topbar__back show-on-mobile"
                onClick={() => navigate(-1)}
                aria-label="Go back"
              >
                <ArrowLeftIcon size={20} />
              </button>
            )}

            {/* The page name, which the root tabs get from the bottom bar but an
                inner page has no other way to state. */}
            {!isRootPath && <span className="kerp-topbar__title show-on-mobile">{pageTitle}</span>}

            {/* Mobile identity block — replaces the page title, which the
                bottom nav already communicates. Desktop keeps breadcrumbs and
                its own right-hand user chip, both untouched. */}
            {isRootPath && (
              <div className="kerp-topbar__me show-on-mobile">
                <span className="org-badge sm">{(admin?.name || admin?.email || '?')[0].toUpperCase()}</span>
                <span className="kerp-topbar__me-text">
                  <strong>{admin?.name || admin?.email}</strong>
                  {/* The pill's COLOUR still keys off the tier — that is a real
                      distinction worth seeing — while its text names the job. */}
                  <span className={`role-pill ${role === 'ADMIN' ? 'role-pill--admin' : 'role-pill--member'}`}>
                    {roleLabel}
                  </span>
                </span>
              </div>
            )}

            <nav className="kerp-crumbs hide-on-mobile" aria-label="Breadcrumb">
              {crumbs.map((label, i) => (
                <span key={`${label}-${i}`} className="kerp-crumbs__item">
                  {i > 0 && <span className="kerp-crumbs__sep">/</span>}
                  {label}
                </span>
              ))}
            </nav>

            <div className="kerp-topbar__spacer" />

            {/* Page-supplied header actions (search / filter icons on mobile).
                Rendered into by KamdhenuHeaderActions via a portal, so a page
                can publish icons without the layout importing every page. */}
            <div id="kerp-header-actions" className="kerp-topbar__actions" />

            <button
              type="button"
              className="kerp-theme-btn hide-on-mobile"
              onClick={toggleTheme}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
            >
              {dark ? '☀' : '☾'}
            </button>

            <div className="kerp-userchip hide-on-mobile">
              <span className="org-badge sm">{(admin?.name || admin?.email || '?')[0].toUpperCase()}</span>
              <span className="kerp-userchip__name">{admin?.name || admin?.email}</span>
              <span className={`role-pill ${role === 'ADMIN' ? 'role-pill--admin' : 'role-pill--member'}`}>
                {roleLabel}
              </span>
            </div>

            {/* Mobile keeps only the identity chip up here — logout moved into
                the More sheet, per the mobile nav spec. */}
            <button type="button" className="btn btn--ghost btn--sm hide-on-mobile" onClick={logout}>
              <LogoutIcon size={15} /> Logout
            </button>
          </header>

          <main className="kerp-content">
            <Outlet />
            <KamdhenuFooter />
          </main>

          <KamdhenuBottomNav />
        </div>
      </div>
    </KamdhenuToastProvider>
  );
}
