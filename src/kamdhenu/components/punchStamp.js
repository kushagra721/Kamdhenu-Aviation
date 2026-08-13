/**
 * The wording of the attendance stamp, in one place.
 *
 * Used by BOTH the result dialog's on-screen overlay and `stampPhoto`, which
 * burns the same lines into the JPEG before it is uploaded. Two copies would
 * drift the first time either changed, and the whole point of the burned stamp
 * is that the picture and the record say the same thing.
 */

/**
 * The headline line — "Bijnor, Uttar Pradesh, India".
 *
 * Derived from the one address string the server stores rather than from extra
 * columns. Postcodes and house numbers are dropped because they say nothing at
 * a glance, and the last three remaining parts are the town/state/country a
 * person actually reads. The full string still renders underneath, so nothing
 * this heuristic drops is lost — it only decides what goes in bold.
 */
export const placeFrom = (address) => {
  if (!address) return null;
  const parts = String(address)
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d[\d\s-]*$/.test(p));
  if (parts.length === 0) return null;
  return parts.slice(-3).join(', ');
};

/**
 * "12 August 2026, 11:03 AM GMT +05:30" — the moment plus the offset it was
 * read in, because an attendance record crossing timezones without one is
 * ambiguous exactly when it matters.
 *
 * The two halves use different locales deliberately: `en-IN` gives the
 * day-first date this ERP reads everywhere else, while `en-US` is what reliably
 * renders an uppercase AM/PM — several ICU builds emit "am"/"pm" for `en-IN`.
 */
export const stampTime = (value) => {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const date = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const clock = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  const mins = -d.getTimezoneOffset();
  const sign = mins < 0 ? '-' : '+';
  const abs = Math.abs(mins);
  const offset = `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  return `${date}, ${clock} GMT ${offset}`;
};

/** "Lat 29.118259°" / "Long 78.275063°" — six decimals is ~0.1 m, which is
 *  already finer than any phone's fix. */
export const latLine = (lat) => (Number.isFinite(lat) ? `Lat ${Number(lat).toFixed(6)}°` : null);
export const lngLine = (lng) => (Number.isFinite(lng) ? `Long ${Number(lng).toFixed(6)}°` : null);
