import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import { kamdhenuLogout, selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { ArrowLeftIcon, LogoutIcon } from '../../components/icons.jsx';

const ROLE_LABEL = { ADMIN: 'Administrator', SUPERVISOR: 'Supervisor', MEMBER: 'Member' };

function Row({ label, value }) {
  return (
    <div className="kerp-profile__row">
      <span className="kerp-profile__label">{label}</span>
      <span className="kerp-profile__value">{value || <span className="muted">—</span>}</span>
    </div>
  );
}

/**
 * Profile — reached from More. Reads `/kamdhenu/auth/me` rather than the JWT
 * so it shows fields the token deliberately doesn't carry (mobile, site,
 * joined date); the cached session is used as an instant first paint so the
 * screen is never blank while that request is in flight.
 */
export default function KamdhenuProfilePage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const session = useSelector(selectKamdhenuAdmin);

  const [me, setMe] = useState(session);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    kamdhenuApi
      .me()
      .then((res) => !cancelled && res.kamdhenuAdmin && setMe(res.kamdhenuAdmin))
      .catch(() => {
        /* keep the cached session — this screen is read-only */
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const name = me?.name || me?.email || 'Account';
  const tier = me?.role || 'MEMBER';

  return (
    <div className="page">
      <button className="btn btn--ghost btn--sm back-btn" onClick={() => navigate('/kamdhenu/more')}>
        <ArrowLeftIcon size={15} /> Back
      </button>

      <div className="panel kerp-profile__hero">
        <span className="kerp-profile__avatar">{name[0].toUpperCase()}</span>
        <div className="kerp-profile__ident">
          <h1 className="kerp-profile__name">{name}</h1>
          <span className={`role-pill ${tier === 'ADMIN' ? 'role-pill--admin' : 'role-pill--member'}`}>
            {ROLE_LABEL[tier] || tier}
          </span>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Account</h2>
        </div>
        <div className="kerp-profile__list">
          <Row label="Name" value={me?.name} />
          <Row label="Email" value={me?.email} />
          <Row label="Mobile" value={me?.mobile} />
          {/* Free-text job title (Painter, Mason…) — distinct from the
              permission tier shown in the hero. */}
          <Row label="Work role" value={me?.workRole} />
          <Row label="Access level" value={ROLE_LABEL[tier] || tier} />
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Assignment</h2>
        </div>
        <div className="kerp-profile__list">
          <Row label="Company" value={me?.clientName || 'Kamdhenu Aviation'} />
          <Row label="Site" value={me?.siteName} />
          <Row label="Member since" value={me?.createdAt ? fmtDate(me.createdAt) : null} />
        </div>
      </div>

      {loading && <div className="panel__empty"><span className="spinner" /> Refreshing…</div>}

      <button
        type="button"
        className="btn btn--ghost kerp-profile__logout"
        onClick={() => {
          dispatch(kamdhenuLogout());
          navigate('/kamdhenu/login', { replace: true });
        }}
      >
        <LogoutIcon size={16} /> Logout
      </button>
    </div>
  );
}
