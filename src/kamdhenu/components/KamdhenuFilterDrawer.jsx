import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '../../components/icons.jsx';

/**
 * Right-side slide-in drawer holding a list page's filters on mobile.
 *
 * Deliberately a *container* only: each page passes its existing filter
 * controls as children, so the filters keep working exactly as they do on
 * desktop — no filter logic is duplicated or reimplemented here.
 *
 * Portaled to <body> because a `position: fixed` child of `.page` anchors to
 * the page's transformed containing block instead of the viewport — the trap
 * this codebase has hit repeatedly.
 */
export default function KamdhenuFilterDrawer({ open, onClose, onClear, title = 'Filters', children }) {
  // Lock the page behind the drawer so a scroll gesture inside it doesn't
  // scroll the list underneath.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <>
      <div className="kerp-drawer__backdrop" onClick={onClose} role="presentation" />
      <aside className="kerp-drawer" role="dialog" aria-label={title}>
        <header className="kerp-drawer__head">
          <h2 className="kerp-drawer__title">{title}</h2>
          <button type="button" className="kerp-hdr-btn" onClick={onClose} aria-label="Close filters">
            <CloseIcon size={18} />
          </button>
        </header>

        <div className="kerp-drawer__body">{children}</div>

        <footer className="kerp-drawer__foot">
          {onClear && (
            <button type="button" className="btn btn--ghost" onClick={onClear}>
              Clear all
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Show results
          </button>
        </footer>
      </aside>
    </>,
    document.body
  );
}
