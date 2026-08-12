import KamdhenuImageLink from './KamdhenuImageLink.jsx';

/**
 * Small picture cell used wherever a before/after image is shown in a table.
 *
 * The opening-in-a-new-tab part now lives in `KamdhenuImageLink`, shared with
 * every other list that shows a picture — including the one detail that was
 * missing here: a click used to open the tab AND trigger the row's own
 * navigation, so coming back from the image landed somewhere else.
 *
 * `onRemove` (optional) adds a remove control — used on Mark As Done, where a
 * picture is staged before submitting. Read-only callers simply omit it.
 */
export default function KamdhenuThumb({ url, alt = 'Picture', onRemove }) {
  if (!url) return <span className="muted">—</span>;

  return (
    <span className="kerp-thumb">
      <KamdhenuImageLink url={url} className="kerp-thumb__img" alt={alt} />
      {onRemove && (
        <button
          type="button"
          className="kerp-thumb__remove"
          // Same reason as the link's: this sits in a row that may navigate.
          onClick={(e) => { e.stopPropagation(); onRemove(e); }}
          aria-label="Remove picture"
        >
          ✕
        </button>
      )}
    </span>
  );
}
