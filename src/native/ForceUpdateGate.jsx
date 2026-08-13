import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { checkForcedUpdate } from './updateConfig.js';

/**
 * Blocks the app when the installed build is no longer allowed to run.
 *
 * Renders `children` immediately and layers the dialog on top once the check
 * comes back — the launch never waits on the network, so a slow console does
 * not become a slow app.
 *
 * DELIBERATELY NOT the shared `Modal`: this one has no close button, no
 * backdrop dismiss and no Escape handler, because "forced" has to mean it.
 * `androidShell.js` also refuses to act on the hardware back button while
 * `.kerp-update-gate` is on screen — without that, back would quietly navigate
 * the app underneath, or minimise it, and the user would be back where they
 * started on the next launch anyway.
 */
export default function ForceUpdateGate({ children }) {
  const [update, setUpdate] = useState(null);

  useEffect(() => {
    let cancelled = false;
    checkForcedUpdate().then((u) => !cancelled && u && setUpdate(u));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {children}
      {update &&
        createPortal(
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
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
