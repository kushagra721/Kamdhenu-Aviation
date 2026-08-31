import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuImportWizard from '../components/KamdhenuImportWizard.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate, fmtQty } from '../components/kamdhenuFormat.js';
import { isSheetDate, groupByRef } from '../components/kamdhenuSheet.js';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';

/**
 * ONE COMPONENT FOR MATERIAL IN AND MATERIAL OUT.
 *
 * The two lists differ only in which date column a voucher carries, which API
 * it talks to and how its wording reads — so that is all `KINDS` holds, the
 * same split `KamdhenuVoucherViewPage` already makes for the detail screen.
 * They were two near-identical files before; adding import and bulk delete to
 * both would have meant maintaining that machinery twice, which is exactly how
 * one of them ends up being the copy that stops getting fixed.
 */
const KINDS = {
  IN: {
    title: 'Material IN',
    subtitle: "Inward material against a work order — each voucher adds to the work order site's stock.",
    createLabel: 'New IN Voucher',
    base: '/kamdhenu/material-in',
    dateKey: 'inDate',
    rowsKey: 'materialIns',
    api: () => kamdhenuApi.materialIn,
    exportFile: 'material-in',
    importTitle: 'Import Material IN Vouchers',
    templateFile: 'material-in-import-template.xlsx',
    emptyText: 'No material IN vouchers yet.',
    loadError: 'Could not load material IN vouchers',
    // Removing an IN voucher takes stock away, so the server keeps any whose
    // material has since been issued out and reports them back.
    bulkNote: 'Any voucher whose material has already been issued out is kept and reported.',
    noun: 'IN voucher',
  },
  OUT: {
    title: 'Material OUT',
    subtitle: "Outward material against a work order — each voucher reduces the site's stock.",
    createLabel: 'New OUT Voucher',
    base: '/kamdhenu/material-out',
    dateKey: 'outDate',
    rowsKey: 'materialOuts',
    api: () => kamdhenuApi.materialOut,
    exportFile: 'material-out',
    importTitle: 'Import Material OUT Vouchers',
    templateFile: 'material-out-import-template.xlsx',
    emptyText: 'No material OUT vouchers yet.',
    loadError: 'Could not load material OUT vouchers',
    // Removing an OUT voucher only puts stock back, so nothing can be refused.
    bulkNote: 'Stock issued by those vouchers is returned to the site.',
    noun: 'OUT voucher',
  },
};

/**
 * ONE ROW PER MATERIAL LINE.
 *
 * A voucher is a header plus N material lines, which a flat sheet cannot hold
 * directly — so the header repeats on every line and **Voucher Ref** says which
 * lines belong together. That ref lives only inside the file; the real KMI-/KMO-
 * number is minted by the server from the same counter the forms use, so
 * imported vouchers share one sequence with hand-entered ones. A blank ref means
 * the line is its own single-line voucher.
 *
 * There is deliberately NO Site column: the site comes from the work order,
 * exactly as it does on the form. Material may be given by name or by code.
 */
const importSpec = (dateLabel) => [
  { key: 'ref', label: 'Voucher Ref', example: 'V-1', aliases: ['ref', 'voucher', 'group', 'voucher no'] },
  {
    key: 'poNumber',
    label: 'Work Order No',
    example: 'KPO-0001',
    aliases: ['work order', 'wo no', 'wo', 'po', 'po number', 'work order no'],
  },
  // ISO in the template because Excel's own m/d/yy is ambiguous; the server
  // also accepts DD/MM/YYYY and refuses anything else rather than guessing.
  { key: 'date', label: dateLabel, example: '2026-08-01', aliases: ['date', 'voucher date'] },
  {
    key: 'materialName',
    label: 'Material',
    example: 'Cement',
    aliases: ['material', 'material name', 'material code', 'code', 'item'],
  },
  { key: 'quantity', label: 'Quantity', example: '100', aliases: ['qty', 'quantity'] },
  { key: 'remarks', label: 'Remarks', example: '', aliases: ['remark', 'note', 'notes'] },
];

export default function KamdhenuVoucherListPage({ kind = 'IN' }) {
  const cfg = KINDS[kind];
  const api = cfg.api();
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  // Bulk selection + import — mirrors the Equipment page exactly, so the same
  // gestures do the same thing on both.
  const [selected, setSelected] = useState(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [bulkTarget, setBulkTarget] = useState(null); // 'selected' | 'results' | 'all'
  const [bulkBusy, setBulkBusy] = useState(false);
  // A refused delete gets a dialog with the reason, not a toast — see
  // `KamdhenuResultDialog`.
  const [failure, setFailure] = useState(null);

  // Site / work order / date range — all already honoured server-side by the
  // list endpoint.
  const [sites, setSites] = useState([]);
  const [pos, setPos] = useState([]);
  const [siteId, setSiteId] = useState('');
  const [poId, setPoId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filterParams = {
    siteId: siteId || undefined,
    poId: poId || undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const activeFilterCount = [siteId, poId, from, to].filter(Boolean).length;
  // Is the list actually narrowed right now? Decides whether "Delete all
  // (results only)" is a distinct action or just "Delete all" in disguise.
  const hasNarrowing = Boolean(q) || activeFilterCount > 0;

  const clearFilters = () => {
    setSiteId('');
    setPoId('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  // Holds the in-flight list request so a newer one can cancel it: the page
  // fires a request per (debounced) keystroke, and without this a slow earlier
  // reply can land last and overwrite the newer results.
  const abortRef = useRef(null);
  const load = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const res = await api.list({ page, q, ...filterParams }, { signal: controller.signal });
      setRows(res[cfg.rowsKey] || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || cfg.loadError);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, page, q, siteId, poId, from, to]);

  // Switching between IN and OUT reuses this component, so anything held from
  // the other list has to go with it.
  useEffect(() => {
    setSelected(new Set());
    setPage(1);
  }, [kind]);

  const runBulkDelete = async () => {
    setBulkBusy(true);
    try {
      const payload =
        bulkTarget === 'all'
          ? { all: true }
          : bulkTarget === 'results'
            ? { filters: { q: q || undefined, ...filterParams } }
            : { ids: [...selected] };
      const res = await api.bulkDelete(payload);
      setSelected(new Set());
      setBulkTarget(null);
      setPage(1);
      load();
      if (res.blocked > 0) {
        setFailure({
          title: 'Some vouchers were kept',
          message: `${res.deleted} deleted. ${res.blocked} could not be removed because their material has already been issued out.`,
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

  /** Every line needs a work order, a material, a valid date and a quantity —
   *  the same four the server re-checks. Names are resolved server-side, so an
   *  unknown one fails at import rather than here. */
  const validateVoucherRow = (row) => {
    if (!String(row.poNumber || '').trim()) return 'Work Order No is required';
    if (!String(row.materialName || '').trim()) return 'Material is required';
    if (!isSheetDate(String(row.date || '').trim(), true)) {
      return 'Date is required, as YYYY-MM-DD or DD/MM/YYYY';
    }
    const qty = Number(String(row.quantity ?? '').trim());
    if (!Number.isFinite(qty) || qty <= 0) return 'Quantity must be a number greater than 0';
    return null;
  };

  /** The sheet has one Date column whichever voucher this is; the API field it
   *  becomes (`inDate` / `outDate`) is decided here rather than in the sheet. */
  const groupVoucherRows = (validRows) =>
    groupByRef(
      validRows.map((row) => ({ ...row, [cfg.dateKey]: row.date })),
      'ref'
    );

  const importBatch = (batch, batchSize) => api.importGroups({ groups: batch, batchSize });

  // Filter dropdown options, loaded once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [sRes, poRes] = await Promise.all([
          kamdhenuApi.sites.listAll(),
          kamdhenuApi.purchaseOrders.listAll(),
        ]);
        if (cancelled) return;
        setSites(sRes.sites || []);
        setPos(poRes.purchaseOrders || []);
      } catch {
        /* the dropdowns just stay empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filters = (
    <>
      <div className="field">
        <label className="field__label">Site</label>
        {/* The leading empty-value entry is what clears the filter again. */}
        <KamdhenuSelect
          value={siteId}
          onChange={(v) => { setSiteId(v); setPage(1); }}
          options={[{ value: '', label: 'All sites' }, ...sites.map((s) => ({ value: s.id, label: s.siteName }))]}
          placeholder="All sites"
        />
      </div>
      <div className="field">
        <label className="field__label">Work Order</label>
        <KamdhenuSelect
          value={poId}
          onChange={(v) => { setPoId(v); setPage(1); }}
          options={[
            { value: '', label: 'All work orders' },
            ...pos.map((p) => ({ value: p.id, label: `${p.poNumber} — ${p.siteName}` })),
          ]}
          placeholder="All work orders"
        />
      </div>
      <div className="field">
        <label className="field__label">From</label>
        <input className="input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
      </div>
      <div className="field">
        <label className="field__label">To</label>
        <input className="input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </div>
    </>
  );

  const exportColumns = [
    { key: 'voucherNumber', label: 'Voucher' },
    { key: cfg.dateKey, label: 'Date', value: (r) => fmtDate(r[cfg.dateKey]) },
    { key: 'poNumber', label: 'WO No', value: (r) => r.poNumber || '' },
    { key: 'siteName', label: 'Site' },
    { key: 'items', label: 'Items', value: (r) => (r.items || []).length },
    {
      key: 'totalQty',
      label: 'Total Qty',
      value: (r) => fmtQty((r.items || []).reduce((sum, it) => sum + Number(it.quantity || 0), 0)),
    },
  ];

  const columns = [
    {
      key: 'voucherNumber',
      label: 'Voucher',
      render: (r) => <span className="task-table__name">{r.voucherNumber}</span>,
    },
    { key: cfg.dateKey, label: 'Date', render: (r) => fmtDate(r[cfg.dateKey]) },
    { key: 'poNumber', label: 'WO No', render: (r) => r.poNumber || '—' },
    { key: 'siteName', label: 'Site' },
    { key: 'items', label: 'Items', render: (r) => (r.items || []).length },
  ];

  return (
    <KamdhenuListPage
      title={cfg.title}
      subtitle={cfg.subtitle}
      create={{ label: cfg.createLabel, onClick: () => navigate(`${cfg.base}/new`) }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search voucher number…"
      count={total}
      pagination={{ page, totalPages, onPageChange: setPage }}
      countLabel="Vouchers"
      filters={filters}
      filterCount={activeFilterCount}
      onClearFilters={clearFilters}
      exportConfig={{
        filename: cfg.exportFile,
        title: cfg.title,
        columns: exportColumns,
        fetchRows: async () => (await api.listAll({ q, ...filterParams }))[cfg.rowsKey] || [],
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
            // Inert with nothing narrowing the list: unfiltered, this resolves
            // to the same rows as "Delete all" while wearing a safer label.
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
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        selectedIds={selected}
        onSelectionChange={setSelected}
        emptyText={cfg.emptyText}
        // Actions live on the detail page on a phone; the card opens it on tap.
        mobileColumns={['voucherNumber', cfg.dateKey, 'siteName', 'poNumber']}
        onRowClick={(row) => navigate(`${cfg.base}/${row.id}`)}
      />

      <KamdhenuImportWizard
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={cfg.importTitle}
        spec={importSpec('Date')}
        validateRow={validateVoucherRow}
        groupRows={groupVoucherRows}
        onImportBatch={importBatch}
        templateFileName={cfg.templateFile}
        templateNote="Repeat the header on every line of a voucher and give those lines the same Voucher Ref. The site comes from the work order. Material may be its name or its code."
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
            ? `Delete every ${cfg.noun}?`
            : bulkTarget === 'results'
              ? `Delete all ${total ?? 0} matching vouchers?`
              : `Delete ${selected.size} ${cfg.noun}${selected.size === 1 ? '' : 's'}?`
        }
        message={
          bulkTarget === 'all'
            ? `Every ${cfg.noun} will be removed, including any hidden by your current filters, and the site stock they moved is reversed. ${cfg.bulkNote}`
            : bulkTarget === 'results'
              ? `Every ${cfg.noun} matching your current search and filters will be removed, and the site stock they moved is reversed. ${cfg.bulkNote}`
              : `The selected vouchers will be removed and the site stock they moved is reversed. ${cfg.bulkNote}`
        }
        confirmLabel="Delete"
        danger
        busy={bulkBusy}
        onClose={() => setBulkTarget(null)}
        onConfirm={runBulkDelete}
      />
    </KamdhenuListPage>
  );
}
