import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuFormModal from '../components/KamdhenuFormModal.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { EditIcon, TrashIcon } from '../../components/icons.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';

const EXPORT_COLUMNS = [
  { key: 'siteName', label: 'Site Name' },
  { key: 'clientName', label: 'Client Name', value: (r) => r.clientName || '' },
  { key: 'createdAt', label: 'Created', value: (r) => fmtDate(r.createdAt) },
];

export default function KamdhenuSitesPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  // Filters. The client list is gathered from the sites themselves rather than
  // a lookup endpoint — clientName is free text on the site row, so the values
  // actually in use are the only meaningful options.
  const [clients, setClients] = useState([]);
  const [clientFilter, setClientFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const filterParams = { clientName: clientFilter || undefined, from: from || undefined, to: to || undefined };
  const activeFilterCount = [clientFilter, from, to].filter(Boolean).length;
  const clearFilters = () => {
    setClientFilter('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const [modal, setModal] = useState(null); // null | { site? }
  const [siteName, setSiteName] = useState('');
  const [clientName, setClientName] = useState('');
  // Held as STRINGS, not numbers: '' is the "no location" the API accepts, and
  // a number state would turn a half-typed "-" or "28." into NaN as it is being
  // entered. They are parsed once, at submit.
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleting, setDeleting] = useState(null); // site row
  const [deleteBusy, setDeleteBusy] = useState(false);
  // Refused deletes get a dialog with the reason — see `KamdhenuResultDialog`.
  const [failure, setFailure] = useState(null);

  // Debounced server-side search.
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
      const res = await kamdhenuApi.sites.list({ page, q, ...filterParams }, { signal: controller.signal });
      setRows(res.sites || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not load sites');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, clientFilter, from, to]);

  // Distinct clients for the filter dropdown, loaded once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await kamdhenuApi.sites.listAll();
        if (cancelled) return;
        setClients([...new Set((res.sites || []).map((x) => x.clientName).filter(Boolean))].sort());
      } catch {
        /* the dropdown just stays empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openAdd = () => {
    setSiteName('');
    setClientName('');
    setLatitude('');
    setLongitude('');
    setFormError('');
    setModal({});
  };

  const openEdit = (site) => {
    setSiteName(site.siteName || '');
    setClientName(site.clientName || '');
    // `?? ''` rather than `|| ''` — a longitude of exactly 0 is a real place
    // (the prime meridian) and `||` would blank it on every edit.
    setLatitude(site.latitude ?? '');
    setLongitude(site.longitude ?? '');
    setFormError('');
    setModal({ site });
  };

  const submit = async () => {
    setSaving(true);
    setFormError('');
    try {
      /*
       * BOTH COORDINATES OR NEITHER. Half a pair is not a location: the server
       * would store the one that was filled in while reporting the site as not
       * geofenced — a row that disagrees with itself. Refusing here says so
       * while the user is still looking at the two boxes.
       */
      const lat = String(latitude).trim();
      const lng = String(longitude).trim();
      if (!!lat !== !!lng) {
        setFormError('Enter both latitude and longitude, or leave both blank.');
        setSaving(false);
        return;
      }
      // '' is SENT, not omitted: it is what clears a location, and skipping it
      // would make a site geofenced by mistake impossible to un-geofence.
      const payload = { siteName, clientName, latitude: lat, longitude: lng };
      if (modal.site) {
        await kamdhenuApi.sites.update(modal.site.id, payload);
        toast.success('Site updated');
      } else {
        await kamdhenuApi.sites.create(payload);
        toast.success('Site created');
      }
      setModal(null);
      load();
    } catch (err) {
      setFormError(err.message || 'Could not save the site');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.sites.remove(deleting.id);
      toast.success('Site deleted');
      setDeleting(null);
      load();
    } catch (err) {
      // A refused delete is a DIALOG, not a toast: the user asked for
      // something, it did not happen, and the reason is the whole message.
      // A toast states it once and vanishes. Same treatment as Equipment.
      setDeleting(null);
      setFailure({
        title: 'Site not deleted',
        message: err.message || 'Could not delete the site.',
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const columns = [
    { key: 'siteName', label: 'Site Name', render: (r) => <span className="task-table__name">{r.siteName}</span> },
    { key: 'clientName', label: 'Client Name', render: (r) => r.clientName || '—' },
    { key: 'createdAt', label: 'Created', render: (r) => fmtDate(r.createdAt) },
  ];

  const filters = (
    <>
      <div className="field">
        <label className="field__label">Client</label>
        {/* The leading empty-value entry is what clears the filter again. */}
        <KamdhenuSelect
          value={clientFilter}
          onChange={(v) => {
            setClientFilter(v);
            setPage(1);
          }}
          options={[{ value: '', label: 'All clients' }, ...clients.map((c) => ({ value: c, label: c }))]}
          placeholder="All clients"
        />
      </div>
      <div className="field">
        <label className="field__label">Created From</label>
        <input
          className="input"
          type="date"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <div className="field">
        <label className="field__label">Created To</label>
        <input
          className="input"
          type="date"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
        />
      </div>
    </>
  );

  return (
    <KamdhenuListPage
      title="Sites"
      subtitle="Construction sites."
      create={{ label: 'Add Site', onClick: openAdd }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search sites…"
      count={total}
      pagination={{ page, totalPages, onPageChange: setPage }}
      countLabel="Sites"
      filters={filters}
      filterCount={activeFilterCount}
      onClearFilters={clearFilters}
      exportConfig={{
        filename: 'sites',
        title: 'Sites',
        columns: EXPORT_COLUMNS,
        fetchRows: async () => (await kamdhenuApi.sites.listAll({ q, ...filterParams })).sites || [],
      }}
    >
      <KamdhenuDataTable
        // With the row's action icons gone, the row itself opens the record.
        // This modal IS the detail view for these masters — there is no
        // detail route for them.
        // The row opens the DETAIL PAGE now. The edit modal remains, but
        // only for creating a new record from the Add button.
        onRowClick={(row) => navigate(`/kamdhenu/sites/${row.id}`)}
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        emptyText="No sites yet — add the first one."
      />

      <KamdhenuFormModal
        onDelete={modal?.site ? () => { setDeleting(modal.site); setModal(null); } : undefined}
        title={modal?.site ? 'Edit Site' : 'Add Site'}
        open={!!modal}
        onClose={() => setModal(null)}
        onSubmit={submit}
        submitting={saving}
        canSubmit={!!siteName.trim() && !!clientName.trim()}
        error={formError}
        submitLabel={modal?.site ? 'Save changes' : 'Create site'}
      >
        <div className="field">
          <label className="field__label">
            Site name <span className="req">*</span>
          </label>
          <input className="input" value={siteName} onChange={(e) => setSiteName(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label className="field__label">
            Client name <span className="req">*</span>
          </label>
          <input
            className="input"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="Who this site is being built for"
          />
        </div>

        {/*
          WHERE THE SITE IS — optional, and filling it in turns ON a rule, so
          the hint says what it DOES rather than just naming the field.

          `inputMode="decimal"` rather than `type="number"`: several Android
          keyboards hide the minus sign on a number input, and southern and
          western coordinates are negative.
        */}
        <div className="kerp-form-row">
          <div className="field">
            <label className="field__label">Latitude</label>
            <input
              className="input"
              inputMode="decimal"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="e.g. 29.118259"
            />
          </div>
          <div className="field">
            <label className="field__label">Longitude</label>
            <input
              className="input"
              inputMode="decimal"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="e.g. 78.275063"
            />
          </div>
        </div>
        <p className="field__hint">
          Optional. With both set, attendance can only be marked within 300 m of the site.
        </p>
      </KamdhenuFormModal>

      <KamdhenuResultDialog
        open={!!failure}
        title={failure?.title}
        message={failure?.message}
        onClose={() => setFailure(null)}
      />

      <KamdhenuConfirmDialog
        open={!!deleting}
        title="Delete site"
        message={`Delete "${deleting?.siteName}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </KamdhenuListPage>
  );
}
