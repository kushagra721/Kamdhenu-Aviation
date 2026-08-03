import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { restoreKamdhenuSession } from '../store/slices/kamdhenuAuthSlice.js';
import KamdhenuApp from '../kamdhenu/KamdhenuApp.jsx';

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

  if (!entryPath) {
    return (
      <div className="screen-center">
        <span className="spinner" />
      </div>
    );
  }

  return <KamdhenuApp nativeEntryPath={entryPath} />;
}
