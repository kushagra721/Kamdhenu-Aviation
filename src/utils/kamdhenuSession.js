import { kamdhenuTokenStore } from '../api/client.js';

/**
 * ============================================================================
 *  READING THE STORED KAMDHENU SESSION
 * ============================================================================
 *
 * Extracted because THREE separate roots now need the same answer, and they
 * must not disagree about it:
 *
 *   - `kamdhenuAuthSlice#bootstrapKamdhenu` — hydrating the portal on load.
 *   - The public landing header — deciding "Login" vs "Go to Panel".
 *   - The login page — bouncing someone who is already signed in.
 *
 * The landing page is deliberately NOT wired to the Redux store (main.jsx
 * treats it as a static page and skips hydration), so it cannot ask a selector
 * — it needs a plain function. Handing it its own copy of the JWT decode would
 * be a second implementation of an expiry check, which is exactly the kind of
 * duplicate that drifts and then quietly trusts a dead token.
 *
 * This only ever reads what is already on the device. It is NOT verification —
 * only the server can say whether an account still exists or is suspended
 * (`restoreKamdhenuSession` does that round trip for the mobile shell). What it
 * gives you is "this browser holds a token that has not expired and belongs to
 * this product", which is the right basis for a navigation decision and the
 * wrong basis for a trust decision.
 */

/** Decodes a JWT payload without verifying its signature — fine here, since
 *  nothing is authorised on the strength of it; the API re-checks every call. */
export const decodeJwtPayload = (token) => {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
};

/** The ERP token carries the role + single-site assignment so the shell can
 *  role-filter nav and routes with no network round trip on load. */
export const adminFromToken = (decoded) => ({
  id: decoded.sub,
  name: decoded.name,
  email: decoded.email,
  role: decoded.role || 'ADMIN',
  siteId: decoded.siteId || null,
});

/**
 * The stored session, or `null`.
 *
 * `clearExpired` drops a token that is unusable so the next load stops paying
 * to decode it. The landing header passes `false`: it only wants to know which
 * button to draw, and silently discarding a session as a side effect of
 * rendering a marketing page is not its business.
 */
export const readKamdhenuSession = ({ clearExpired = true } = {}) => {
  const token = kamdhenuTokenStore.get();
  if (!token) return null;

  const decoded = decodeJwtPayload(token);
  /*
   * EXPIRY IS CHECKED HERE, and it did not used to be on the web path. A stale
   * token hydrated a perfectly normal-looking session, the route guard let it
   * through, and then every request 401'd — which presents as a broken panel
   * rather than as "please sign in again". `exp` is seconds, not milliseconds.
   */
  const expired = decoded?.exp ? decoded.exp * 1000 <= Date.now() : false;
  if (!decoded || decoded.ptype !== 'kamdhenu' || expired) {
    if (clearExpired) kamdhenuTokenStore.clear();
    return null;
  }
  return adminFromToken(decoded);
};
