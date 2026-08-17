import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { placeFrom, stampTime } from './punchStamp.js';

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
 * The little map square beside the stamp — OpenStreetMap's keyless static
 * renderer, with a drawn pin as the fallback.
 *
 * Failure has to be ordinary here: this is somebody else's service, called from
 * a site with poor signal, and the pin keeps the same footprint so the stamp
 * reads identically either way. The coordinates printed beside it are the
 * record; this square is only orientation.
 *
 * NOTE this is the ON-SCREEN card only. `utils/stampPhoto.js` burns the same
 * lines into the JPEG and deliberately draws its pin rather than fetching a
 * tile — a cross-origin image would taint the canvas, and a tainted canvas
 * makes the export throw, which would cost the punch its photo.
 */
function StampMap({ lat, lng }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className="kerp-stamp__map kerp-stamp__map--pin" aria-hidden="true" />;
  return (
    <img
      className="kerp-stamp__map"
      alt=""
      aria-hidden="true"
      loading="lazy"
      onError={() => setFailed(true)}
      src={`https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=15&size=160x160&markers=${lat},${lng},red-pushpin`}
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
  /**
   * True when the JPEG already carries the stamp, burned in before upload.
   * The overlay below is then suppressed — the same four lines drawn twice,
   * once in pixels and once in DOM, reads as a rendering fault rather than as
   * emphasis.
   */
  photoStamped = false,
  actionLabel,
  onAction,
  /** An action that LEAVES the app — "Directions", opening Google Maps at the
   *  site. A real anchor rather than `window.open`, for the reason spelled out
   *  on the same prop in `KamdhenuResultDialog`. Wins over `onAction`. */
  actionHref,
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
            {!photoStamped && (hasFix || when) && (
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
        {actionHref && actionLabel ? (
          <a className="btn btn--ghost" href={actionHref} target="_blank" rel="noopener noreferrer">
            {actionLabel}
          </a>
        ) : onAction && actionLabel && (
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
