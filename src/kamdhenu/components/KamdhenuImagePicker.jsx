import { useRef } from 'react';
import { useKerpIsMobile } from './KamdhenuDataTable.jsx';
import { CameraIcon, ImageIcon } from '../../components/icons.jsx';

/**
 * Picks a single picture — camera or gallery — for the job-work before/after
 * photos. Shared by Create Job Work and Mark As Done so the two can't drift.
 *
 * On **mobile** it offers two explicit buttons. The old markup set
 * `capture="environment"` on one always-visible file input, which forces the
 * camera and removes any way to attach a photo already taken — on a site that
 * is the common case, since crews photograph as they work and fill the form
 * afterwards. Two buttons make both paths one tap.
 *
 * On **desktop** `capture` is ignored by browsers anyway, so a single "Choose
 * image" button is shown rather than a camera button that would silently do
 * the same thing as the other.
 *
 * WHAT A WEBVIEW CANNOT DO: the reference design shows a camera viewfinder with
 * a horizontally scrolling strip of recent gallery photos inside it. That view
 * is rendered by the operating system's camera/picker app, not by the page — a
 * web app can only hand off to it. Reproducing that exact UI needs a native
 * plugin (`@capacitor/camera`) plus a custom in-app camera; the single button
 * below hands off to the OS sheet, which offers camera and gallery in one
 * step.
 *
 * One hidden input serves both, and `accept`/`capture` are set **imperatively
 * on the DOM node immediately before `.click()`** — routing that through React
 * state would push the click into a later tick, and a file dialog only opens
 * inside the user gesture that asked for it.
 */
export default function KamdhenuImagePicker({ onPick, disabled, busy }) {
  const isMobile = useKerpIsMobile();
  const inputRef = useRef(null);

  const open = (useCamera) => {
    const el = inputRef.current;
    if (!el) return;
    if (useCamera) el.setAttribute('capture', 'environment');
    else el.removeAttribute('capture');
    // Always `image/*`, never a narrow jpeg/png list. Two reasons: Android's
    // camera and some galleries report vendor mime types that a narrow list
    // filters out, and — more importantly here — a restrictive `accept` makes
    // some Android chooser sheets drop the Camera option entirely, which is the
    // one path this button exists to offer. The caller still validates the
    // file's real type on selection, and the server validates again.
    el.accept = 'image/*';
    el.click();
  };

  return (
    <div className="kerp-imgpick">
      {isMobile ? (
        /* One button on a phone.
         *
         * It opens the device's own camera/photo picker, which is where the
         * gallery lives: `accept="image/*"` with no `capture` attribute makes
         * Android and iOS show their native chooser — camera, recent photos and
         * browse — rather than locking the user into the camera. That is the
         * closest a WebView can get to the reference design; the strip of
         * recent shots *inside* the camera view belongs to the OS camera app
         * and cannot be drawn by a web page (see the note in the component
         * docblock). A second "Gallery" button is therefore redundant: the same
         * sheet already offers it. */
        <button
          type="button"
          className="btn btn--sm kerp-imgpick__btn kerp-imgpick__btn--full"
          onClick={() => open(false)}
          disabled={disabled}
        >
          {busy ? <span className="spinner" /> : <><CameraIcon size={16} /> Take Photo</>}
        </button>
      ) : (
        <button
          type="button"
          className="btn btn--ghost btn--sm kerp-imgpick__btn"
          onClick={() => open(false)}
          disabled={disabled}
        >
          {busy ? <span className="spinner" /> : <><ImageIcon size={16} /> Choose image</>}
        </button>
      )}

      <input ref={inputRef} type="file" accept="image/jpeg,image/png" hidden onChange={onPick} />
    </div>
  );
}
