import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { CameraIcon } from '../../components/icons.jsx';

/**
 * ============================================================================
 *  WEB CAMERA CAPTURE — a live webcam, not a file dialog
 * ============================================================================
 *
 * WHY THIS EXISTS. A hidden `<input type="file" capture>` does not restrict
 * anything on a desktop browser: `capture` is a HINT that mobile browsers
 * honour and desktop ones ignore outright, so "Take photo" would open the
 * ordinary file browser and any saved JPEG would sail through.
 *
 * For face enrolment that is not a cosmetic difference. A face registered from
 * a stored photograph is a face nobody watched being captured — precisely the
 * attack the whole recognition flow exists to stop, and it would be committed
 * to the member's record permanently. So on the web the camera has to be a
 * real camera: `getUserMedia`, a live preview, and a frame grabbed from it.
 *
 * WHAT THIS IS NOT. It is not proof of liveness — someone can still hold a
 * printed photo up to the webcam. Defeating that needs active liveness
 * detection (blink, turn, depth), which is a different feature. This closes the
 * trivial hole (silently uploading any file), not the determined one.
 */
export default function KamdhenuCameraModal({
  title = 'Take photo',
  /** 'front' | 'rear' — mapped to a `facingMode` constraint. A laptop has one
   *  camera and ignores it; a phone browser honours it. */
  facing = 'front',
  /** Called with a File. The caller closes the modal. */
  onCapture,
  onClose,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  /**
   * Releasing the stream is not tidy-up, it is the feature working correctly:
   * every track left running keeps the webcam light on after the dialog has
   * gone, which reads to the user as being recorded.
   */
  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('This browser cannot open a camera. Use the mobile app to register a face.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing === 'front' ? 'user' : 'environment' },
          audio: false,
        });
        // The dialog can close while the permission prompt is still up; without
        // this the stream is created after unmount and never released.
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setReady(true);
      } catch (err) {
        if (cancelled) return;
        // Each of these is a different thing for the user to do, so they must
        // not collapse into one "camera error".
        const name = err?.name || '';
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access was blocked. Allow camera access for this site in your browser, then try again.'
            : name === 'NotFoundError' || name === 'DevicesNotFoundError'
              ? 'No camera was found on this device. Use the mobile app to register a face.'
              : name === 'NotReadableError'
                ? 'The camera is already in use by another application. Close it and try again.'
                : 'The camera could not be started. Use the mobile app to register a face.'
        );
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [facing, stop]);

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    setBusy(true);
    try {
      // Captured at the sensor's own resolution rather than the CSS size — the
      // face model crops from this, and a preview-sized frame throws away the
      // detail it needs.
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) {
        setError('The photo could not be captured. Try again.');
        setBusy(false);
        return;
      }
      stop(); // release before handing back, so the light goes out immediately
      onCapture(new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' }));
    } catch {
      setError('The photo could not be captured. Try again.');
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <div className="kerp-webcam">
        {error ? (
          <div className="alert alert--error">{error}</div>
        ) : (
          <>
            {/* `playsInline` keeps iOS Safari from taking the video fullscreen,
                which would hide the capture button. Mirrored for the front
                lens only — a selfie preview that moves the wrong way is
                disorienting, but mirroring a rear shot of someone else is. */}
            <video
              ref={videoRef}
              className={`kerp-webcam__video${facing === 'front' ? ' kerp-webcam__video--mirror' : ''}`}
              autoPlay
              playsInline
              muted
            />
            {!ready && <p className="kerp-webcam__hint">Starting the camera…</p>}
          </>
        )}

        <div className="kerp-webcam__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
            Cancel
          </button>
          {!error && (
            <button type="button" className="btn btn--sm" disabled={!ready || busy} onClick={capture}>
              {busy ? <span className="spinner" /> : <><CameraIcon size={15} /> Capture</>}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
