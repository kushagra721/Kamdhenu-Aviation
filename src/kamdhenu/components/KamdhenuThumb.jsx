/**
 * Small picture cell used wherever a before/after image is shown in a table.
 *
 * The image itself is the affordance: a thumbnail you can actually see beats a
 * "View" link you have to click to find out what's behind it. Clicking opens
 * the full-size image in a new tab.
 *
 * `onRemove` (optional) adds a remove control — used on Mark As Done, where a
 * picture is staged before submitting. Read-only callers simply omit it.
 */
export default function KamdhenuThumb({ url, alt = 'Picture', onRemove }) {
  if (!url) return <span className="muted">—</span>;

  return (
    <span className="kerp-thumb">
      <a href={url} target="_blank" rel="noopener noreferrer" title="Open full size">
        <img className="kerp-thumb__img" src={url} alt={alt} loading="lazy" decoding="async" />
      </a>
      {onRemove && (
        <button type="button" className="kerp-thumb__remove" onClick={onRemove} aria-label="Remove picture">
          ✕
        </button>
      )}
    </span>
  );
}
