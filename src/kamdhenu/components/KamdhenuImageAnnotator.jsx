import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useKerpIsMobile } from './KamdhenuDataTable.jsx';
import { nativePhoto, isCancel, openFileInput } from './kamdhenuCapture.js';
import { isNativeApp } from '../../utils/native.js';
import { CameraIcon, ImageIcon, TrashIcon, CloseIcon } from '../../components/icons.jsx';

/** Where the marker sits, as a fraction of the image — resolution-independent,
 *  so the same value places it correctly in the preview and on the full-size
 *  canvas at export time. */
const DEFAULT_POINT = { x: 0.5, y: 0.5 };

/**
 * Review-and-label step between picking a unit's before picture and uploading
 * it: tap the photo to drop a marker on the part that carries the serial, type
 * the serial into it, drag it into place, delete it, or swap the photo out.
 *
 * The marker is **burned into the uploaded image** on Apply. There is no
 * coordinate column on `KamdhenuJobWorkUnit` and no need for one — the point of
 * the marker is to make the photograph self-describing to whoever opens it
 * later, which a separate coordinate row wouldn't do.
 *
 * One marker per image, deliberately: a unit *is* one serial number in the data
 * model, and the marker's text is that unit's `serialNumber` field rather than a
 * second, drifting copy of it.
 *
 * **The wording is a prop, not a constant.** Mark As Done reuses this exact flow
 * to capture the approver's photo, where the label typed onto the picture is the
 * approver's *name* — every string that said "serial number" was simply wrong
 * there. The defaults keep the serial-number wording, so the Create Job Work
 * call site is unchanged; `onApply` still reports the text as `serial` because
 * that is the field it fills on a job work unit, and renaming it would touch
 * both call sites for no gain.
 */
export default function KamdhenuImageAnnotator({
  file,
  initialSerial = '',
  onCancel,
  onApply,
  title = 'Before picture',
  fieldLabel = 'Serial Number',
  placeholder = 'e.g. SN-1024',
  markerPlaceholder = 'Serial…',
  placeHint = 'Tap the photo where the serial number is.',
  missingError = 'Enter the serial number.',
}) {
  const isMobile = useKerpIsMobile();
  const inputRef = useRef(null);
  const frameRef = useRef(null);
  const dragging = useRef(false);

  const [src, setSrc] = useState('');
  const [current, setCurrent] = useState(file);
  const [serial, setSerial] = useState(initialSerial);
  const [point, setPoint] = useState(initialSerial ? DEFAULT_POINT : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Object URLs are revoked on replace/unmount — a long session on a phone
  // otherwise holds every photo the user cycled through in memory.
  useEffect(() => {
    if (!current) return undefined;
    const url = URL.createObjectURL(current);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [current]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const pointFromEvent = (e) => {
    const box = frameRef.current?.getBoundingClientRect();
    if (!box) return null;
    // Clamp so a drag past the edge parks the marker on the border rather than
    // off the image, where it would be clipped away at export.
    return {
      x: Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)),
      y: Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)),
    };
  };

  const placeMarker = (e) => {
    if (dragging.current) return;
    const p = pointFromEvent(e);
    if (p) setPoint(p);
  };

  const startDrag = (e) => {
    e.stopPropagation();
    e.preventDefault();
    dragging.current = true;
    const move = (ev) => {
      const p = pointFromEvent(ev);
      if (p) setPoint(p);
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      // Cleared on the next frame so the click that ends the drag doesn't also
      // register as a "place the marker somewhere else" tap.
      requestAnimationFrame(() => {
        dragging.current = false;
      });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
  };

  /** Retake / Replace take the same route as the picker that opened this
   *  editor — the Capacitor camera inside the app, a file input on the web —
   *  so "Retake" really does open the camera rather than whatever chooser the
   *  WebView decides on. See `kamdhenuCapture.js`. */
  const openPicker = async (useCamera) => {
    if (!isNativeApp()) {
      openFileInput(inputRef.current, useCamera);
      return;
    }
    try {
      const file = await nativePhoto(useCamera);
      if (file) useImage(file);
    } catch (err) {
      if (isCancel(err)) return;
      openFileInput(inputRef.current, useCamera);
    }
  };

  const useImage = (picked) => {
    if (picked.type && !picked.type.startsWith('image/')) {
      setError('Please choose an image file');
      return;
    }
    setError('');
    setCurrent(picked);
    setPoint(null); // the old position means nothing on a different photo
  };

  const replaceImage = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (picked) useImage(picked);
  };

  /** Redraws the photo at its natural resolution with the marker on top and
   *  hands back a new File — the caller uploads this, not the original. */
  const apply = async () => {
    if (!serial.trim()) {
      setError(missingError);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const img = new Image();
      img.src = src;
      await img.decode();

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);

      if (point) {
        const w = canvas.width;
        // Everything scales off the image width so a 12MP photo and a small
        // one get a marker of the same *relative* size.
        const font = Math.max(18, Math.round(w * 0.032));
        const r = Math.max(8, Math.round(w * 0.011));
        const padX = Math.round(font * 0.6);
        const padY = Math.round(font * 0.42);
        const cx = point.x * canvas.width;
        const cy = point.y * canvas.height;

        ctx.font = `700 ${font}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textBaseline = 'middle';
        const text = serial.trim();
        const textW = ctx.measureText(text).width;
        const boxW = textW + padX * 2;
        const boxH = font + padY * 2;

        // Flip the label to the other side / above when it would run off the
        // edge, so a marker dropped near a corner stays readable.
        let bx = cx + r * 2;
        if (bx + boxW > canvas.width) bx = cx - r * 2 - boxW;
        let by = cy - boxH / 2;
        if (by < 0) by = 0;
        if (by + boxH > canvas.height) by = canvas.height - boxH;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        const rad = Math.round(boxH * 0.28);
        ctx.beginPath();
        ctx.moveTo(bx + rad, by);
        ctx.arcTo(bx + boxW, by, bx + boxW, by + boxH, rad);
        ctx.arcTo(bx + boxW, by + boxH, bx, by + boxH, rad);
        ctx.arcTo(bx, by + boxH, bx, by, rad);
        ctx.arcTo(bx, by, bx + boxW, by, rad);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, bx + padX, by + boxH / 2);

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#f97316';
        ctx.fill();
        ctx.lineWidth = Math.max(2, Math.round(r * 0.45));
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Could not process the picture');
      const name = (current.name || 'before').replace(/\.[^.]+$/, '') + '.jpg';
      onApply({ file: new File([blob], name, { type: 'image/jpeg' }), serial: serial.trim() });
    } catch (err) {
      setError(err.message || 'Could not process the picture');
      setBusy(false);
    }
  };

  return createPortal(
    <div className="kerp-annot" role="dialog" aria-label={`Label the ${title.toLowerCase()}`}>
      <header className="kerp-annot__head">
        <button type="button" className="kerp-hdr-btn" onClick={onCancel} disabled={busy} aria-label="Cancel">
          <CloseIcon size={18} />
        </button>
        <h2 className="kerp-annot__title">{title}</h2>
      </header>

      <div className="kerp-annot__stage">
        <div className="kerp-annot__frame" ref={frameRef} onClick={placeMarker}>
          {src && <img src={src} alt={title} className="kerp-annot__img" draggable={false} />}

          {point && (
            <div
              className="kerp-annot__marker"
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
              onPointerDown={startDrag}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="kerp-annot__dot" />
              <span className="kerp-annot__label">
                {serial.trim() || markerPlaceholder}
                <button
                  type="button"
                  className="kerp-annot__del"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPoint(null);
                  }}
                  aria-label="Remove marker"
                >
                  <TrashIcon size={12} />
                </button>
              </span>
            </div>
          )}
        </div>

        <p className="kerp-annot__hint">
          {point
            ? 'Drag the marker to move it, or tap the photo to place it elsewhere.'
            : placeHint}
        </p>
      </div>

      <div className="kerp-annot__foot">
        {error && <div className="alert alert--error">{error}</div>}

        <div className="field">
          <label className="field__label">{fieldLabel} *</label>
          <input
            className="input"
            value={serial}
            onChange={(e) => {
              setSerial(e.target.value);
              // Typing a serial with nowhere to put it is a dead end — drop the
              // marker in the middle so it's visible and can be dragged.
              if (!point && e.target.value.trim()) setPoint(DEFAULT_POINT);
            }}
            placeholder={placeholder}
          />
        </div>

        <div className="kerp-annot__actions">
          {isMobile ? (
            <>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => openPicker(true)} disabled={busy}>
                <CameraIcon size={15} /> Retake
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => openPicker(false)} disabled={busy}>
                <ImageIcon size={15} /> Replace
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => openPicker(false)} disabled={busy}>
              <ImageIcon size={15} /> Replace image
            </button>
          )}
          <button type="button" className="btn" onClick={apply} disabled={busy}>
            {busy ? <span className="spinner" /> : 'Use this picture'}
          </button>
        </div>
      </div>

      <input ref={inputRef} type="file" accept="image/*" hidden onChange={replaceImage} />
    </div>,
    document.body
  );
}
