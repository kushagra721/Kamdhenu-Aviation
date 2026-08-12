import { useState } from 'react';
import Modal from '../../components/Modal.jsx';

/**
 * THE OUTCOME OF A LIVE FACE SCAN.
 *
 * A separate dialog from `KamdhenuResultDialog`, which reports whether an action
 * the user *asked for* succeeded. This one has to answer a question the user did
 * not ask: **who was that?** Nobody typed a name, so the answer — the matched
 * member, the direction the server chose, and where it happened — is the
 * content, not a confirmation line.
 *
 * The frame is presented as a **stamped photograph**, the GPS-camera convention
 * the product was specified against: the capture with its place, coordinates and
 * moment printed over the corner. That layout is doing real work rather than
 * decoration — an attendance photo is evidence, and evidence that carries its
 * own where-and-when is worth more than a picture beside a table of fields.
 *
 * It also covers the FAILURES of the same flow, because they need the same
 * frame: "No face registered" over the captured photo, so you can see who was
 * at the camera, with a way through to enrolment.
 *
 * The photo is the frame just captured, held as an object URL by the caller —
 * never re-fetched from the punch's stored `inImageUrl`, which is uploaded after
 * the punch and may not be readable yet.
 */

/**
 * The headline line of the stamp — "Bijnor, Uttar Pradesh, India".
 *
 * Derived from the one address string the server stores rather than from extra
 * columns. Postcodes and house numbers are dropped because they say nothing at
 * a glance, and the last three remaining parts are the town/state/country a
 * person actually reads. The full string still renders underneath, so nothing
 * this heuristic drops is lost — it only decides what goes in bold.
 */
const placeFrom = (address) => {
  if (!address) return null;
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d[\d\s-]*$/.test(p));
  if (parts.length === 0) return null;
  return parts.slice(-3).join(', ');
};

/** "12 August 2026, 11:03 AM GMT +05:30" — the moment plus the offset it was
 *  read in, because an attendance record crossing timezones without one is
 *  ambiguous exactly when it matters. */
const stampTime = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const clock = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  const mins = -d.getTimezoneOffset();
  const sign = mins < 0 ? '-' : '+';
  const abs = Math.abs(mins);
  const offset = `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  return `${date}, ${clock} GMT ${offset}`;
};

/**
 * A map thumbnail for the stamp, falling back to a plain pin.
 *
 * OpenStreetMap's static renderer needs no key, which is the only reason a map
 * is here at all. It is also somebody else's service on a site with poor signal,
 * so a failure has to be ordinary: `onError` swaps in a pin glyph and the stamp
 * reads exactly the same. The coordinates beside it are the real record; this
 * square is orientation, not data.
 */
function StampMap({ lat, lng }) {
  const [failed, setFailed] = useState(false);
  if (failed || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return <span className="kerp-stamp__map kerp-stamp__map--pin" aria-hidden="true">📍</span>;
  }
  return (
    <img
      className="kerp-stamp__map"
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      src={`https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=15&size=150x150&maptype=mapnik&markers=${lat},${lng},red-pushpin`}
    />
  );
}

export default function KamdhenuPunchResult({
  open,
  tone = 'success',
  title,
  message,
  /** The identified member, when there was one. */
  worker,
  /** 'IN' | 'OUT' — chosen by the server from today's record, never by the app. */
  direction,
  /** ISO timestamp of the punch that was just written. */
  at,
  /** `{ lat, lng, address }` — any part may be missing. */
  location,
  /** Object URL of the frame that was scanned. */
  photoUrl,
  actionLabel,
  onAction,
  onClose,
}) {
  if (!open) return null;

  const hasFix = !!location && Number.isFinite(location.lat) && Number.isFinite(location.lng);
  const place = placeFrom(location?.address);
  const when = stampTime(at);

  return (
    <Modal title={title} onClose={onClose}>
      <div className={`kerp-punch kerp-punch--${tone}`}>
        {photoUrl && (
          <div className="kerp-punch__shot">
            <img src={photoUrl} alt="Captured face" />
            {direction && (
              <span className={`kerp-punch__badge kerp-punch__badge--${direction.toLowerCase()}`}>
                Marked {direction}
              </span>
            )}

            {/* The stamp. Rendered over the photo rather than burned into it:
                the pixels stay the untouched capture, which is what makes them
                worth anything as evidence. */}
            {(hasFix || when) && (
              <div className="kerp-stamp">
                {hasFix && <StampMap lat={location.lat} lng={location.lng} />}
                <div className="kerp-stamp__body">
                  {place && <div className="kerp-stamp__place">{place}</div>}
                  {location?.address && <div className="kerp-stamp__addr">{location.address}</div>}
                  {hasFix && (
                    <>
                      <div className="kerp-stamp__line">Lat {location.lat.toFixed(6)}&deg;</div>
                      <div className="kerp-stamp__line">Long {location.lng.toFixed(6)}&deg;</div>
                    </>
                  )}
                  {when && <div className="kerp-stamp__line">{when}</div>}
                  {/* Said outright rather than left blank: a punch with no fix
                      is a normal outcome, and a missing line reads as a bug. */}
                  {!hasFix && <div className="kerp-stamp__line">Location not available</div>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* The identified member leads, because "who" is what the scan answered. */}
        {worker ? (
          <div className="kerp-punch__who">
            <span className="kerp-punch__name">{worker.name}</span>
            <span className="kerp-punch__meta">
              {[worker.role, worker.siteName].filter(Boolean).join(' · ') || '—'}
            </span>
          </div>
        ) : (
          <p className="kerp-punch__message">{message}</p>
        )}

        {worker && message && <p className="kerp-punch__message">{message}</p>}
      </div>

      <div className="modal__actions">
        {onAction && actionLabel && (
          <button type="button" className="btn btn--ghost" onClick={onAction}>
            {actionLabel}
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
