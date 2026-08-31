import { useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuFormModal from '../components/KamdhenuFormModal.jsx';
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

const ROLE_SUGGESTIONS = ['Supervisor', 'Applicator', 'Mason', 'Helper', 'Carpenter', 'Electrician'];

const EMPTY_FORM = {
  name: '',
  mobile: '',
  role: '',
  siteId: '',
  email: '',
  password: '',
};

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

  const [modal, setModal] = useState(null); // null | { member? }
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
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

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setFormError('');
    setModal({});
  };

  const openEdit = (member) => {
    setForm({
      name: member.name || '',
      mobile: member.mobile || '',
      role: member.role || '',
      siteId: member.siteId || '',
      email: member.email || '',
      password: '',
    });
    setFormError('');
    setModal({ member });
  };

  const submit = async () => {
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        name: form.name,
        mobile: form.mobile || undefined,
        role: form.role,
        siteId: form.siteId,
        email: form.email || undefined,
        password: form.password || undefined,
      };
      if (modal.member) {
        await kamdhenuApi.members.update(modal.member.id, payload);
        toast.success('Member updated');
      } else {
        await kamdhenuApi.members.create(payload);
        toast.success('Member created');
      }
      setModal(null);
      load();
    } catch (err) {
      setFormError(err.message || 'Could not save the member');
    } finally {
      setSaving(false);
    }
  };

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

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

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

      <KamdhenuFormModal
        onDelete={modal?.member ? () => { setDeleting(modal.member); setModal(null); } : undefined}
        title={modal?.member ? 'Edit Member' : 'Add Member'}
        open={!!modal}
        onClose={() => setModal(null)}
        onSubmit={submit}
        submitting={saving}
        error={formError}
        submitLabel={modal?.member ? 'Save changes' : 'Create member'}
      >
        <div className="field">
          <label className="field__label">Name</label>
          <input className="input" value={form.name} onChange={setField('name')} autoFocus />
        </div>
        <div className="kerp-form-row">
          <div className="field">
            <label className="field__label">Mobile</label>
            <input className="input" value={form.mobile} onChange={setField('mobile')} />
          </div>
          <div className="field">
            <label className="field__label">Role</label>
            <input
              className="input"
              list="kerp-member-roles"
              placeholder="e.g. Supervisor, Painter…"
              value={form.role}
              onChange={setField('role')}
            />
            <datalist id="kerp-member-roles">
              {ROLE_SUGGESTIONS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
        </div>
        <div className="field">
          <label className="field__label">Site (required)</label>
          <KamdhenuSelect
            value={form.siteId}
            onChange={(v) => setForm((f) => ({ ...f, siteId: v }))}
            options={sites.map((s) => ({ value: s.id, label: s.siteName }))}
            placeholder="— Select site —"
          />
        </div>
        <div className="kerp-login-access">
          <div className="kerp-login-access__label">Login access (optional)</div>
          <div className="kerp-form-row">
            <div className="field">
              <input
                className="input"
                type="email"
                placeholder="Email"
                autoComplete="off"
                value={form.email}
                onChange={setField('email')}
              />
            </div>
            <div className="field">
              <input
                className="input"
                type="password"
                placeholder="Password"
                autoComplete="new-password"
                value={form.password}
                onChange={setField('password')}
              />
            </div>
          </div>
          {modal?.member && (
            <p className="field__hint">Leave the password blank to keep the current one unchanged.</p>
          )}
        </div>
      </KamdhenuFormModal>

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
