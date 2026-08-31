import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { EditIcon, TrashIcon } from '../../components/icons.jsx';

const EXPORT_COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'mobile', label: 'Mobile', value: (r) => r.mobile || '' },
  { key: 'role', label: 'Role' },
  { key: 'siteName', label: 'Site', value: (r) => r.siteName || '' },
  { key: 'email', label: 'Email', value: (r) => r.email || '' },
  { key: 'status', label: 'Status', value: (r) => r.status || '' },
];

export default function KamdhenuMembersPage() {
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');

  // Role is free text on a member (Supervisor, Painter, Mason…), so the options
  // are the roles actually in use rather than a fixed list.
  const [siteFilter, setSiteFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roles, setRoles] = useState([]);
  const filterParams = {
    siteId: siteFilter || undefined,
    role: roleFilter || undefined,
    status: statusFilter || undefined,
  };
  const activeFilterCount = [siteFilter, roleFilter, statusFilter].filter(Boolean).length;
  const clearFilters = () => {
    setSiteFilter('');
    setRoleFilter('');
    setStatusFilter('');
    setPage(1);
  };

  const [sites, setSites] = useState([]);

  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // Refused deletes get a dialog with the reason — see `KamdhenuResultDialog`.
  const [failure, setFailure] = useState(null);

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
      const res = await kamdhenuApi.members.list({ page, q, ...filterParams }, { signal: controller.signal });
      setRows(res.members || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? 0);
    } catch (err) {
      // Superseded by a newer request — not an error the user caused.
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      toast.error(err.message || 'Could not load members');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, siteFilter, roleFilter, statusFilter]);

  useEffect(() => {
    (async () => {
      try {
        const res = await kamdhenuApi.sites.listAll();
        setSites(res.sites || []);
      } catch (err) {
        toast.error(err.message || 'Could not load sites');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Adding and editing a member are PAGES now, not this page's modal.
   *
   * A member carries five document uploads alongside their details, and a
   * dialog you scroll inside a page you cannot see is the wrong shape for that
   * on a phone at a work site — an upload that fails halfway through a modal
   * also has nowhere to report itself. The form keeps its own URL, so a
   * half-finished member survives a mis-tap.
   */
  const openAdd = () => navigate('/kamdhenu/members/new');

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.members.remove(deleting.id);
      toast.success('Member deleted');
      setDeleting(null);
      load();
    } catch (err) {
      // A refused delete is a DIALOG, not a toast: the user asked for
      // something, it did not happen, and the reason is the whole message.
      // A toast states it once and vanishes. Same treatment as Equipment.
      setDeleting(null);
      setFailure({
        title: 'Member not deleted',
        message: err.message || 'Could not delete the member.',
      });
    } finally {
      setDeleteBusy(false);
    }
  };


  // Distinct roles for the filter dropdown, loaded once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await kamdhenuApi.members.listAll();
        if (cancelled) return;
        setRoles([...new Set((res.members || []).map((m) => m.role).filter(Boolean))].sort());
      } catch {
        /* the dropdown just stays empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // The leading empty-value entry is what clears each filter — see
  // `KamdhenuSelect`, whose placeholder is not selectable.
  const siteFilterOptions = [
    { value: '', label: 'All sites' },
    ...sites.map((s) => ({ value: s.id, label: s.siteName })),
  ];
  const roleFilterOptions = [{ value: '', label: 'All roles' }, ...roles.map((r) => ({ value: r, label: r }))];
  const statusFilterOptions = [
    { value: '', label: 'All' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'INACTIVE', label: 'Inactive' },
  ];

  const filters = (
    <>
      <div className="field">
        <label className="field__label">Site</label>
        <KamdhenuSelect
          value={siteFilter}
          onChange={(v) => { setSiteFilter(v); setPage(1); }}
          options={siteFilterOptions}
          placeholder="All sites"
        />
      </div>
      <div className="field">
        <label className="field__label">Role</label>
        <KamdhenuSelect
          value={roleFilter}
          onChange={(v) => { setRoleFilter(v); setPage(1); }}
          options={roleFilterOptions}
          placeholder="All roles"
        />
      </div>
      <div className="field">
        <label className="field__label">Status</label>
        <KamdhenuSelect
          value={statusFilter}
          onChange={(v) => { setStatusFilter(v); setPage(1); }}
          options={statusFilterOptions}
          placeholder="All"
        />
      </div>
    </>
  );

  const columns = [
    { key: 'name', label: 'Name', render: (r) => <span className="task-table__name">{r.name}</span> },
    { key: 'mobile', label: 'Mobile', render: (r) => r.mobile || '—' },
    { key: 'role', label: 'Role' },
    { key: 'siteName', label: 'Site', render: (r) => r.siteName || '—' },
    {
      key: 'photoUrl',
      label: 'Profile Pic',
      render: (r) => (
        <KamdhenuImageLink
          url={r.photoUrl}
          className="kerp-member__avatar"
          alt={`${r.name}'s profile`}
          fallback={<span className="kerp-att__nopic">No image</span>}
        />
      ),
    },
    {
      key: 'faceRegistered',
      // The DESCRIPTOR ITSELF is never sent to the browser — it is biometric
      // data and nothing here can use it. The column reports whether one is on
      // file, and when it was captured.
      label: 'Face ID',
      render: (r) => (
        <span className={`tag ${r.faceRegistered ? 'kerp-att--present' : 'kerp-att--absent'}`}>
          {r.faceRegistered ? 'Registered' : 'Not registered'}
        </span>
      ),
    },
  ];

  return (
    <KamdhenuListPage
      title="Members"
      subtitle="Site manpower — supervisors, painters, masons, helpers…"
      create={{ label: 'Add Member', onClick: openAdd }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Search members…"
      count={total}
      pagination={{ page, totalPages, onPageChange: setPage }}
      countLabel="Members"
      filters={filters}
      filterCount={activeFilterCount}
      onClearFilters={clearFilters}
      exportConfig={{
        filename: 'members',
        title: 'Members',
        columns: EXPORT_COLUMNS,
        fetchRows: async () => (await kamdhenuApi.members.listAll({ q, ...filterParams })).members || [],
      }}
    >
      <KamdhenuDataTable
        // With the row's action icons gone, the row itself opens the record.
        // This modal IS the detail view for these masters — there is no
        // detail route for them.
        // The row opens the DETAIL PAGE now. The edit modal remains, but
        // only for creating a new record from the Add button.
        onRowClick={(row) => navigate(`/kamdhenu/members/${row.id}`)}
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        emptyText="No members yet — add the first one."
      />

      <KamdhenuResultDialog
        open={!!failure}
        title={failure?.title}
        message={failure?.message}
        onClose={() => setFailure(null)}
      />

      <KamdhenuConfirmDialog
        open={!!deleting}
        title="Delete member"
        message={`Delete "${deleting?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </KamdhenuListPage>
  );
}
