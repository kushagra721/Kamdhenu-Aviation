import { useState } from 'react';
import { useKerpIsMobile } from './KamdhenuDataTable.jsx';
import KamdhenuHeaderActions from './KamdhenuHeaderActions.jsx';
import KamdhenuFilterDrawer from './KamdhenuFilterDrawer.jsx';
import KamdhenuExportButtons from './KamdhenuExportButtons.jsx';
import KamdhenuMenuButton from './KamdhenuMenuButton.jsx';
import KamdhenuFab from './KamdhenuFab.jsx';
import { PlusIcon, FilterIcon, UploadIcon, TrashIcon } from '../../components/icons.jsx';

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
  beforeFilters, // e.g. stat cards that sit between the heading and the filters
  afterFilters, // e.g. an alert banner that belongs under the filters
  children, // the table itself
}) {
  const isMobile = useKerpIsMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const hasToolbar = Boolean(create || importAction || deleteAction || exportConfig || filters);

  return (
    <div className="page">
      {/* On mobile the heading text is hidden by the shared page CSS and the
          create button is replaced by the FAB — which left this row present but
          empty, still holding its margin. That was the blank strip at the top
          of every list. Skip the row entirely unless something in it is
          actually visible (Stock's Export buttons are, so it keeps its head). */}
      {/* `hasToolbar` deliberately does NOT force this row on mobile: the action
          row is desktop-only (`.kerp-actions` is display:none there) and the
          heading text is hidden by the shared page CSS, so including it would
          render an empty row still holding its margin — the blank strip at the
          top of every list that this condition exists to prevent. */}
      {(!isMobile || headExtra) && (
        <div className="page__head page__head--row">
          <div className="page__head-text">
            <h1 className="page__title">{title}</h1>
            {subtitle && <p className="page__subtitle">{subtitle}</p>}
          </div>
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
