import { useState } from 'react';
import { useKerpIsMobile } from './KamdhenuDataTable.jsx';
import KamdhenuHeaderActions from './KamdhenuHeaderActions.jsx';
import KamdhenuFilterDrawer from './KamdhenuFilterDrawer.jsx';
import KamdhenuFab from './KamdhenuFab.jsx';
import { PlusIcon } from '../../components/icons.jsx';

/**
 * The chrome every list page in the portal wears: heading, a create action,
 * search, and filters — laid out one way on desktop and another on mobile.
 *
 * - **Desktop** is exactly what it always was: heading with a Create button on
 *   the right, and the filter controls inline above the table.
 * - **Mobile** moves search and filters into the shared header (as icons, via
 *   `KamdhenuHeaderActions`), the filters into a right-hand drawer, and Create
 *   into a floating button at the bottom right.
 *
 * `filters` is rendered **once** and merely placed differently by breakpoint.
 * The pages used to inline the same fields twice — once for the drawer, once
 * for the desktop bar — which is two copies of every filter to keep in step.
 * Pass the fields once; this decides where they live.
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
  headExtra, // anything else that belongs beside the title (e.g. Export buttons)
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

      {filters &&
        (isMobile ? (
          <KamdhenuFilterDrawer
            open={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            onClear={onClearFilters}
          >
            <div className="kerp-filter-bar">{filters}</div>
          </KamdhenuFilterDrawer>
        ) : (
          <div className="kerp-filter-bar">{filters}</div>
        ))}

      {afterFilters}

      {children}
    </div>
  );
}
