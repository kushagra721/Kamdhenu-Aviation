import Modal from '../../components/Modal.jsx';

/**
 * The outcome of an action the user must read — a refusal, a partial result, or
 * a confirmation worth pausing on.
 *
 * WHY THIS EXISTS RATHER THAN A TOAST: a toast is right for "saved" — a fact
 * you do not need to act on, that may safely scroll past. A refused delete is
 * the opposite: the user asked for something, it did not happen, and *why* is
 * the whole message. Worse, the previous bulk path toasted `res.message` as a
 * SUCCESS even when rows were kept, so "Deleted 0. 3 in use and kept." flashed
 * green and vanished — the user reasonably concluded the delete had worked.
 *
 * `items` names the rows that survived. A count alone ("3 could not be
 * deleted") leaves the user to find them by trial and error, which on a
 * thousand-row master is not a real answer.
 */
export default function KamdhenuResultDialog({
  open,
  title,
  message,
  items = [],
  itemsLabel = 'Kept:',
  /*
   * 'error' | 'warning' | 'success'
   *
   * SUCCESS WAS MISSING AND IT MATTERED: the attendance pages pass
   * `tone: 'success'` after a punch, which fell through to the ✗ glyph — so
   * "Marked OUT · Out at 11:20" rendered as a failure. A dialog whose icon
   * contradicts its message is worse than no icon at all, because the icon is
   * what people read first.
   */
  tone = 'error',
  /**
   * An optional way OUT of the problem, beside the acknowledgement.
   *
   * "Face is not registered" is the case that needed it: telling someone their
   * face is missing and offering only "OK" leaves them to find Register Face
   * themselves. A dialog that names a fix should be able to perform it.
   */
  actionLabel,
  onAction,
  /**
   * An action that LEAVES the app — currently "Directions", which opens Google
   * Maps at the site a worker is too far from.
   *
   * A real anchor, not `onAction` calling `window.open`: Capacitor's bridge
   * sees a host that is neither the app's own nor in `server.allowNavigation`
   * and fires an `ACTION_VIEW` intent, which Android hands to the Maps app.
   * That is the mechanism the More page's external links already rely on, and
   * it needs no plugin. `actionHref` wins over `onAction` when both are given.
   */
  actionHref,
  onClose,
}) {
  if (!open) return null;

  return (
    <Modal title={title} onClose={onClose}>
      <div className={`kerp-result kerp-result--${tone}`}>
        <span className="kerp-result__icon" aria-hidden="true">
          {tone === 'success' ? '✓' : tone === 'warning' ? '!' : '×'}
        </span>
        <p className="kerp-result__message">{message}</p>
      </div>

      {items.length > 0 && (
        <div className="kerp-result__items">
          <div className="kerp-result__items-head">{itemsLabel}</div>
          <ul className="kerp-result__list">
            {items.map((name, i) => (
              <li key={`${name}-${i}`}>{name}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="modal__actions">
        {actionHref && actionLabel ? (
          <a className="btn btn--ghost" href={actionHref} target="_blank" rel="noopener noreferrer">
            {actionLabel}
          </a>
        ) : onAction && actionLabel ? (
          <button type="button" className="btn btn--ghost" onClick={onAction}>
            {actionLabel}
          </button>
        ) : null}
        <button type="button" className="btn" onClick={onClose}>
          OK
        </button>
      </div>
    </Modal>
  );
}
