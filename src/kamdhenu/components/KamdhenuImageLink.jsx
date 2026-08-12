/**
 * Makes a picture openable at full size in a new tab.
 *
 * The image itself is the affordance — a thumbnail you can see beats a "View"
 * link you have to click to find out what is behind it — so this wraps the
 * `<img>` rather than sitting beside it.
 *
 * ---------------------------------------------------------------------------
 * TWO THINGS HERE ARE LOAD-BEARING.
 *
 * 1. **`stopPropagation`.** Most of these thumbnails sit in rows that navigate
 *    on click (Materials and Equipment open their detail page). Without it, one
 *    tap both opens the tab AND leaves the page underneath — the user comes
 *    back from the image to somewhere they did not ask to be. `KamdhenuThumb`
 *    had exactly that bug before it was folded into this.
 *
 * 2. **The anchor is `display: contents`.** These images live inside flex rows
 *    (`.kerp-face-cell`, `.kerp-mon__who`) and carry their own sizing rules. A
 *    normal wrapper would become the flex item instead of the image, and every
 *    one of those rules would silently stop applying. `display: contents` means
 *    the anchor contributes no box at all, so the image stays exactly the
 *    element the existing CSS is written against and nothing needed restyling.
 * ---------------------------------------------------------------------------
 *
 * `fallback` renders in place of everything when there is no picture, so a
 * caller keeps its own empty state rather than this inventing one.
 */
export default function KamdhenuImageLink({ url, className, alt = '', title = 'Open full size', fallback = null }) {
  if (!url) return fallback;

  return (
    <a
      className="kerp-imglink"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      onClick={(e) => e.stopPropagation()}
    >
      <img className={className} src={url} alt={alt} loading="lazy" decoding="async" />
    </a>
  );
}
