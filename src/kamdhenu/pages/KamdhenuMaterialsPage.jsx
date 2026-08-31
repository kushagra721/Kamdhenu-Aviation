import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuFormModal from '../components/KamdhenuFormModal.jsx';
import KamdhenuThumb from '../components/KamdhenuThumb.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtQty } from '../components/kamdhenuFormat.js';
import Modal from '../../components/Modal.jsx';
import KamdhenuImportWizard from '../components/KamdhenuImportWizard.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import { EditIcon, TrashIcon } from '../../components/icons.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';

/** The spreadsheet columns an import understands. `aliases` cover the wordings
 *  a hand-edited file is likely to use instead of ours. */
const IMPORT_SPEC = [
  { key: 'materialName', label: 'Material Name', example: 'Cement OPC 53', aliases: ['name', 'material'] },
  { key: 'materialCode', label: 'Material Code', example: 'MAT-001', aliases: ['code', 'sku'] },
  { key: 'categoryName', label: 'Category', example: 'Cement', aliases: ['category name', 'group'] },
];

const EXPORT_COLUMNS = [
  { key: 'materialName', label: 'Name' },
  { key: 'materialCode', label: 'Code' },
  { key: 'categoryName', label: 'Category', value: (r) => r.categoryName || '' },
  { key: 'imageUrl', label: 'Image URL', value: (r) => r.imageUrl || '' },
];

const EMPTY_FORM = {
  materialName: '',
  materialCode: '',
  categoryId: '',
};

export default function KamdhenuMaterialsPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filterParams = {
    categoryId: categoryFilter || undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const activeFilterCount = [categoryFilter, from, to].filter(Boolean).length;
  // Is the list actually narrowed right now? Decides whether "Delete all
  // (results only)" is a distinct action or just "Delete all" in disguise.
  const hasNarrowing = Boolean(q) || activeFilterCount > 0;

  const clearFilters = () => {
    setCategoryFilter('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const [categories, setCategories] = useState([]);

  const [modal, setModal] = useState(null); // null | { material? }
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Inline "+ new category" inside the Add/Edit modal.
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categorySaving, setCategorySaving] = useState(false);

  // Category management modal (kept for the desktop shortcut; the Category
  // Master tab below is the primary surface).
  const [manageOpen, setManageOpen] = useState(false);
  const [categoryDeleting, setCategoryDeleting] = useState(null);
  const [categoryDeleteBusy, setCategoryDeleteBusy] = useState(false);

  // 'materials' | 'categories' — Category Master is a tab on this page rather
  // than its own route, because a category only means anything in relation to
  // the materials filed under it.
  const [tab, setTab] = useState('materials');

  // Bulk selection + import.
  const [selected, setSelected] = useState(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [bulkTarget, setBulkTarget] = useState(null); // 'selected' | 'all'
  const [bulkBusy, setBulkBusy] = useState(false);
  // A refused delete is shown as a dialog, not a toast — the reason IS the
  // message, and a toast that scrolls away leaves the user thinking it worked.
  const [failure, setFailure] = useState(null); // { title, message, items }

  // Category add/edit form (the tab's own).
  const [catModal, setCatModal] = useState(null); // null | { category? }
  const [catName, setCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadCategories = async () => {
    try {
      const res = await kamdhenuApi.categories.list();
      setCategories(res.categories || []);
    } catch (err) {
      toast.error(err.message || 'Could not load categories');
    }
  };


  // Holds the in-flight list request so a newer one can cancel it: the
  // pages fire a request per (debounced) keystroke, and without this a slow
  // earlier reply can land last and overwrite the newer results.
  const abortRef = useRef(null);
  const load = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const res = await kamdhenuApi.materials.list({ page, q, ...filterParams }, { signal: controller.signal });
      setRows(res.materials || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not load materials');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, categoryFilter, from, to]);

  useEffect(() => {
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAdd = () => {
    setImageUrl('');
    setForm(EMPTY_FORM);
    setFormError('');
    setShowNewCategory(false);
    setNewCategoryName('');
    setModal({});
  };

  const openEdit = (material) => {
    setImageUrl(material.imageUrl || '');
    setForm({
      materialName: material.materialName || '',
      materialCode: material.materialCode || '',
      categoryId: material.categoryId || '',
    });
    setFormError('');
    setShowNewCategory(false);
    setNewCategoryName('');
    setModal({ material });
  };

  const submit = async () => {
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        ...form,
        categoryId: form.categoryId || null,
        imageUrl,
      };
      if (modal.material) {
        await kamdhenuApi.materials.update(modal.material.id, payload);
        toast.success('Material updated');
      } else {
        await kamdhenuApi.materials.create(payload);
        toast.success('Material created');
      }
      setModal(null);
      load();
    } catch (err) {
      setFormError(err.message || 'Could not save the material');
    } finally {
      setSaving(false);
    }
  };

  const createCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) return;
    setCategorySaving(true);
    try {
      const res = await kamdhenuApi.categories.create({ name });
      toast.success('Category created');
      setNewCategoryName('');
      setShowNewCategory(false);
      await loadCategories();
      if (res.category?.id) setForm((f) => ({ ...f, categoryId: res.category.id }));
    } catch (err) {
      toast.error(err.message || 'Could not create the category');
    } finally {
      setCategorySaving(false);
    }
  };

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.materials.remove(deleting.id);
      toast.success('Material deleted');
      setDeleting(null);
      load();
    } catch (err) {
      setDeleting(null);
      setFailure({
        title: 'Material not deleted',
        message: err.message || 'Could not delete the material.',
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const confirmCategoryDelete = async () => {
    setCategoryDeleteBusy(true);
    try {
      await kamdhenuApi.categories.remove(categoryDeleting.id);
      toast.success('Category deleted');
      setCategoryDeleting(null);
      loadCategories();
      load(); // category names on material rows may have changed
    } catch (err) {
      toast.error(err.message || 'Could not delete the category');
    } finally {
      setCategoryDeleteBusy(false);
    }
  };

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const filters = (
    <>
      <div className="field">
        <label className="field__label">Category</label>
        {/* The leading empty-value entry is what clears the filter again. */}
        <KamdhenuSelect
          value={categoryFilter}
          onChange={(v) => { setCategoryFilter(v); setPage(1); }}
          options={[{ value: '', label: 'All categories' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          placeholder="All categories"
        />
      </div>
      <div className="field">
        <label className="field__label">Created From</label>
        <input className="input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
      </div>
      <div className="field">
        <label className="field__label">Created To</label>
        <input className="input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </div>
    </>
  );


  // --- Bulk actions -------------------------------------------------------

  /** Selection is cleared after any list-changing action: keeping ids that may
   *  no longer exist makes the next bulk action silently target nothing. */
  const runBulkDelete = async () => {
    setBulkBusy(true);
    try {
      const payload =
        bulkTarget === 'all'
          ? { all: true }
          : bulkTarget === 'results'
            ? { filters: { q: q || undefined, ...filterParams } }
            : { ids: [...selected] };
      const res = await kamdhenuApi.materials.bulkDelete(payload);
      setSelected(new Set());
      setBulkTarget(null);
      setPage(1);
      load();
      if (res.blocked > 0) {
        // Partly refused. Toasting this as a success (which it used to do) is
        // how "Deleted 0. 3 kept." flashed green and was read as "done".
        setFailure({
          title: 'Some rows were kept',
          message: `${res.deleted} deleted. ${res.blocked} could not be removed because they are used on vouchers or job works.`,
          items: res.blockedNames || [],
          tone: 'warning',
        });
      } else {
        toast.success(res.message || 'Deleted');
      }
    } catch (err) {
      setBulkTarget(null);
      setFailure({ title: 'Nothing was deleted', message: err.message || 'Could not delete.' });
    } finally {
      setBulkBusy(false);
    }
  };

  /** One batch of the import. The wizard slices the file and calls this per
   *  batch so it can show progress; the server reports per-row outcomes. */
  const importBatch = (batch, batchSize) =>
    kamdhenuApi.materials.importRows({ rows: batch, batchSize });

  /** Duplicate codes are caught here (within the file) and again by the unique
   *  constraint at import (against rows already stored) — the two catch
   *  different things and both are needed. */
  const validateMaterialRow = (row, _i, seen) => {
    if (!row.materialName) return 'Material name is required';
    if (!row.materialCode) return 'Material code is required';
    const code = String(row.materialCode).toLowerCase();
    if (seen.has(code)) return `Duplicate code "${row.materialCode}" earlier in this file`;
    seen.add(code);
    return null;
  };

  // --- Category master ----------------------------------------------------

  const openCatAdd = () => {
    setCatName('');
    setCatError('');
    setCatModal({});
  };

  const openCatEdit = (category) => {
    setCatName(category.name);
    setCatError('');
    setCatModal({ category });
  };

  const saveCategory = async () => {
    const name = catName.trim();
    if (!name) {
      setCatError('Category name is required');
      return;
    }
    setCatBusy(true);
    setCatError('');
    try {
      if (catModal?.category) await kamdhenuApi.categories.update(catModal.category.id, { name });
      else await kamdhenuApi.categories.create({ name });
      toast.success(catModal?.category ? 'Category updated' : 'Category added');
      setCatModal(null);
      loadCategories();
      // A rename changes what the materials table shows in its Category column.
      if (catModal?.category) load();
    } catch (err) {
      setCatError(err.message || 'Could not save the category');
    } finally {
      setCatBusy(false);
    }
  };

  const categoryColumns = [
    { key: 'name', label: 'Category', render: (c) => <span className="task-table__name">{c.name}</span> },
    { key: 'materialCount', label: 'Materials', render: (c) => fmtQty(c.materialCount ?? 0) },
  ];

  const columns = [
    {
      key: 'imageUrl',
      label: 'Image',
      render: (r) =>
        r.imageUrl ? (
          <KamdhenuThumb url={r.imageUrl} alt={r.materialName} />
        ) : (
          <span className="muted">—</span>
        ),
    },
    {
      key: 'materialName',
      label: 'Name',
      render: (r) => <span className="task-table__name">{r.materialName}</span>,
    },
    { key: 'materialCode', label: 'Code' },
    { key: 'categoryName', label: 'Category', render: (r) => r.categoryName || '—' },
  ];

  return (
    <KamdhenuListPage
      title="Material Master"
      subtitle="Materials, codes, categories and minimum stock levels."
      create={
        tab === 'materials'
          ? { label: 'Add Material', onClick: openAdd }
          : { label: 'Add Category', onClick: openCatAdd }
      }
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search materials…"
      count={tab === 'materials' ? total : categories.length}
      // Only the Materials tab pages; Category Master renders its whole list.
      // Passing the shared page state on both would show the Materials tab's
      // "Page 2 of 5" above an unpaginated category list.
      pagination={tab === 'materials' ? { page, totalPages, onPageChange: setPage } : undefined}
      countLabel={tab === 'materials' ? 'Materials' : 'Categories'}
      filters={tab === 'materials' ? filters : undefined}
      filterCount={tab === 'materials' ? activeFilterCount : 0}
      onClearFilters={clearFilters}
      exportConfig={
        tab === 'materials'
          ? {
              filename: 'materials',
              title: 'Material Master',
              columns: EXPORT_COLUMNS,
              fetchRows: async () =>
                (await kamdhenuApi.materials.listAll({ q, ...filterParams })).materials || [],
            }
          : undefined
      }
      importAction={tab === 'materials' ? { onClick: () => setImportOpen(true) } : undefined}
      deleteAction={
        tab === 'materials'
          ? {
              label: 'Delete',
              count: selected.size,
              disabled: !total && !selected.size,
              // Each option states the count it would remove: the three differ
              // only in scope, and none of them can be undone.
              items: [
                {
                  label: 'Delete selected',
                  hint: selected.size || null,
                  disabled: !selected.size,
                  danger: true,
                  onClick: () => setBulkTarget('selected'),
                },
                {
                  // Everything the current search/filters match — resolved on
                  // the server from the same query the list ran, so it is not
                  // limited to the page on screen.
                  //
                  // Disabled with nothing filtered: the result set is then the
                  // whole table, making this identical to "Delete all" but
                  // without saying so. Offering both is how a mis-click becomes
                  // a mass delete the user thought they had scoped.
                  label: 'Delete all (Results only)',
                  hint: total ?? null,
                  disabled: !total || !hasNarrowing,
                  danger: true,
                  onClick: () => setBulkTarget('results'),
                },
                {
                  label: 'Delete all',
                  disabled: !total,
                  danger: true,
                  onClick: () => setBulkTarget('all'),
                },
              ],
              // Mobile has no menu — the header's trash icon keeps the old
              // single-scope behaviour.
              onMobileClick: () => setBulkTarget(selected.size ? 'selected' : 'all'),
            }
          : undefined
      }
    >
      {/* Category Master rides as a tab rather than a separate route — same
          `.groups-tabbar`/`.tab` markup the rest of the product uses. */}
      <div className="groups-tabbar">
        <button
          className={`tab ${tab === 'materials' ? 'tab--active' : ''}`}
          onClick={() => setTab('materials')}
        >
          Materials <span className="tab__count">{total ?? 0}</span>
        </button>
        <button
          className={`tab ${tab === 'categories' ? 'tab--active' : ''}`}
          onClick={() => setTab('categories')}
        >
          Category Master <span className="tab__count">{categories.length}</span>
        </button>
      </div>

      {/* Only rendered when something is selected, so the table is not
          permanently topped by a disabled toolbar. */}
      {tab === 'materials' && selected.size > 0 && (
        <div className="kerp-bulkbar">
          <span className="kerp-bulkbar__count">{selected.size} selected</span>
          {/* Delete lives in the toolbar above; this bar exists to make the
              selection visible and clearable, not to duplicate the action. */}
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setSelected(new Set())}>
            Clear selection
          </button>
        </div>
      )}

      {tab === 'categories' && (
        <KamdhenuDataTable
          onRowClick={openCatEdit}
          columns={categoryColumns}
          rows={categories}
          loading={false}
          page={1}
          emptyText="No categories yet — add the first one."
        />
      )}

      {tab === 'materials' && (
      <KamdhenuDataTable
        // With the row's action icons gone, the row itself opens the record —
        // this modal is the detail view; materials have no detail route.
        // The row opens the DETAIL PAGE now. The edit modal remains, but
        // only for creating a new record from the Add button.
        onRowClick={(row) => navigate(`/kamdhenu/materials/${row.id}`)}
        columns={columns}
        rows={rows}
        loading={loading}
        selectedIds={selected}
        onSelectionChange={setSelected}
        page={page}
        emptyText="No materials yet — add the first one."
      />
      )}

      {/* Import + bulk delete + the category form. All portal-level dialogs, so
          they live outside the tab switch and stay mounted across it. */}
      <KamdhenuImportWizard
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Materials"
        spec={IMPORT_SPEC}
        validateRow={validateMaterialRow}
        onImportBatch={importBatch}
        templateFileName="materials-import-template.xlsx"
        templateNote={
          categories.length
            ? `Category must match one of: ${categories.map((c) => c.name).join(', ')}`
            : 'Download a pre-filled Excel template with the expected columns.'
        }
        onDone={() => {
          setPage(1);
          load();
          loadCategories();
        }}
      />

      <KamdhenuResultDialog
        open={!!failure}
        title={failure?.title}
        message={failure?.message}
        items={failure?.items}
        tone={failure?.tone}
        onClose={() => setFailure(null)}
      />

      <KamdhenuConfirmDialog
        open={!!bulkTarget}
        title={
          bulkTarget === 'all'
            ? 'Delete every material?'
            : bulkTarget === 'results'
              ? `Delete all ${total ?? 0} matching material(s)?`
              : `Delete ${selected.size} material(s)?`
        }
        message={
          bulkTarget === 'all'
            ? 'Every material in the master will be removed, including any hidden by your current filters. Anything still referenced by a voucher or job work is kept and reported.'
            : bulkTarget === 'results'
              ? 'Every material matching your current search and filters will be removed. Anything still referenced by a voucher or job work is kept and reported.'
              : 'The selected materials will be removed. Anything still referenced by a voucher or job work is kept and reported.'
        }
        confirmLabel="Delete"
        danger
        busy={bulkBusy}
        onClose={() => setBulkTarget(null)}
        onConfirm={runBulkDelete}
      />

      <KamdhenuFormModal
        onDelete={
          catModal?.category
            ? () => {
                setCategoryDeleting(catModal.category);
                setCatModal(null);
              }
            : undefined
        }
        title={catModal?.category ? 'Edit Category' : 'Add Category'}
        open={!!catModal}
        onClose={() => setCatModal(null)}
        onSubmit={saveCategory}
        submitting={catBusy}
        error={catError}
        submitLabel={catModal?.category ? 'Save changes' : 'Create category'}
      >
        <div className="field">
          <label className="field__label">Category name</label>
          <input
            className="input"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            autoFocus
          />
        </div>
      </KamdhenuFormModal>

      <KamdhenuFormModal
        onDelete={
          modal?.material
            ? () => {
                setDeleting(modal.material);
                setModal(null);
              }
            : undefined
        }
        title={modal?.material ? 'Edit Material' : 'Add Material'}
        open={!!modal}
        onClose={() => setModal(null)}
        onSubmit={submit}
        submitting={saving}
        error={formError}
        submitLabel={modal?.material ? 'Save changes' : 'Create material'}
      >
        <div className="field">
          <label className="field__label">Material name</label>
          <input className="input" value={form.materialName} onChange={setField('materialName')} autoFocus />
        </div>
        <div className="field">
          <label className="field__label">Material code</label>
          <input className="input" value={form.materialCode} onChange={setField('materialCode')} />
        </div>
        <div className="field">
          <label className="field__label">Category</label>
          {/* "No category" is a real choice here, not just a placeholder — a
              material may legitimately have none, and it must stay pickable. */}
          <KamdhenuSelect
            value={form.categoryId}
            onChange={(v) => setForm((f) => ({ ...f, categoryId: v }))}
            options={[
              { value: '', label: '— No category —' },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ]}
            placeholder="— No category —"
          />
          {showNewCategory ? (
            <div className="kerp-inline-add">
              <input
                className="input"
                placeholder="New category name"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
              />
              <button
                type="button"
                className="btn btn--sm"
                disabled={categorySaving || !newCategoryName.trim()}
                onClick={createCategory}
              >
                {categorySaving ? <span className="spinner" /> : 'Add'}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setShowNewCategory(false)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="link-btn" onClick={() => setShowNewCategory(true)}>
              + New category
            </button>
          )}
        </div>
        <div className="field">
          <label className="field__label">Material image</label>
          {imageUrl ? (
            <KamdhenuThumb url={imageUrl} alt="Material" onRemove={() => setImageUrl('')} />
          ) : (
            <KamdhenuImagePicker
              onPick={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.type && !file.type.startsWith('image/')) return;
                setUploadingImage(true);
                try {
                  const res = await kamdhenuApi.upload([file]);
                  setImageUrl(res.files?.[0]?.url || '');
                } catch (err) {
                  setFormError(err.message || 'Could not upload the image');
                } finally {
                  setUploadingImage(false);
                }
              }}
              disabled={uploadingImage}
              busy={uploadingImage}
            />
          )}
        </div>
      </KamdhenuFormModal>

      {manageOpen && (
        <Modal title="Material Categories" onClose={() => setManageOpen(false)}>
          {categories.length === 0 ? (
            <div className="panel__empty">No categories yet.</div>
          ) : (
            <ul className="kerp-cat-list">
              {categories.map((c) => (
                <li key={c.id} className="kerp-cat-list__item">
                  <span className="kerp-cat-list__name">{c.name}</span>
                  <span className="tag">{c.materialCount} materials</span>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    title="Delete category"
                    onClick={() => setCategoryDeleting(c)}
                  >
                    <TrashIcon size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      <KamdhenuConfirmDialog
        open={!!deleting}
        title="Delete material"
        message={`Delete "${deleting?.materialName}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />

      <KamdhenuConfirmDialog
        open={!!categoryDeleting}
        title="Delete category"
        message={`Delete category "${categoryDeleting?.name}"?`}
        confirmLabel="Delete"
        danger
        busy={categoryDeleteBusy}
        onConfirm={confirmCategoryDelete}
        onClose={() => setCategoryDeleting(null)}
      />
    </KamdhenuListPage>
  );
}
