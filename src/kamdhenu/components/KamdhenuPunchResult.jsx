import Modal from '../../components/Modal.jsx';
import { formatCoords } from '../../utils/geolocation.js';

/**
 * THE OUTCOME OF A KIOSK FACE SCAN.
 *
 * A separate dialog from `KamdhenuResultDialog`, which reports whether an action
 * the user *asked for* succeeded. This one has to answer a question the user did
 * not ask: **who was that?** The whole point of the scan is that nobody typed a
 * name, so the answer — the matched member, the direction the server chose, and
 * where it happened — is the content, not a confirmation line.
 *
 * It also covers the FAILURES of the same flow, because they need the same
 * frame: "No face registered" over the captured photo (so you can see who was
 * at the camera) with a way through to enrolment, rather than a bare sentence.
 *
 * The photo shown is the frame just captured, held as an object URL by the
 * caller — never re-fetched from the punch's stored `inImageUrl`, which is
 * uploaded after the punch and may not be readable yet.
 */
export default function KamdhenuPunchResult({
  open,
  tone = 'success',
  title,
  message,
  /** The identified member, when there was one. */
  worker,
  /** 'IN' | 'OUT' — chosen by the server from today's record, never by the app. */
  direction,
  /** Local time string for the punch that was just written. */
  time,
  /** `{ lat, lng, address }` — any part may be missing. */
  location,
  /** Object URL of the frame that was scanned. */
  photoUrl,
  actionLabel,
  onAction,
  onClose,
}) {
  if (!open) return null;

  const coords = location ? formatCoords(location.lat, location.lng) : null;

  return (
    <Modal title={title} onClose={onClose}>
      <div className={`kerp-punch kerp-punch--${tone}`}>
        {photoUrl && (
          <div className="kerp-punch__shot">
            <img src={photoUrl} alt="Captured face" />
            {direction && <span className={`kerp-punch__badge kerp-punch__badge--${direction.toLowerCase()}`}>{direction}</span>}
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

        {(time || coords || location?.address) && (
          <div className="kerp-punch__facts">
            {time && (
              <div className="kerp-punch__fact">
                <span className="kv__k">Time</span>
                <span className="kv__v">{time}</span>
              </div>
            )}
            {/*
             * Coordinates and address are shown separately and BOTH are
             * optional. A fix with no address (the geocoder was unreachable) is
             * still a useful record, and showing "—" for the address is honest
             * where hiding the row would imply there was no location at all.
             */}
            {coords && (
              <div className="kerp-punch__fact">
                <span className="kv__k">Coordinates</span>
                <span className="kv__v kerp-punch__coords">{coords}</span>
              </div>
            )}
            {coords && (
              <div className="kerp-punch__fact kerp-punch__fact--wide">
                <span className="kv__k">Address</span>
                <span className="kv__v">{location.address || 'Not available'}</span>
              </div>
            )}
          </div>
        )}

        {/* Said plainly rather than left blank: a punch with no location is a
            normal outcome, and a silently missing field reads as a bug. */}
        {tone === 'success' && !coords && (
          <p className="kerp-punch__hint">Location was not available for this punch.</p>
        )}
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
