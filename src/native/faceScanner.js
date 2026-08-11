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
