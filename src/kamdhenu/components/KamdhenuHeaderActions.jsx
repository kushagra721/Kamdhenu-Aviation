import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SearchIcon, FilterIcon, CloseIcon, TrashIcon } from '../../components/icons.jsx';

/**
 * Mobile header actions — search, filter and delete.
 *
 * Rendered into the layout's `#kerp-header-actions` slot with a portal so a
 * list page can publish icons into the shared header without the layout
 * needing to know the page exists.
 *
 * **THE CALLER MUST GATE THIS ON MOBILE** — `KamdhenuListPage` does, with
 * `{isMobile && <KamdhenuHeaderActions …/>}`. This component does NOT check
 * the breakpoint itself, and `.kerp-hdr-btn` is only styled inside the
 * max-width:900px block, so a page that renders it unguarded puts UNSTYLED
 * default buttons in the desktop header. That is not hypothetical: it shipped
 * exactly once, from a page that trusted an earlier version of this comment
 * claiming the component rendered nothing on desktop.
 *
 * Every prop is optional — a page with no filters simply omits `onOpenFilters`
 * and gets only the icons it asked for.
 *
 * DELETE IS HERE, not in the card list, because the desktop action row is
 * hidden below 900px and the FAB is already spoken for by Add. Without it a
 * phone could tick rows and then have no way to act on them — which is exactly
 * what shipped: a selection bar offering only "Clear selection".
 */
export default function KamdhenuHeaderActions({
  search,
  onSearchChange,
  searchPlaceholder = 'Search…',
  onOpenFilters,
  filterCount = 0,
  onDelete,
  deleteCount = 0,
  deleteDisabled = false,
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

      {/* Badged with the selection count so the icon states what it will act
          on — with nothing ticked it clears the master, which is the one
          outcome that must never be a surprise. The confirm dialog names the
          target either way. */}
      {onDelete && (
        <button
          type="button"
          className="kerp-hdr-btn kerp-hdr-btn--danger"
          onClick={onDelete}
          disabled={deleteDisabled}
          aria-label={deleteCount ? `Delete ${deleteCount} selected` : 'Delete all'}
        >
          <TrashIcon size={18} />
          {deleteCount > 0 && <span className="kerp-hdr-btn__dot">{deleteCount}</span>}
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
