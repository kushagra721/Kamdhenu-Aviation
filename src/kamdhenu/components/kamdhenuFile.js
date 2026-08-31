/**
 * Is this stored file an image we can show a thumbnail of?
 *
 * ⚠️ THE FOLDER SEGMENT IS THE AUTHORITY, NOT THE EXTENSION. `upload.service.js`
 * classifies every upload server-side from its MIME type and names the blob
 * `<kind>/<uuid><ext>`, so a URL containing `/image/` has already been judged an
 * image by the thing that received it. Sniffing the extension second-guesses
 * that, and gets it wrong for anything the list happens to miss — an uppercase
 * `.JPG`, a `.heif`, a URL carrying a SAS query string.
 *
 * The extension check stays as a fallback for a URL that did not come from our
 * own uploader.
 */
export const isImageUrl = (url) => {
  const s = String(url || '');
  if (!s) return false;
  if (/\/image\//i.test(s)) return true;
  return /\.(png|jpe?g|gif|webp|bmp|heic|heif|avif|svg)(\?|$)/i.test(s);
};

/**
 * A label for a stored file.
 *
 * The blob is stored under a UUID, so the URL's own tail tells the user nothing
 * — hence the real name is persisted (`documentsMeta` for member documents,
 * `fileName` for a permit) and passed in. "Document" is the fallback for a file
 * uploaded before that was recorded.
 */
export const fileLabel = (url, fileName) => fileName || 'Document';
