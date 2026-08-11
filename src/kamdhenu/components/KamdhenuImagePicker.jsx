import { useRef, useState } from 'react';
import { useKerpIsMobile } from './KamdhenuDataTable.jsx';
import { isNativeApp } from '../../utils/native.js';
import { nativePhoto, isCancel, openFileInput } from './kamdhenuCapture.js';
import { CameraIcon, ImageIcon } from '../../components/icons.jsx';
import KamdhenuCameraModal from './KamdhenuCameraModal.jsx';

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
 *
 * `cameraOnly` withdraws the gallery entirely, on every breakpoint. Face
 * registration uses it: a face enrolled from a saved photo is a face nobody
 * watched being captured, which is exactly what a stored photograph of someone
 * else defeats.
 *
 * ENFORCING THAT TAKES THREE DIFFERENT MECHANISMS, because no single one covers
 * every surface:
 *
 *   - Native  -> `nativePhoto`, which opens the OS camera and nothing else.
 *   - Web     -> `KamdhenuCameraModal`, a real `getUserMedia` preview. The
 *                hidden file input is NOT used here: `capture` is a hint that
 *                desktop browsers ignore, so it would open the ordinary file
 *                dialog and any saved JPEG would pass.
 *   - Neither -> if the browser has no camera the modal says so, rather than
 *                quietly falling back to a file picker and accepting anything.
 *
 * Without `cameraOnly` the old behaviour is untouched: Camera/Gallery on mobile,
 * one "Choose image" on desktop, all through the file input.
 */

export default function KamdhenuImagePicker({ onPick, disabled, busy, cameraOnly = false, facing = 'rear' }) {
  const isMobile = useKerpIsMobile();
  const inputRef = useRef(null);
  const [webcam, setWebcam] = useState(false);

  const open = async (useCameraArg) => {
    // With `cameraOnly` there is nothing to choose — every path is the camera,
    // including the web fallback and the post-failure retry below.
    const useCamera = cameraOnly ? true : useCameraArg;
    if (!isNativeApp()) {
      // The live-preview modal, NOT the file input — see the note above on why
      // `capture` cannot carry this on the web.
      if (cameraOnly) { setWebcam(true); return; }
      openFileInput(inputRef.current, useCamera, facing);
      return;
    }
    try {
      const file = await nativePhoto(useCamera, facing);
      if (!file) return;
      // Shaped like a file-input change event so every caller keeps working
      // unchanged — including its `e.target.value = ''` reset, which is a
      // harmless write on this plain object.
      onPick({ target: { files: [file], value: '' } });
    } catch (err) {
      if (isCancel(err)) return;
      /*
       * Permission refused, or a device whose camera the plugin can't drive.
       * The fallback deliberately DIFFERS by mode: normally the file input is
       * the right escape hatch, but under `cameraOnly` it would reopen the very
       * gallery this mode exists to withhold — so that path gets the webcam
       * modal, which fails with an explanation instead.
       */
      if (cameraOnly) setWebcam(true);
      else openFileInput(inputRef.current, useCamera, facing);
    }
  };

  return (
    <div className="kerp-imgpick">
      {cameraOnly ? (
        <button
          type="button"
          className="btn btn--sm kerp-imgpick__btn"
          onClick={() => open(true)}
          disabled={disabled || busy}
        >
          {busy ? <span className="spinner" /> : <><CameraIcon size={16} /> Take photo</>}
        </button>
      ) : isMobile ? (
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

      {/* `capture` is set imperatively by `openFileInput` right before the
          click — including which lens — so it is deliberately NOT an attribute
          here. Two places setting it would have the attribute win on first
          render and then be overwritten, which is the kind of difference that
          only shows up on one device. */}
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={onPick} />

      {webcam && (
        <KamdhenuCameraModal
          facing={facing}
          onCapture={(file) => {
            setWebcam(false);
            // Same synthetic shape the native path hands back, so callers stay
            // identical across all three capture routes.
            onPick({ target: { files: [file], value: '' } });
          }}
          onClose={() => setWebcam(false)}
        />
      )}
    </div>
  );
}
