import { useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, MailIcon } from '../../components/icons.jsx';

/** Short task-oriented answers for the two field roles, plus a way to reach a
 *  human. Deliberately static — there is no support-ticket backend. */
const FAQ = [
  {
    q: 'How do I record a new job work?',
    a: 'Job Work → the + button at the bottom right → pick the site, work order and equipment, add the serial numbers and a before picture, then Save.',
  },
  {
    q: 'How do I mark a unit as done?',
    a: 'Equipment Progress → open the job work → Mark As Done. An after picture is required; the work order’s progress updates on its own once the unit is saved.',
  },
  {
    q: 'A serial number is rejected as duplicate.',
    a: 'A serial has to be unique for that piece of equipment. The same serial is fine on a different equipment — check you picked the right one.',
  },
  {
    q: 'Why can’t I see a menu another user has?',
    a: 'Menus follow your role. Supervisors and painters see job work, equipment progress and material movement; site, member and work order setup is administrator-only.',
  },
  {
    q: 'I’m signed out unexpectedly.',
    a: 'Sessions expire for security. Sign in again with your mobile number and the OTP sent to you.',
  },
];

export default function KamdhenuHelpPage() {
  const navigate = useNavigate();

  return (
    <div className="page">
      <button className="btn btn--ghost btn--sm back-btn" onClick={() => navigate('/kamdhenu/more')}>
        <ArrowLeftIcon size={15} /> Back
      </button>

      <div className="page__head">
        <h1 className="page__title">Help &amp; Support</h1>
        <p className="page__subtitle">Common questions, and how to reach us.</p>
      </div>

      <section className="panel">
        <div className="kerp-faq">
          {FAQ.map((item) => (
            <details className="kerp-faq__item" key={item.q}>
              <summary className="kerp-faq__q">{item.q}</summary>
              <p className="kerp-faq__a">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Still stuck?</h2>
        </div>
        <p className="muted" style={{ margin: '0 0 12px' }}>
          Contact your site administrator first — they can reset access, correct a work order and
          add equipment or materials. For anything they can&apos;t resolve, email us.
        </p>
        <a className="btn btn--ghost btn--sm" href="mailto:support@kamdhenuaviation.com">
          <MailIcon size={15} /> support@kamdhenuaviation.com
        </a>
      </section>
    </div>
  );
}
