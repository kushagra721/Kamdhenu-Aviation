/**
 * ============================================================================
 *  WHERE AM I — the position stamped on an attendance punch
 * ============================================================================
 *
 * Plain `navigator.geolocation`, not a Capacitor plugin. Two reasons, and the
 * first is the one that matters:
 *
 *  - Capacitor's own `BridgeWebChromeClient` already implements
 *    `onGeolocationPermissionsShowPrompt`: the browser API triggers the native
 *    ACCESS_FINE/COARSE_LOCATION prompt and the WebView is granted access on
 *    approval. So the web API IS the native path here — a plugin would add a
 *    dependency and a Gradle rebuild to reach the same system service.
 *  - The same code then works in a desktop browser, where the ERP is also used.
 *
 * The WebView origin is `http://localhost` (androidScheme: "http"), which is a
 * *potentially trustworthy* origin, so geolocation is not blocked there the way
 * it would be on a plain http site.
 *
 * EVERYTHING HERE IS BEST EFFORT AND NEVER THROWS. A denied permission, no fix
 * indoors, or a desktop with no hardware all resolve to `null`. Attendance is
 * the point; the location is a note attached to it, and a worker who cannot
 * clock in because a satellite is missing is a worse outcome than a punch with
 * no coordinates.
 */

/** How long to wait for a fix before giving up and punching without one. Long
 *  enough for a cold GPS start outdoors, short enough not to feel broken. */
const FIX_TIMEOUT_MS = 8000;

/**
 * The device's current position, or null.
 *
 * `maximumAge` accepts a fix up to a minute old — a worker at the site gate has
 * not moved meaningfully in that time, and reusing it makes the common punch
 * instant instead of waiting on the radio.
 */
export const currentPosition = ({ timeout = FIX_TIMEOUT_MS } = {}) =>
  new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    /*
     * A SECOND TIMER, on top of the option below. Android's WebView can leave
     * the permission prompt open indefinitely — while it is up, neither the
     * success nor the error callback fires and `timeout` has not started
     * counting against anything. Without this the scan flow would sit on a
     * spinner for as long as the dialog stayed untouched.
     */
    const timer = setTimeout(() => done(null), timeout + 2000);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        done({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
        });
      },
      () => {
        // Denied, unavailable, or timed out. All the same to a caller that only
        // wanted to annotate the punch.
        clearTimeout(timer);
        done(null);
      },
      { enableHighAccuracy: true, timeout, maximumAge: 60000 }
    );
  });

/** `28.6139, 77.2090` — the coordinates as a person reads them. */
export const formatCoords = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : null;

/**
 * A Google Maps DIRECTIONS link to a point.
 *
 * Google's documented Universal URL, so one string works everywhere: on
 * Android with Maps installed, Capacitor's bridge sees a host that is not the
 * app's own and fires an ACTION_VIEW intent, which Android resolves to the Maps
 * app; on the web and on a device without Maps it opens maps.google.com. No
 * plugin, and nothing to special-case per platform.
 *
 * Returns null when there is nothing to navigate to, so a caller can withhold
 * the button rather than offering a link to `undefined,undefined`.
 */
export const directionsUrl = (lat, lng) => {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
};
