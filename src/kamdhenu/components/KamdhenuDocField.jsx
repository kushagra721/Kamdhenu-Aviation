import { useRef, useState } from 'react';
import { kamdhenuApi } from '../../api/client.js';
import { useKamdhenuToast } from './KamdhenuToast.jsx';
import KamdhenuImageLink from './KamdhenuImageLink.jsx';
import { isImageUrl } from './kamdhenuFile.js';
import KamdhenuDocFile from './KamdhenuDocFile.jsx';
import { UploadIcon, TrashIcon } from '../../components/icons.jsx';

/**
 * One stored document — pick a file, it uploads immediately, and the field then
 * holds the URL.
 *
 * UPLOADS ON SELECTION, NOT ON SAVE. The preview is then the REAL hosted file
 * rather than a local object URL that looks fine and proves nothing, and the
 * form only ever has to submit a string. The cost is an orphaned blob if the
 * form is abandoned; that is the cheaper mistake than saving a member whose
 * Aadhaar card 404s. Same trade the Jyoti coupon image field makes.
 *
 * IMAGES AND PDFs BOTH. An Aadhaar card is usually a photo and a PCC is usually
 * a PDF, so a field that took only one of them would push people into
 * screenshotting documents. `accept` is broad for the same reason the job-work
 * picker is: some Android cameras report a vendor mime type, and rejecting the
 * file somebody just chose is the worst possible failure here.
 */
const ACCEPT = 'image/*,application/pdf,.pdf,.doc,.docx';

export default function KamdhenuDocField({
  label,
  value,
  /**
   * `(url, meta)` — meta is `{ name, size }` from the file the user picked.
   *
   * The name has to come from HERE: the blob is stored under a UUID, so this is
   * the only moment the original name exists. Passed as a second argument so a
   * caller that does not care can ignore it.
   */
  onChange,
  /** `{ name, size }` for an already-stored file, so an edit form can show it. */
  meta = null,
  required = false,
  error = false,
  hint = null,
  disabled = false,
}) {
  const toast = useKamdhenuToast();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    // Reset so re-picking the SAME file after removing it still fires a change.
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const res = await kamdhenuApi.upload([file]);
      const uploaded = res.files?.[0];
      if (!uploaded?.url) throw new Error('Upload failed');
      // The server echoes the original name back; `file.size` is the browser's
      // own figure and needs no round trip.
      onChange(uploaded.url, { name: uploaded.fileName || file.name || null, size: file.size || null });
    } catch (err) {
      toast.error(err.message || `Could not upload the ${label.toLowerCase()}`);
    } finally {
      setBusy(false);
    }
  };

  // The error state lives on the DROP ZONE below, not on this wrapper: with
  // five of these side by side, a border on the outer box is hard to attribute
  // at a glance.
  return (
    <div className="field kerp-doc">
      <label className="field__label">
        {label}
        {required && ' *'}
      </label>

      {value ? (
        <div className="kerp-doc__have">
          {/* An image gets a thumbnail that opens full size; a PDF gets a named
              link, because there is nothing to recognise it by otherwise. */}
          {isImageUrl(value) ? (
            <KamdhenuImageLink url={value} alt={label} className="kerp-doc__thumb" />
          ) : (
            <KamdhenuDocFile url={value} fileName={meta?.name} fileSize={meta?.size} compact />
          )}
          <div className="kerp-doc__actions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => inputRef.current?.click()}
              disabled={busy || disabled}
            >
              {busy ? <span className="spinner" /> : 'Replace'}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Remove ${label}`}
              onClick={() => onChange('', null)}
              disabled={busy || disabled}
            >
              <TrashIcon size={16} />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={`kerp-doc__drop ${error ? 'kerp-doc__drop--error' : ''}`}
          onClick={() => inputRef.current?.click()}
          disabled={busy || disabled}
        >
          {busy ? <span className="spinner" /> : <UploadIcon size={18} />}
          <span>{busy ? 'Uploading…' : 'Upload image or PDF'}</span>
        </button>
      )}

      {hint && <span className="kerp-stock-hint">{hint}</span>}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        onChange={pick}
        style={{ display: 'none' }}
      />
    </div>
  );
}
