/**
 * Taking a photo — camera or gallery — for every Kamdhenu screen that uploads
 * one. Used by `KamdhenuImagePicker` (the Camera / Gallery buttons) and by
 * `KamdhenuImageAnnotator` (its Retake / Replace buttons), so a photo is picked
 * the same way wherever the user is standing.
 *
 * **Inside the Android app this goes through `@capacitor/camera`, not a file
 * input.** That is what makes "Camera" request the CAMERA runtime permission and
 * open the camera app: a WebView file input hands off to whatever chooser the
 * system decides on, which on some builds is the gallery with no camera entry at
 * all. On the web there is no such plugin and no need for one — `openFileInput`
 * drives a hidden `<input type="file">`, with `capture="environment"` for the
 * camera and without it for the gallery.
 *
 * The plugin is imported dynamically, so the web bundle never carries it.
 */

/** Native capture. Returns a File, or null when the user backed out. */
export async function nativePhoto(useCamera) {
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
  const photo = await Camera.getPhoto({
    quality: 85,
    allowEditing: false,
    // Uri, not Base64: the WebView can fetch it straight into a Blob, which
    // avoids holding a multi-megabyte base64 string of a phone camera shot in
    // JS memory alongside the Blob it would be converted to anyway.
    resultType: CameraResultType.Uri,
    // Camera => the camera app (and the permission prompt on first use).
    // Photos => the gallery/photo picker. `Prompt` would put the OS chooser
    // sheet back, which is exactly what the two buttons exist to replace.
    source: useCamera ? CameraSource.Camera : CameraSource.Photos,
  });
  if (!photo?.webPath) return null;
  const blob = await fetch(photo.webPath).then((r) => r.blob());
  const ext = photo.format || 'jpeg';
  return new File([blob], `photo-${Date.now()}.${ext}`, { type: blob.type || `image/${ext}` });
}

/** A cancel is a normal outcome, not a failure — it must not surface an error. */
export const isCancel = (err) => /cancel|no image|no photo/i.test(err?.message || '');

/**
 * Web fallback: point the caller's hidden input at camera or gallery and open
 * it. `accept`/`capture` are set **imperatively on the DOM node right before
 * `.click()`** — routing them through React state would push the click into a
 * later tick, and a file dialog only opens inside the user gesture that asked
 * for it.
 */
export function openFileInput(el, useCamera) {
  if (!el) return;
  if (useCamera) el.setAttribute('capture', 'environment');
  else el.removeAttribute('capture');
  // Always `image/*`, never a narrow jpeg/png list: Android cameras and some
  // galleries report vendor mime types a narrow list filters out, and a
  // restrictive `accept` makes some chooser sheets drop the Camera option
  // entirely. The caller validates the file's real type, and so does the server.
  el.accept = 'image/*';
  el.click();
}
