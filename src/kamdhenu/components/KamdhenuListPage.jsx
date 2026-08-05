import { useState } from 'react';
import { useKerpIsMobile } from './KamdhenuDataTable.jsx';
import KamdhenuHeaderActions from './KamdhenuHeaderActions.jsx';
import KamdhenuFilterDrawer from './KamdhenuFilterDrawer.jsx';
import KamdhenuExportButtons from './KamdhenuExportButtons.jsx';
import KamdhenuFab from './KamdhenuFab.jsx';
import { PlusIcon, FilterIcon } from '../../components/icons.jsx';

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
  count, // total matching records, from the server's pagination block
  countLabel = 'Records',
  beforeFilters, // e.g. stat cards that sit between the heading and the filters
  afterFilters, // e.g. an alert banner that belongs under the filters
  children, // the table itself
}) {
  const isMobile = useKerpIsMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <div className="page">
      {/* On mobile the heading text is hidden by the shared page CSS and the
          create button is replaced by the FAB — which left this row present but
          empty, still holding its margin. That was the blank strip at the top
          of every list. Skip the row entirely unless something in it is
          actually visible (Stock's Export buttons are, so it keeps its head). */}
      {(!isMobile || headExtra) && (
        <div className="page__head page__head--row">
          <div className="page__head-text">
            <h1 className="page__title">{title}</h1>
            {subtitle && <p className="page__subtitle">{subtitle}</p>}
          </div>
          {headExtra}
          {create && (
            <button type="button" className="btn btn--sm hide-on-mobile" onClick={create.onClick}>
              {create.Icon ? <create.Icon size={15} /> : <PlusIcon size={15} />} {create.label}
            </button>
          )}
        </div>
      )}

      {/* On mobile the page heading is hidden (the bottom bar already says where
          you are), which left a blank strip at the top of every list. It now
          carries the record count instead — the one piece of information the
          hidden heading was not already duplicating. */}
      {count != null && (
        <div className="kerp-count">
          <strong>{count.toLocaleString()}</strong> {count === 1 ? countLabel.replace(/s$/, '') : countLabel}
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
          />
          {create && (
            <KamdhenuFab onClick={create.onClick} label={create.label} Icon={create.Icon} />
          )}
        </>
      )}

      {beforeFilters}

      {/* Filters button + export, above the table on every breakpoint. The
          button is hidden on mobile, where the shared header already carries a
          filter icon — two entry points to the same drawer on a 360px screen is
          just clutter. Export stays visible on both. */}
      {(filters || exportConfig) && (
        <div className="kerp-list-toolbar">
          {filters && (
            <button
              type="button"
              className="btn btn--ghost btn--sm hide-on-mobile"
              onClick={() => setFiltersOpen(true)}
            >
              <FilterIcon size={15} /> Filters
              {filterCount > 0 && <span className="kerp-filter-btn__count">{filterCount}</span>}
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
