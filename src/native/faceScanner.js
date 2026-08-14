/**
 * ============================================================================
 *  FACE SCANNER — the bridge to the Android face model
 * ============================================================================
 *
 * Produces the **128-float embedding** that identifies a face. The server never
 * computes one: it stores what is registered and compares a fresh one against
 * it by distance. So this is the only place the vector comes from, and it is
 * deliberately the only place that knows how.
 *
 * WHERE THE IMPLEMENTATION LIVES: the native side, registered on
 * `window.KamdhenuFace` by the Android layer (ML Kit face detection to find and
 * crop the face, then the embedding model over the crop). This module is the
 * contract between the React app and that code, so the pages never reach for a
 * plugin directly and the whole thing can be swapped without touching them.
 *
 * The expected native shape — either is accepted:
 *
 *     window.KamdhenuFace.scan(base64Jpeg) -> Promise<number[]>       // bare
 *     window.KamdhenuFace.scan(base64Jpeg) -> Promise<{ extra: [[…]] }> // wrapped
 *
 * The server normalises both, so the native side may return whatever its
 * library already emits rather than reshaping it.
 */

import { registerPlugin } from '@capacitor/core';
import { isNativeApp } from '../utils/native.js';

/**
 * The native plugin (android/.../FaceScannerPlugin.java). `registerPlugin`
 * only creates a proxy — it never throws on the web, where calling it does.
 * `window.KamdhenuFace` is still honoured first so a different host app can
 * supply its own implementation without touching this file.
 */
const FaceScanner = registerPlugin('FaceScanner');

/** Turns a File into the bare base64 the native bridge expects — no data-URL
 *  prefix, since Android's Base64.decode chokes on it. */
const toBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The captured photo could not be read'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  });

/** Is a face scanner reachable — the bundled Android plugin, or a host-supplied
 *  `window.KamdhenuFace`? On the web neither exists. */
export const faceScannerAvailable = () =>
  (typeof window !== 'undefined' && typeof window.KamdhenuFace?.scan === 'function') || isNativeApp();

/**
 * Scans a captured photo and returns its face embedding.
 *
 * Throws a message meant for the user rather than returning null: every caller
 * treats a failed scan as "we cannot proceed", and a silent null would let a
 * registration through with no descriptor — a member who looks enrolled but can
 * never verify.
 */
export const scanFace = async (file) => {
  if (!file) throw new Error('No photo was captured');
  if (!faceScannerAvailable()) {
    /*
     * TWO DIFFERENT FAILURES, and telling a user "use the mobile app" while
     * they are standing in the mobile app is worse than saying nothing. On the
     * web the answer is genuinely "use the app"; inside the app it means this
     * build shipped without the native face module, which is an install to fix,
     * not something the user can do differently.
     */
    throw new Error(
      isNativeApp()
        ? 'This app build does not include the face scanner yet. Update to a build with face recognition enabled, or ask a supervisor to mark attendance for you.'
        : 'Face scanning is only available in the Kamdhenu Aviation mobile app. Please use the app to register or verify a face.'
    );
  }

  const base64 = await toBase64(file);
  let result;
  try {
    result = window.KamdhenuFace?.scan
      ? await window.KamdhenuFace.scan(base64)
      : (await FaceScanner.scan({ image: base64 })).descriptor;
  } catch (err) {
    // The native layer reports "no face found" / "more than one face" here;
    // its wording is better than anything this module could invent.
    throw new Error(err?.message || 'The face could not be scanned. Try again in better light.');
  }
  if (!result) throw new Error('No face was detected in that photo. Fill the frame with your face and try again.');
  return result;
};

/**
 * ============================================================================
 *  LIVE SCAN — the camera decides when, not the user
 * ============================================================================
 *
 * Opens the native scanner (FaceScanActivity): a preview that is already
 * watching, and that captures by itself the moment a face is properly framed.
 * Returns `{ descriptor, photo }` where `photo` is a base64 JPEG of the frame
 * that was actually scanned, or `null` when the user backed out.
 *
 * WHY THIS IS NOT THE OLD `scanFace(file)` FLOW. That one needed a photo first
 * — open the system camera, frame up, press the shutter, wait, then find out
 * whether it matched. Three deliberate actions to answer a question the camera
 * could have answered on its own. `scanFace` remains for ENROLMENT, where
 * choosing the picture that goes on file is the point.
 *
 * NATIVE ONLY, and it says so rather than failing obscurely: the embedding must
 * come from the same FaceNet model the enrolments were made with, and that
 * model is native. A browser-side detector would produce vectors comparable
 * with nothing already stored.
 */
export const liveScanFace = async ({ title = 'Mark Your Attendance', strict = false } = {}) => {
  if (!isNativeApp()) {
    throw new Error('Live face scanning is only available in the Kamdhenu Aviation mobile app.');
  }
  /*
   * `strict` is ENROLMENT. The scanner's alignment gate applies either way —
   * face centred in the oval, big enough, facing forward, eyes open, lit, held
   * still, and sharp — but registration tightens every limit and holds for
   * twice as long.
   *
   * The asymmetry is the point: a bad probe costs one retry, whereas a bad
   * ENROLMENT is stored as the worker's reference vector and quietly breaks
   * every punch they make from then on. That is the failure this whole gate was
   * added to answer, and it cannot be fixed later by loosening a threshold.
   */
  const result = await FaceScanner.liveScan({ title, strict });
  // A cancel is a normal outcome and must not read as a failure — the callers
  // check for null and simply stop, showing nothing.
  if (!result || result.cancelled) return null;
  if (!result.descriptor) throw new Error('The scan did not produce a face. Try again in better light.');
  return {
    descriptor: result.descriptor,
    descriptorMirrored: result.descriptorMirrored || null,
    photo: result.photo || null,
    /*
     * The scanner's OWN position fix, or null.
     *
     * It is taken natively because this page's `navigator.geolocation` request
     * cannot complete while the scanner covers the WebView — a backgrounded
     * WebView throttles its timers and cannot raise the permission prompt, so
     * every punch recorded "Location not available" with the permission granted
     * and GPS on. The activity that is actually in the foreground asks instead.
     */
    lat: Number.isFinite(result.lat) ? result.lat : null,
    lng: Number.isFinite(result.lng) ? result.lng : null,
  };
};

/**
 * The scanner hands back base64; every upload path here wants a File.
 *
 * Returns null for a missing photo rather than throwing. The photo is evidence
 * attached to the punch, not the punch itself — the descriptor is what marks
 * attendance — so a frame that failed to come back must not stop somebody
 * clocking in.
 */
export const base64ToFile = (base64, name = `scan-${Date.now()}.jpg`) => {
  if (!base64) return null;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], name, { type: 'image/jpeg' });
};
