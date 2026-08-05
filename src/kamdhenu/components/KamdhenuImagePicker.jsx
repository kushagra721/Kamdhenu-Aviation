import { useRef } from 'react';
import { useKerpIsMobile } from './KamdhenuDataTable.jsx';
import { isNativeApp } from '../../utils/native.js';
import { nativePhoto, isCancel, openFileInput } from './kamdhenuCapture.js';
import { CameraIcon, ImageIcon } from '../../components/icons.jsx';

/**
 * Picks a single picture — camera or gallery — for the job-work before/after
 * photos, the approver photo, and the equipment/material images. Shared by
 * every one of those so they can't drift.
 *
 * **Mobile shows two explicit buttons: Camera and Gallery.** A single button
 * relied on the OS chooser sheet offering both, which it does inconsistently:
 * some Android builds open the gallery directly with no camera entry, and on
 * Mark As Done there are two of these pickers stacked (after picture, approver
 * photo) with nothing to tell them apart. Two labelled buttons make the intent
 * explicit and each path a single tap.
 *
 * Both buttons capture through `kamdhenuCapture.js` — the Capacitor camera
 * plugin inside the app, a hidden file input on the web. See that module for
 * why the app cannot just use the input.
 *
 * Desktop keeps a single "Choose image" button: `capture` is ignored there, so
 * a Camera button would silently do the same thing as the Gallery one.
 *
 * WHAT A WEBVIEW STILL CANNOT DO: the reference design shows a camera
 * viewfinder with a scrolling strip of recent gallery photos inside it. That
 * view belongs to the OS camera app; reproducing it needs a custom in-app
 * camera, not a plugin call.
 *
 * A caller that stacks two of these (Mark As Done: after picture, approver
 * photo) must name each one — `.kerp-imgpick__label` is that heading. It lives
 * with the caller, not here, so the name stays visible after the picker is
 * replaced by the uploaded thumbnail.
 *
 * `onPick` keeps the file-input contract (`e.target.files[0]`, and the caller
 * clearing `e.target.value`) at all five call sites. The native path therefore
 * hands back a synthetic event carrying the captured `File` — one adapter here
 * rather than a second code path in every caller.
 */

export default function KamdhenuImagePicker({ onPick, disabled, busy }) {
  const isMobile = useKerpIsMobile();
  const inputRef = useRef(null);

  const open = async (useCamera) => {
    if (!isNativeApp()) {
      openFileInput(inputRef.current, useCamera);
      return;
    }
    try {
      const file = await nativePhoto(useCamera);
      if (!file) return;
      // Shaped like a file-input change event so every caller keeps working
      // unchanged — including its `e.target.value = ''` reset, which is a
      // harmless write on this plain object.
      onPick({ target: { files: [file], value: '' } });
    } catch (err) {
      if (isCancel(err)) return;
      // Permission refused, or a device whose camera the plugin can't drive:
      // fall back to the file input rather than dead-ending on the one button
      // this screen exists for.
      openFileInput(inputRef.current, useCamera);
    }
  };

  return (
    <div className="kerp-imgpick">
      {isMobile ? (
        <div className="kerp-imgpick__row">
          <button
            type="button"
            className="btn btn--sm kerp-imgpick__btn"
            onClick={() => open(true)}
            disabled={disabled}
          >
            {busy ? <span className="spinner" /> : <><CameraIcon size={16} /> Camera</>}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm kerp-imgpick__btn"
            onClick={() => open(false)}
            disabled={disabled || busy}
          >
            <ImageIcon size={16} /> Gallery
          </button>
        </div>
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

      <input ref={inputRef} type="file" accept="image/*" hidden onChange={onPick} />
    </div>
  );
}
