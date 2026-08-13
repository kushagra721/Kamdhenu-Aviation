import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { restoreKamdhenuSession } from '../store/slices/kamdhenuAuthSlice.js';
import KamdhenuApp from '../kamdhenu/KamdhenuApp.jsx';
import ForceUpdateGate from './ForceUpdateGate.jsx';

/**
 * Root of the **Kamdhenu Aviation Android/iOS app**.
 *
 * This build serves exactly one product, so there is no company code and no
 * product-selection step: the app is the Kamdhenu ERP. Launch is a single
 * decision made before any UI renders —
 *
 *   - a stored session that the server still accepts → straight to the
 *     dashboard;
 *   - anything else (never signed in, expired, or refused) → the Kamdhenu
 *     login screen.
 *
 * `restoreKamdhenuSession` verifies with a real `/auth/me` call rather than
 * trusting a token-shaped string, and clears the token itself when the server
 * rejects it — so an expired session lands on login instead of a dashboard
 * that would 401 on every request.
 *
 * The native splash (res/drawable/splash.xml) stays up until the WebView has
 * content, so the brief `checking` state below is not visible as a flash.
 */
export default function NativeApp() {
  const dispatch = useDispatch();
  const [entryPath, setEntryPath] = useState(null);

  useEffect(() => {
    let cancelled = false;
    dispatch(restoreKamdhenuSession())
      .unwrap()
      .then(() => !cancelled && setEntryPath('/kamdhenu/dashboard'))
      .catch(() => !cancelled && setEntryPath('/kamdhenu/login'));
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  /*
   * The update gate wraps BOTH states, including the session check — an app
   * too old to run should not be reaching the API at all, and a forced update
   * that only appeared after login would let an unsupported build sign people
   * in first. It renders nothing until its own check returns, so the launch is
   * never delayed by it.
   */
  if (!entryPath) {
    return (
      <ForceUpdateGate>
        <div className="screen-center">
          <span className="spinner" />
        </div>
      </ForceUpdateGate>
    );
  }

  return (
    <ForceUpdateGate>
      <KamdhenuApp nativeEntryPath={entryPath} />
    </ForceUpdateGate>
  );
}
