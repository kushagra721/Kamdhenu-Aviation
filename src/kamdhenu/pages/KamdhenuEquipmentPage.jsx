import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuImportWizard from '../components/KamdhenuImportWizard.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import KamdhenuFormModal from '../components/KamdhenuFormModal.jsx';
import KamdhenuThumb from '../components/KamdhenuThumb.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { EditIcon, TrashIcon } from '../../components/icons.jsx';

/** Equipment is just a work-type name, so the sheet is a single column. */
const IMPORT_SPEC = [
  { key: 'equipmentName', label: 'Equipment Name', example: 'Painting', aliases: ['name', 'work type', 'equipment'] },
];

const EXPORT_COLUMNS = [
  { key: 'equipmentName', label: 'Name' },
  { key: 'imageUrl', label: 'Image URL', value: (r) => r.imageUrl || '' },
  { key: 'createdAt', label: 'Created', value: (r) => fmtDate(r.createdAt) },
];

/** Equipment = a WORK TYPE (Shuttering, Plaster, Flooring, Painting…) that
 *  POs order quantities of and job works record done quantity against. */
export default function KamdhenuEquipmentPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  // Bulk selection + import — mirrors the Material Master page exactly, so the
  // two behave identically for the same gestures.
  const [selected, setSelected] = useState(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [bulkTarget, setBulkTarget] = useState(null); // 'selected' | 'all'
  const [bulkBusy, setBulkBusy] = useState(false);
  // Refused deletes get a dialog with the reason, not a toast — see
  // `KamdhenuResultDialog`.
  const [failure, setFailure] = useState(null);
  const [q, setQ] = useState('');

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filterParams = { from: from || undefined, to: to || undefined };
  const activeFilterCount = [from, to].filter(Boolean).length;
  // Is the list actually narrowed right now? Decides whether "Delete all
  // (results only)" is a distinct action or just "Delete all" in disguise.
  const hasNarrowing = Boolean(q) || activeFilterCount > 0;

  const clearFilters = () => {
    setFrom('');
    setTo('');
    setPage(1);
  };

  const [modal, setModal] = useState(null); // null | { equipment? }
  const [equipmentName, setEquipmentName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);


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
      const res = await kamdhenuApi.equipment.list({ page, q, ...filterParams }, { signal: controller.signal });
      setRows(res.equipment || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not load equipment');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, from, to]);

  const openAdd = () => {
    setImageUrl('');
    setEquipmentName('');
    setFormError('');
    setModal({});
  };

  const openEdit = (equipment) => {
    setImageUrl(equipment.imageUrl || '');
    setEquipmentName(equipment.equipmentName || '');
    setFormError('');
    setModal({ equipment });
  };

  const submit = async () => {
    setSaving(true);
    setFormError('');
    try {
      if (modal.equipment) {
        await kamdhenuApi.equipment.update(modal.equipment.id, { equipmentName, imageUrl });
        toast.success('Equipment updated');
      } else {
        await kamdhenuApi.equipment.create({ equipmentName, imageUrl });
        toast.success('Equipment created');
      }
      setModal(null);
      load();
    } catch (err) {
      setFormError(err.message || 'Could not save the equipment');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.equipment.remove(deleting.id);
      toast.success('Equipment deleted');
      setDeleting(null);
      load();
    } catch (err) {
      setDeleting(null);
      setFailure({
        title: 'Equipment not deleted',
        message: err.message || 'Could not delete the equipment.',
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const runBulkDelete = async () => {
    setBulkBusy(true);
    try {
      const payload =
        bulkTarget === 'all'
          ? { all: true }
          : bulkTarget === 'results'
            ? { filters: { q: q || undefined, ...filterParams } }
            : { ids: [...selected] };
      const res = await kamdhenuApi.equipment.bulkDelete(payload);
      setSelected(new Set());
      setBulkTarget(null);
      setPage(1);
      load();
      if (res.blocked > 0) {
        setFailure({
          title: 'Some rows were kept',
          message: `${res.deleted} deleted. ${res.blocked} could not be removed because they are used on work orders or job works.`,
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

  const importBatch = (batch, batchSize) =>
    kamdhenuApi.equipment.importRows({ rows: batch, batchSize });

  /** Equipment names are not unique in the schema, so a repeat is allowed — a
   *  blank name is the only rejection, since it could never be picked in a
   *  form and could not be found again to remove. */
  const validateEquipmentRow = (row) => (row.equipmentName ? null : 'Equipment name is required');

  const columns = [
    {
      key: 'imageUrl',
      label: 'Image',
      render: (r) =>
        r.imageUrl ? (
          <KamdhenuThumb url={r.imageUrl} alt={r.equipmentName} />
        ) : (
          <span className="muted">—</span>
        ),
    },
    {
      key: 'equipmentName',
      label: 'Name',
      render: (r) => <span className="task-table__name">{r.equipmentName}</span>,
    },
    { key: 'createdAt', label: 'Created', render: (r) => fmtDate(r.createdAt) },
  ];

  const filters = (
    <>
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

  return (
    <KamdhenuListPage
      title="Equipment"
      subtitle="Work types (Shuttering, Plaster, Flooring, Painting…) used on work orders."
      create={{ label: 'Add Equipment', onClick: openAdd }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search equipment…"
      count={total}
      pagination={{ page, totalPages, onPageChange: setPage }}
      countLabel="Equipment"
      filters={filters}
      filterCount={activeFilterCount}
      onClearFilters={clearFilters}
      exportConfig={{
        filename: 'equipment',
        title: 'Equipment',
        columns: EXPORT_COLUMNS,
        fetchRows: async () => (await kamdhenuApi.equipment.listAll({ q, ...filterParams })).equipment || [],
      }}
      importAction={{ onClick: () => setImportOpen(true) }}
      deleteAction={{
        label: 'Delete',
        count: selected.size,
        disabled: !total && !selected.size,
        items: [
          {
            label: 'Delete selected',
            hint: selected.size || null,
            disabled: !selected.size,
            danger: true,
            onClick: () => setBulkTarget('selected'),
          },
          {
            // Disabled with nothing filtered — see the note on the Materials
            // page: unfiltered, this is "Delete all" wearing a safer label.
            label: 'Delete all (Results only)',
            hint: total ?? null,
            disabled: !total || !hasNarrowing,
            danger: true,
            onClick: () => setBulkTarget('results'),
          },
          { label: 'Delete all', disabled: !total, danger: true, onClick: () => setBulkTarget('all') },
        ],
        onMobileClick: () => setBulkTarget(selected.size ? 'selected' : 'all'),
      }}
    >
      {selected.size > 0 && (
        <div className="kerp-bulkbar">
          <span className="kerp-bulkbar__count">{selected.size} selected</span>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setSelected(new Set())}>
            Clear selection
          </button>
        </div>
      )}

      <KamdhenuDataTable
        // With the row's action icons gone, the row itself opens the record.
        // This modal IS the detail view for these masters — there is no
        // detail route for them.
        // The row opens the DETAIL PAGE now. The edit modal remains, but
        // only for creating a new record from the Add button.
        onRowClick={(row) => navigate(`/kamdhenu/equipment/${row.id}`)}
        columns={columns}
        rows={rows}
        loading={loading}
        selectedIds={selected}
        onSelectionChange={setSelected}
        page={page}
        emptyText="No equipment yet — add the first one."
      />

      <KamdhenuImportWizard
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Equipment"
        spec={IMPORT_SPEC}
        validateRow={validateEquipmentRow}
        onImportBatch={importBatch}
        templateFileName="equipment-import-template.xlsx"
        onDone={() => {
          setPage(1);
          load();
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
            ? 'Delete every equipment?'
            : bulkTarget === 'results'
              ? `Delete all ${total ?? 0} matching equipment?`
              : `Delete ${selected.size} equipment?`
        }
        message={
          bulkTarget === 'all'
            ? 'Every work type will be removed, including any hidden by your current filters. Anything still used by a work order or job work is kept and reported.'
            : bulkTarget === 'results'
              ? 'Every work type matching your current search and filters will be removed. Anything still used by a work order or job work is kept and reported.'
              : 'The selected work types will be removed. Anything still used by a work order or job work is kept and reported.'
        }
        confirmLabel="Delete"
        danger
        busy={bulkBusy}
        onClose={() => setBulkTarget(null)}
        onConfirm={runBulkDelete}
      />

      <KamdhenuFormModal
        onDelete={modal?.equipment ? () => { setDeleting(modal.equipment); setModal(null); } : undefined}
        title={modal?.equipment ? 'Edit Equipment' : 'Add Equipment'}
        open={!!modal}
        onClose={() => setModal(null)}
        onSubmit={submit}
        submitting={saving}
        error={formError}
        submitLabel={modal?.equipment ? 'Save changes' : 'Create equipment'}
      >
        <div className="field">
          <label className="field__label">Equipment name</label>
          <input
            className="input"
            value={equipmentName}
            onChange={(e) => setEquipmentName(e.target.value)}
            placeholder="e.g. Shuttering"
            autoFocus
          />
        </div>
        <div className="field">
          <label className="field__label">Equipment image</label>
          {imageUrl ? (
            <KamdhenuThumb url={imageUrl} alt="Equipment" onRemove={() => setImageUrl('')} />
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

      <KamdhenuConfirmDialog
        open={!!deleting}
        title="Delete equipment"
        message={`Delete "${deleting?.equipmentName}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </KamdhenuListPage>
  );
}
