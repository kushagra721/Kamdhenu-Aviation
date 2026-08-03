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
    // `image/*` rather than an explicit jpeg/png list: Android's camera and
    // some galleries report vendor mime types that a narrow list filters out.
    // The file's real type is still validated by the caller on selection.
    el.accept = useCamera ? 'image/*' : 'image/jpeg,image/png';
    el.click();
  };

  return (
    <div className="kerp-imgpick">
      {isMobile ? (
        <>
          <button
            type="button"
            className="btn btn--sm kerp-imgpick__btn"
            onClick={() => open(true)}
            disabled={disabled}
          >
            {busy ? <span className="spinner" /> : <><CameraIcon size={16} /> Take Photo</>}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm kerp-imgpick__btn"
            onClick={() => open(false)}
            disabled={disabled}
          >
            <ImageIcon size={16} /> Gallery
          </button>
        </>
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
