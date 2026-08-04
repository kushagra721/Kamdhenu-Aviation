import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SearchIcon, FilterIcon, CloseIcon } from '../../components/icons.jsx';

/**
 * Mobile header actions — a search icon that expands into a full-width input,
 * and a filter icon that opens the page's drawer.
 *
 * Rendered into the layout's `#kerp-header-actions` slot with a portal so a
 * list page can publish icons into the shared header without the layout
 * needing to know the page exists. Mobile only: on desktop the pages keep
 * their inline search box and filter bar, so this renders nothing.
 *
 * Both props are optional — a page with no filters simply omits `onOpenFilters`
 * and gets only the search icon.
 */
export default function KamdhenuHeaderActions({
  search,
  onSearchChange,
  searchPlaceholder = 'Search…',
  onOpenFilters,
  filterCount = 0,
}) {
  const [host, setHost] = useState(null);
  const [open, setOpen] = useState(false);

  // The slot lives in the layout, which mounts before any page, but the node
  // only exists after that first paint — hence an effect rather than a ref.
  useEffect(() => {
    setHost(document.getElementById('kerp-header-actions'));
  }, []);

  if (!host) return null;

  return createPortal(
    <>
      {onSearchChange && (
        <button
          type="button"
          className="kerp-hdr-btn"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close search' : 'Search'}
          aria-expanded={open}
        >
          {open ? <CloseIcon size={18} /> : <SearchIcon size={18} />}
        </button>
      )}

      {onOpenFilters && (
        <button type="button" className="kerp-hdr-btn" onClick={onOpenFilters} aria-label="Filters">
          <FilterIcon size={18} />
          {filterCount > 0 && <span className="kerp-hdr-btn__dot">{filterCount}</span>}
        </button>
      )}

      {/* The expanded field drops below the header as its own row rather than
          squeezing into it — at 360px an inline field leaves no room for the
          identity block. */}
      {open && onSearchChange && (
        <div className="kerp-hdr-search">
          <SearchIcon size={16} />
          <input
            className="kerp-hdr-search__input"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            autoFocus
          />
          {search && (
            <button type="button" className="kerp-hdr-btn" onClick={() => onSearchChange('')} aria-label="Clear">
              <CloseIcon size={16} />
            </button>
          )}
        </div>
      )}
    </>,
    host
  );
}
