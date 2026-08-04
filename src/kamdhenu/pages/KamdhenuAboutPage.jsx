import { useNavigate } from 'react-router-dom';
import { ArrowLeftIcon } from '../../components/icons.jsx';
import paintsLogo from '../../assets/kamdhenu-paints-logo.png';

export default function KamdhenuAboutPage() {
  const navigate = useNavigate();

  return (
    <div className="page">
      <button className="btn btn--ghost btn--sm back-btn" onClick={() => navigate('/kamdhenu/more')}>
        <ArrowLeftIcon size={15} /> Back
      </button>

      <section className="panel kerp-about">
        <img
          src="/kamdhenu-aviation-favicon.svg"
          alt=""
          width="56"
          height="56"
          className="kerp-about__mark"
        />
        <h1 className="kerp-about__name">Kamdhenu Aviation</h1>
        <p className="kerp-about__tag">Site, equipment and job work management</p>
        <span className="kerp-about__version">Version 3.0</span>
      </section>

      <section className="panel">
        <div className="panel__head">
          <h2 className="panel__title">About this app</h2>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Kamdhenu Aviation tracks painting and coating work across sites — work orders and their
          equipment, per-unit job work with before and after photographs, material movement in and
          out of each site, and live progress for every order.
        </p>
      </section>

      <section className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Powered by</h2>
        </div>
        <div className="kerp-about__powered">
          <img src={paintsLogo} alt="Kamdhenu Paints" height="34" />
          <span className="muted">Managed by Kamdhenu Paints</span>
        </div>
      </section>
    </div>
  );
}
