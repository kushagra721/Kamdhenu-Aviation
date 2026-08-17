import { createPortal } from 'react-dom';

/**
 * The "you must update" panel. ONE implementation, two callers.
 *
 * `ForceUpdateGate` shows it at launch from the console's answer;
 * `KamdhenuMarkAttendancePage` shows the same thing when our own version-check
 * refuses a punch. Extracted rather than copied because the two must look and
 * behave identically — a second, slightly different update dialog is how one of
 * them ends up dismissable.
 *
 * DELIBERATELY NOT the shared `Modal`: no close button, no backdrop dismiss and
 * no Escape handler, because "forced" has to mean it. `androidShell.js` also
 * refuses to act on the hardware back button while `.kerp-update-gate` is on
 * screen — without that, back would quietly navigate the app underneath, or
 * minimise it, and the user would be back where they started on the next
 * launch anyway.
 *
 * `onClose` is accepted but is NOT a dismissal in the launch case, where it is
 * never passed. The attendance check passes it, because there the block is on
 * one action rather than on the whole app: refusing to let somebody close a
 * dialog they opened by pressing "Mark IN" would strand them on a screen with
 * nothing else to do.
 */
export default function ForceUpdateDialog({ update, onClose }) {
  if (!update) return null;

  return createPortal(
    <div className="kerp-update-gate" role="alertdialog" aria-modal="true" aria-labelledby="kerp-update-title">
      <div className="kerp-update-gate__card">
        <div className="kerp-update-gate__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor"
               strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19V5" />
            <path d="M5 12l7-7 7 7" />
          </svg>
        </div>

        <h2 className="kerp-update-gate__title" id="kerp-update-title">Update required</h2>
        <p className="kerp-update-gate__text">
          {update.reason === 'unsupported'
            ? 'This version of Kamdhenu Aviation is no longer supported. Please update to continue.'
            : update.reason === 'attendance'
              ? 'Attendance cannot be marked from this version of the app. Please update to continue.'
              : 'A newer version of Kamdhenu Aviation is available. Please update to continue.'}
        </p>

        {/* Both versions, because "please update" without them gives the
            user nothing to check against what their store page shows. */}
        <div className="kerp-update-gate__versions">
          <span>
            Installed
            <strong>{update.currentVersionName || `build ${update.currentVersionCode}`}</strong>
          </span>
          <span className="kerp-update-gate__arrow" aria-hidden="true">→</span>
          <span>
            Latest
            <strong>{update.latestVersionName || `build ${update.latestVersionCode}`}</strong>
          </span>
        </div>

        {/* A plain anchor: Capacitor sees a host that is not the app's own
            and fires an ACTION_VIEW intent, which Android hands to the
            Play Store app rather than a browser tab. */}
        <a className="btn kerp-update-gate__btn" href={update.storeUrl} target="_blank" rel="noopener noreferrer">
          Update now
        </a>
        <p className="kerp-update-gate__note">You will be taken to Google Play.</p>

        {onClose && (
          <button type="button" className="kerp-update-gate__dismiss" onClick={onClose}>
            Not now
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}
