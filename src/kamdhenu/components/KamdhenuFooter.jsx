import logo from '../../assets/kamdhenu-paints-logo.png';

const PAINTS_URL = 'https://www.kamdhenupaints.com/';

/**
 * The Kamdhenu Paints credit line — "<label> Kamdhenu Paints" with the logo.
 *
 * Used inside the Kamdhenu portal shell (KamdhenuLayout), on the staff login
 * screen, and on the public Aviation landing page, so all three read the same
 * and there is one place to change the wording or the link.
 *
 * `label` is the leading text ("Managed by" in the portal, "Powered by" on the
 * login and landing pages). `variant="dark"` lightens the text for the
 * landing page's dark footer band — the logo artwork itself reads fine on
 * either background, so only the label colour changes.
 */
export default function KamdhenuFooter({ label = 'Managed by', variant, className = '' }) {
  return (
    <></>
    // <div className={`kerp-footer ${variant === 'dark' ? 'kerp-footer--dark' : ''} ${className}`.trim()}>
    //   <span className="kerp-footer__text">{label}</span>
    //   <a
    //     className="kerp-footer__link"
    //     href={PAINTS_URL}
    //     target="_blank"
    //     rel="noopener noreferrer"
    //     aria-label="Kamdhenu Paints"
    //   >
    //     <img className="kerp-footer__logo" src={logo} alt="Kamdhenu Paints" />
    //   </a>
    // </div>
  );
}
