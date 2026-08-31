import { useState } from 'react';
// The SHELL breakpoint (900), not the content one (720): every rule that hides
// `.kerp-actions`, `.kerp-listbar__search` and `.kerp-list-toolbar`, and every
// rule that styles `.kerp-hdr-btn`, is written at 900. Keyed off 720 this row
// vanished on tablets with nothing taking its place.
import { useKerpIsShellMobile } from './KamdhenuDataTable.jsx';
import KamdhenuHeaderActions from './KamdhenuHeaderActions.jsx';
import KamdhenuFilterDrawer from './KamdhenuFilterDrawer.jsx';
import KamdhenuExportButtons from './KamdhenuExportButtons.jsx';
import KamdhenuMenuButton from './KamdhenuMenuButton.jsx';
import KamdhenuFab from './KamdhenuFab.jsx';
import {
  PlusIcon,
  FilterIcon,
  UploadIcon,
  TrashIcon,
  SearchIcon,
  // There is no ChevronLeftIcon in the set; "previous" is the same glyph
  // rotated (`.kerp-pager__btn--prev`), which keeps the pair visually identical
  // rather than pairing a chevron with a differently-weighted arrow.
  ChevronRightIcon,
} from '../../components/icons.jsx';

/**
 * The chrome every list page in the portal wears: heading, a create action,
 * search, filters and export.
 *
 * **Filters live in the right-hand drawer on every breakpoint**, opened by a
 * Filters button (desktop) or the shared header's filter icon (mobile). They
 * used to sit in an inline bar on desktop, which meant a page's filter fields
 * had to work in two different layouts and the wide pages pushed their table
 * below the fold before a single row was visible. One vertical layout, one
 * place to look.
 *
 * `filters` is rendered **once**. The pages used to inline the same fields
 * twice — once for the drawer, once for the desktop bar — which is two copies
 * of every filter to keep in step.
 *
 * The page keeps owning its filter *state* and its data fetching: this
 * component holds nothing but the drawer's open/closed flag.
 */
export default function KamdhenuListPage({
  title,
  subtitle,
  create, // { label, onClick, Icon? } — omit on a read-only list
  search,
  onSearchChange,
  searchPlaceholder = 'Search…',
  filters, // JSX: the filter fields, or nothing
  filterCount = 0,
  onClearFilters,
  /** { filename, title, columns, rows?, fetchRows? } — see KamdhenuExportButtons.
   *  Paginated pages must pass `fetchRows` so the file covers every matching
   *  record, not just the page on screen. */
  exportConfig,
  headExtra, // anything else that belongs beside the title
  /** Import / Delete, rendered into the same top-right row as Add, Export and
   *  Filter. Passed as descriptors rather than JSX so the shell controls the
   *  order — a page handing over its own buttons would put them wherever it
   *  liked and the row would drift page to page. */
  importAction, // { onClick, label? }
  /** Either a single action (`{ onClick }`) or a menu of scopes
   *  (`{ items: [...] }`) — Delete selected / Delete all (results only) /
   *  Delete all. The three differ only in scope and the wrong one cannot be
   *  undone, so each carries the count it would act on. */
  deleteAction, // { onClick?, items?, label?, disabled?, count? }
  count, // total matching records, from the server's pagination block
  countLabel = 'Records',
  /**
   * What to say when `count` is 1.
   *
   * Without it the label is singularised by stripping a trailing "s", which is
   * right for "Records"/"Job Works" and wrong for anything that merely happens
   * to end in one — "in progress" became "in progres". Pass this whenever the
   * plural is not the singular plus an s.
   */
  countSingular = null,
  /**
   * `{ page, totalPages, onPageChange }` — the pager, which now sits on the
   * meta row ABOVE the table rather than in the table's own footer.
   *
   * It moved up here because the count and the pager are one thought ("25
   * records, page 1 of 2") and they were split across the page: the count above
   * the table, the pager below twenty rows of it. `KamdhenuDataTable` no longer
   * renders a footer at all, so a paginated page MUST pass this or its later
   * pages become unreachable.
   */
  pagination,
  beforeFilters, // e.g. stat cards that sit between the heading and the filters
  afterFilters, // e.g. an alert banner that belongs under the filters
  children, // the table itself
}) {
  const isMobile = useKerpIsShellMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const hasToolbar = Boolean(create || importAction || deleteAction || exportConfig || filters);
  const { page: curPage, totalPages = 1, onPageChange } = pagination || {};
  const showPager = Boolean(onPageChange && totalPages > 1);

  return (
    <div className="page">
      {/* THE VISIBLE HEADING IS GONE — the topbar already names the page, and
          printing "Sites / Construction sites." again directly beneath it cost
          roughly a hundred vertical pixels on every list to say nothing new.

          It survives as a screen-reader-only <h1>, because removing it outright
          would leave these pages with no heading at all in the accessibility
          tree; a sighted user's topbar is not something a screen reader
          associates with the content region. */}
      <h1 className="kerp-sr-only">{title}</h1>

      {/* ROW 1 — search on the left, every action on the right.
          Search used to live inside the table's own toolbar, one row further
          down and left-aligned under an empty heading block. */}
      {(!isMobile || headExtra) && (
        <div className="kerp-listbar">
          {onSearchChange && !isMobile && (
            <div className="kerp-listbar__search">
              <SearchIcon size={15} />
              <input
                className="input kerp-listbar__input"
                type="search"
                value={search || ''}
                placeholder={searchPlaceholder}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
          )}
          {headExtra}
          {/* ONE row for every action on the page — Add, Import, Export, Delete,
              Filter — at the top right. They used to be scattered across three
              places (create beside the title, Import/Delete in `headExtra`,
              Filter and Export in a strip below the count), which meant the eye
              had to hunt for the control it wanted. */}
          {hasToolbar && (
            <div className="kerp-actions hide-on-mobile">
              {create && (
                <button type="button" className="btn btn--sm" onClick={create.onClick}>
                  {create.Icon ? <create.Icon size={15} /> : <PlusIcon size={15} />} {create.label}
                </button>
              )}
              {importAction && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={importAction.onClick}>
                  <UploadIcon size={15} /> {importAction.label || 'Import'}
                </button>
              )}
              {exportConfig && <KamdhenuExportButtons {...exportConfig} compact />}
              {deleteAction &&
                (deleteAction.items ? (
                  <KamdhenuMenuButton
                    label={deleteAction.label || 'Delete'}
                    Icon={TrashIcon}
                    items={deleteAction.items}
                    disabled={deleteAction.disabled}
                    className="kerp-actions__danger"
                  />
                ) : (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm kerp-actions__danger"
                    onClick={deleteAction.onClick}
                    disabled={deleteAction.disabled}
                  >
                    <TrashIcon size={15} /> {deleteAction.label || 'Delete'}
                  </button>
                ))}
              {filters && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFiltersOpen(true)}>
                  <FilterIcon size={15} /> Filter
                  {filterCount > 0 && <span className="kerp-filter-btn__count">{filterCount}</span>}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ROW 2 — how many records on the left, which page on the right.
          One line, and it reads as one sentence. The pager used to sit in the
          table's footer, so on a full page you had to scroll past twenty rows
          to reach the control that would give you the next twenty. */}
      {(count != null || showPager) && (
        <div className="kerp-listmeta">
          {count != null ? (
            <div className="kerp-count">
              <strong>{count.toLocaleString()}</strong>{' '}
              {count === 1 ? countSingular ?? countLabel.replace(/s$/, '') : countLabel}
            </div>
          ) : (
            <span />
          )}

          {showPager && (
            <div className="kerp-pager">
              <button
                type="button"
                className="icon-btn kerp-pager__btn kerp-pager__btn--prev"
                disabled={curPage <= 1}
                onClick={() => onPageChange(curPage - 1)}
                aria-label="Previous page"
              >
                <ChevronRightIcon size={16} />
              </button>
              <span className="kerp-pager__label">
                Page {curPage} of {totalPages}
              </span>
              <button
                type="button"
                className="icon-btn kerp-pager__btn"
                disabled={curPage >= totalPages}
                onClick={() => onPageChange(curPage + 1)}
                aria-label="Next page"
              >
                <ChevronRightIcon size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {isMobile && (
        <>
          <KamdhenuHeaderActions
            search={search}
            onSearchChange={onSearchChange}
            searchPlaceholder={searchPlaceholder}
            onOpenFilters={filters ? () => setFiltersOpen(true) : undefined}
            filterCount={filterCount}
            onDelete={deleteAction?.onClick || deleteAction?.onMobileClick}
            deleteCount={deleteAction?.count || 0}
            deleteDisabled={deleteAction?.disabled}
          />
          {create && (
            <KamdhenuFab onClick={create.onClick} label={create.label} Icon={create.Icon} />
          )}
        </>
      )}

      {beforeFilters}

      {/* Mobile keeps Import and Export below the head: the shared header
          carries search, filters and delete as icons, and the desktop action
          row is hidden here — so without this strip there would be no way to
          import or export from a phone at all. Delete is the one that goes to
          the header instead, because it acts on the ticked rows and belongs
          beside the other row-level controls. */}
      {isMobile && (exportConfig || importAction) && (
        <div className="kerp-list-toolbar">
          {importAction && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={importAction.onClick}>
              <UploadIcon size={15} /> {importAction.label || 'Import'}
            </button>
          )}
          {exportConfig && <KamdhenuExportButtons {...exportConfig} />}
        </div>
      )}

      {filters && (
        <KamdhenuFilterDrawer
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          onClear={onClearFilters}
        >
          <div className="kerp-filter-bar">{filters}</div>
        </KamdhenuFilterDrawer>
      )}

      {afterFilters}

      {children}
    </div>
  );
}
