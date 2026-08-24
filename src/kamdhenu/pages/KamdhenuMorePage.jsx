import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  kamdhenuLogout,
  selectKamdhenuAdmin,
  selectKamdhenuRole,
} from '../../store/slices/kamdhenuAuthSlice.js';
import { navForRole } from '../kamdhenuNav.js';
import { useKamdhenuNavCounts } from '../kamdhenuNavCounts.js';
import { COMPANY_LINKS } from '../kamdhenuLinks.js';
import {
  UserIcon,
  SettingsIcon,
  HelpIcon,
  InfoIcon,
  LogoutIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  ShieldIcon,
  FileIcon,
  MailIcon,
  BuildingIcon,
  ListIcon,
} from '../../components/icons.jsx';

/** Icon per company link, keyed off `kamdhenuLinks.js` so adding a link there
 *  degrades to the generic list icon rather than crashing. */
const COMPANY_ICON = {
  privacy: ShieldIcon,
  terms: FileIcon,
  contact: MailIcon,
  about: BuildingIcon,
};

/** Reachable from the bottom bar itself — listing them again would be noise. */
const IN_BOTTOM_BAR = new Set([
  '/kamdhenu/dashboard',
  '/kamdhenu/job-works',
  '/kamdhenu/equipment-progress',
]);

/** Routes that already have a dedicated row further down the page. Settings was
 *  appearing twice — once from the nav list, once under Account. */
const OWNED_BY_ANOTHER_SECTION = new Set(['/kamdhenu/settings']);

/**
 * One row. Given `href` it renders an anchor instead of a button and trails an
 * external-link glyph rather than the chevron — a chevron promises another
 * screen inside the app, and these hand you to the browser.
 */
function MoreRow({ Icon, label, hint, count, onClick, href, danger }) {
  const body = (
    <>
      <span className="kerp-more__icon">{Icon ? <Icon size={17} /> : null}</span>
      <span className="kerp-more__text">
        <span className="kerp-more__label">{label}</span>
        {hint && <span className="kerp-more__hint">{hint}</span>}
      </span>
      {/* Same badge the sidebar shows, so a row means the same thing whichever
          way the user reached it. */}
      {count != null && <span className="kerp-nav__badge">{count}</span>}
      {href ? <ExternalLinkIcon size={15} /> : !danger && <ChevronRightIcon size={16} />}
    </>
  );

  if (href) {
    return (
      <a className="kerp-more__row" href={href} target="_blank" rel="noopener noreferrer">
        {body}
      </a>
    );
  }
  return (
    <button type="button" className={`kerp-more__row ${danger ? 'kerp-more__row--danger' : ''}`} onClick={onClick}>
      {body}
    </button>
  );
}

/**
 * "More" — a real routed page, replacing the bottom sheet it used to be.
 *
 * The workspace links are derived from the same role-filtered `navForRole` the
 * sidebar renders, so a route added or re-gated once appears here too; only the
 * three destinations already in the bottom bar are filtered out.
 */
export default function KamdhenuMorePage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const admin = useSelector(selectKamdhenuAdmin);
  const role = useSelector(selectKamdhenuRole) || 'ADMIN';
  const navCounts = useKamdhenuNavCounts();

  const name = admin?.name || admin?.email || 'Account';

  // A nav *group* keeps its own section here rather than being flattened into
  // the Workspace list — four material entries in one undifferentiated run of
  // ten rows read as noise. Plain links stay under "Workspace".
  const links = [];
  const groups = [];
  navForRole(role).forEach((item) => {
    if (item.type === 'link') {
      if (!IN_BOTTOM_BAR.has(item.to) && !OWNED_BY_ANOTHER_SECTION.has(item.to)) {
        links.push({ to: item.to, label: item.label, Icon: item.Icon, countKey: item.countKey });
      }
    } else if (item.type === 'group') {
      const children = item.children.filter(
        (c) => !IN_BOTTOM_BAR.has(c.to) && !OWNED_BY_ANOTHER_SECTION.has(c.to)
      );
      if (children.length) groups.push({ label: item.moreLabel || item.label, Icon: item.Icon, children });
    }
  });

  const logout = () => {
    dispatch(kamdhenuLogout());
    navigate('/kamdhenu/login', { replace: true });
  };

  return (
    <div className="page kerp-more">
      {/* <button type="button" className="panel kerp-more__profile" onClick={() => navigate('/kamdhenu/more/profile')}>
        <span className="kerp-more__avatar">{name[0].toUpperCase()}</span>
        <span className="kerp-more__who">
          <strong>{name}</strong>
          <span className={`role-pill ${role === 'ADMIN' ? 'role-pill--admin' : 'role-pill--member'}`}>
            {role}
          </span>
        </span>
        <ChevronRightIcon size={18} />
      </button> */}

      {links.length > 0 && (
        <section className="panel kerp-more__group">
          {/* <h2 className="kerp-more__title">Workspace</h2> */}
          {links.map((l) => (
            <MoreRow
              key={l.to}
              Icon={l.Icon || ListIcon}
              label={l.label}
              count={l.countKey ? navCounts[l.countKey] ?? null : null}
              onClick={() => navigate(l.to)}
            />
          ))}
        </section>
      )}

      {groups.map((g) => (
        <section className="panel kerp-more__group" key={g.label}>
          <h2 className="kerp-more__title">{g.label}</h2>
          {g.children.map((c) => (
            <MoreRow key={c.to} Icon={g.Icon || ListIcon} label={c.label} onClick={() => navigate(c.to)} />
          ))}
        </section>
      ))}

      <section className="panel kerp-more__group">
        <h2 className="kerp-more__title">Account</h2>
        <MoreRow Icon={UserIcon} label="Profile" onClick={() => navigate('/kamdhenu/more/profile')} />
        {/* Settings is admin-only server-side too, so a member never sees a
            row that would bounce them back to the dashboard. */}
        {role === 'ADMIN' && (
          <MoreRow Icon={SettingsIcon} label="Settings" onClick={() => navigate('/kamdhenu/settings')} />
        )}
      </section>

      <section className="panel kerp-more__group">
        <h2 className="kerp-more__title">Support</h2>
        <MoreRow Icon={HelpIcon} label="Help & Support" onClick={() => navigate('/kamdhenu/more/help')} />
        {/* This "About" is about the APP (version, build). The company's own
            About page is an external link in the Legal & Company section. */}
        <MoreRow Icon={InfoIcon} label="About this app" onClick={() => navigate('/kamdhenu/more/about')} />
      </section>

      <section className="panel kerp-more__group">
        <h2 className="kerp-more__title">Legal &amp; Company</h2>
        {COMPANY_LINKS.map((l) => (
          <MoreRow key={l.key} Icon={COMPANY_ICON[l.key] || ListIcon} label={l.label} href={l.url} />
        ))}
      </section>

      <section className="panel kerp-more__group">
        <MoreRow Icon={LogoutIcon} label="Logout" onClick={logout} danger />
      </section>
    </div>
  );
}
