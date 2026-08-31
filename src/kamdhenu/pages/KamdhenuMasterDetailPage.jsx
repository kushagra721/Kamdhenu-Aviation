import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuThumb from '../components/KamdhenuThumb.jsx';
import KamdhenuPageActions from '../components/KamdhenuPageActions.jsx';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { EditIcon, TrashIcon } from '../../components/icons.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';

/**
 * ONE detail page for every master record — Sites, Equipment, Members and
 * Materials.
 *
 * These four had no detail route at all: the row opened an edit MODAL, and that
 * modal *was* the detail view. A dialog is a poor place to read a record on a
 * phone (a scroll inside a scroll), it has no URL to link or refresh, and it
 * left edit and delete stranded on the list row. This replaces that with a real
 * page, following the same shape as the Job Work / Work Order / voucher detail
 * pages already in the app.
 *
 * ONE COMPONENT, not four, for the same reason `KamdhenuVoucherViewPage` serves
 * both IN and OUT: what differs between these masters is only *what a record
 * is* — its fields, its endpoints, its label. All of that is data, so it lives
 * in `MASTERS` below and the page itself never branches on the kind. Adding a
 * fifth master is a config entry, not a new page.
 */

/** A text field. `required` blocks save; `type` is passed to the input. */
const text = (key, label, opts = {}) => ({ kind: 'text', key, label, ...opts });

export const MASTERS = {
  sites: {
    label: 'Site',
    listPath: '/kamdhenu/sites',
    api: () => kamdhenuApi.sites,
    // Which field titles the page.
    titleKey: 'siteName',
    fields: [
      text('siteName', 'Site Name', { required: true }),
      text('clientName', 'Client Name'),
      /*
       * OPTIONAL, AND SETTING THEM TURNS ON A RULE. A site with coordinates is
       * geofenced: attendance may only be marked within 300 m of this point.
       * Leaving them blank is the normal case and changes nothing, which is why
       * the hint says what filling them in does rather than just naming the
       * field.
       *
       * `inputMode: 'decimal'` rather than `type: 'number'` — a number input
       * on Android hides the minus sign on several keyboards, and southern and
       * western coordinates are negative.
       */
      text('latitude', 'Latitude', {
        inputMode: 'decimal',
        hint: 'Optional. With both set, attendance can only be marked within 300 m of the site.',
      }),
      text('longitude', 'Longitude', { inputMode: 'decimal' }),
    ],
  },
  equipment: {
    label: 'Equipment',
    listPath: '/kamdhenu/equipment',
    api: () => kamdhenuApi.equipment,
    titleKey: 'equipmentName',
    imageKey: 'imageUrl',
    fields: [text('equipmentName', 'Equipment Name', { required: true })],
  },
  members: {
    label: 'Member',
    listPath: '/kamdhenu/members',
    api: () => kamdhenuApi.members,
    titleKey: 'name',
    fields: [
      text('name', 'Name', { required: true }),
      text('mobile', 'Mobile'),
      // Free text on purpose — the role decides the permission tier by name
      // ("Supervisor" wins SUPERVISOR), and a fixed list would block a role the
      // master has not been given yet.
      text('role', 'Role', { placeholder: 'e.g. Supervisor, Painter…' }),
      { kind: 'site', key: 'siteId', label: 'Site' },
      text('email', 'Email', { type: 'email' }),
      // Blank means "leave the existing password alone" — never sent empty.
      text('password', 'Password', { type: 'password', hint: 'Leave blank to keep the current password', omitIfEmpty: true, hideOnRead: true }),
    ],
  },
  materials: {
    label: 'Material',
    listPath: '/kamdhenu/materials',
    api: () => kamdhenuApi.materials,
    titleKey: 'materialName',
    imageKey: 'imageUrl',
    fields: [
      text('materialName', 'Material Name', { required: true }),
      text('materialCode', 'Material Code', { required: true }),
      { kind: 'category', key: 'categoryId', label: 'Category' },
    ],
  },
};

export default function KamdhenuMasterDetailPage({ kind }) {
  const cfg = MASTERS[kind];
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // A refused delete is a dialog with the reason, never a toast — the user
  // asked for something, it did not happen, and why is the whole message.
  const [failure, setFailure] = useState(null);
  // Only fetched for the masters whose form needs them.
  const [sites, setSites] = useState([]);
  const [categories, setCategories] = useState([]);

  const load = useCallback(() => {
    setLoading(true);
    // These masters have no get-by-id endpoint; the list is the source, same
    // convention `AddDomainPage` and the plan editor already use.
    cfg
      .api()
      .listAll()
      .then((res) => {
        const rows = res[Object.keys(res).find((k) => Array.isArray(res[k]))] || [];
        setRecord(rows.find((r) => r.id === id) || null);
      })
      .catch((err) => toast.error(err.message || `Could not load this ${cfg.label.toLowerCase()}`))
      .finally(() => setLoading(false));
  }, [cfg, id, toast]);

  useEffect(load, [load]);

  // Option lists, only where a field needs one.
  useEffect(() => {
    const needsSites = cfg.fields.some((f) => f.kind === 'site');
    const needsCats = cfg.fields.some((f) => f.kind === 'category');
    if (needsSites) kamdhenuApi.sites.listAll().then((r) => setSites(r.sites || [])).catch(() => {});
    if (needsCats) kamdhenuApi.categories.list().then((r) => setCategories(r.categories || [])).catch(() => {});
  }, [cfg]);

  const beginEdit = () => {
    const next = {};
    cfg.fields.forEach((f) => {
      next[f.key] = record?.[f.key] ?? '';
    });
    setForm(next);
    setImageUrl(cfg.imageKey ? record?.[cfg.imageKey] || '' : '');
    setFormError('');
    setEditing(true);
  };

  const save = async () => {
    const missing = cfg.fields.find((f) => f.required && !String(form[f.key] || '').trim());
    if (missing) {
      setFormError(`${missing.label} is required`);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {};
      cfg.fields.forEach((f) => {
        const v = form[f.key];
        // A blank password must not be sent — the API would take it literally
        // and clear the member's existing one.
        if (f.omitIfEmpty && !String(v || '').trim()) return;
        payload[f.key] = f.kind === 'category' ? v || null : v;
      });
      if (cfg.imageKey) payload[cfg.imageKey] = imageUrl || null;
      await cfg.api().update(id, payload);
      toast.success(`${cfg.label} updated`);
      setEditing(false);
      load();
    } catch (err) {
      setFormError(err.message || 'Could not save the changes');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await cfg.api().remove(id);
      toast.success(`${cfg.label} deleted`);
      navigate(cfg.listPath);
    } catch (err) {
      setDeleting(false);
      setFailure({
        title: `${cfg.label} not deleted`,
        message: err.message || `Could not delete the ${cfg.label.toLowerCase()}.`,
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const title = record?.[cfg.titleKey] || cfg.label;

  if (loading) {
    return (
      <div className="page">
        <div className="panel">
          <div className="panel__empty"><span className="spinner" /> Loading…</div>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="page">
        <div className="panel">
          <div className="alert alert--error">This {cfg.label.toLowerCase()} no longer exists.</div>
          <button type="button" className="btn btn--sm" onClick={() => navigate(cfg.listPath)}>
            Back to {cfg.label.toLowerCase()} list
          </button>
        </div>
      </div>
    );
  }

  const readFields = cfg.fields.filter((f) => !f.hideOnRead);

  return (
    <div className="page">
      {/* Edit/Delete also go into the mobile header, where the labelled buttons
          below are hidden — see `KamdhenuPageActions`. */}
      <KamdhenuPageActions>
        <button type="button" className="kerp-hdr-btn" onClick={beginEdit} aria-label={`Edit ${cfg.label.toLowerCase()}`}>
          <EditIcon size={16} />
        </button>
        <button
          type="button"
          className="kerp-hdr-btn kerp-hdr-btn--danger"
          onClick={() => setDeleting(true)}
          aria-label={`Delete ${cfg.label.toLowerCase()}`}
        >
          <TrashIcon size={16} />
        </button>
      </KamdhenuPageActions>

      {/* Exactly the Work Order detail page's head: a `link-btn` back link,
          the title and subtitle in `.page__head-text`, and the actions pinned
          right in `.kerp-head-actions`. The earlier version invented
          `.back-btn` and `.kerp-panel`, neither of which exists in this
          stylesheet — which is why the back link rendered as a bare browser
          button and the content had no card behind it. */}
      <div className="page__head page__head--row">
        <div className="page__head-text">
          <button type="button" className="link-btn" onClick={() => navigate(cfg.listPath)}>
            ← Back
          </button>
          <h1 className="page__title">{title}</h1>
          <p className="page__subtitle">
            {cfg.label}
            {record.createdAt ? ` · added ${fmtDate(record.createdAt)}` : ''}
          </p>
        </div>
        <div className="kerp-head-actions hide-on-mobile">
          <button type="button" className="btn btn--ghost btn--sm" onClick={beginEdit}>
            <EditIcon size={14} /> Edit
          </button>
          <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(true)}>
            <TrashIcon size={14} /> Delete
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">{cfg.label} details</h2>
        </div>

        {cfg.imageKey && record[cfg.imageKey] && (
          <KamdhenuImageLink url={record[cfg.imageKey]} className="kerp-detail-image" alt={title} />
        )}

        {/* Two columns on desktop, two on mobile too — these are short
            label/value pairs, so one column would just double the scroll. */}
        <div className="kerp-detail-grid">
          {readFields.map((f) => (
            <div key={f.key}>
              <div className="field__label">{f.label}</div>
              <div>
                {f.kind === 'site'
                  ? record.siteName || sites.find((s) => s.id === record.siteId)?.siteName || '—'
                  : f.kind === 'category'
                    ? record.categoryName || categories.find((c) => c.id === record.categoryId)?.name || '—'
                    : record[f.key] || '—'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {editing && (
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Edit {cfg.label.toLowerCase()}</h2>
          </div>
          {formError && <div className="alert alert--error">{formError}</div>}

          <div className="kerp-form-row">
            {cfg.fields.map((f) => (
              <div className="field" key={f.key}>
                <label className="field__label">
                  {f.label}
                  {f.required && ' *'}
                </label>
                {f.kind === 'site' ? (
                  <KamdhenuSelect
                    value={form.siteId || ''}
                    onChange={(v) => setForm((s) => ({ ...s, siteId: v }))}
                    options={sites.map((s) => ({ value: s.id, label: s.siteName }))}
                    placeholder="Select a site"
                  />
                ) : f.kind === 'category' ? (
                  /* "No category" is a real choice, not just a placeholder — it
                     has to stay pickable so a category can be removed again. */
                  <KamdhenuSelect
                    value={form.categoryId || ''}
                    onChange={(v) => setForm((s) => ({ ...s, categoryId: v }))}
                    options={[
                      { value: '', label: 'No category' },
                      ...categories.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                    placeholder="No category"
                  />
                ) : (
                  <input
                    className="input"
                    type={f.type || 'text'}
                    // A field may ask for a specific keypad without becoming a
                    // number input — see the coordinate fields on why that
                    // distinction matters on Android.
                    inputMode={f.inputMode}
                    value={form[f.key] ?? ''}
                    placeholder={f.placeholder || ''}
                    onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  />
                )}
                {f.hint && <p className="field__hint">{f.hint}</p>}
              </div>
            ))}
          </div>

          {cfg.imageKey && (
            <div className="field">
              <label className="field__label">Image</label>
              {imageUrl ? (
                <KamdhenuThumb url={imageUrl} alt={cfg.label} onRemove={() => setImageUrl('')} />
              ) : (
                <KamdhenuImagePicker
                  onPick={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    if (file.type && !file.type.startsWith('image/')) return;
                    setUploading(true);
                    try {
                      const res = await kamdhenuApi.upload([file]);
                      setImageUrl(res.files?.[0]?.url || '');
                    } catch (err) {
                      setFormError(err.message || 'Could not upload the image');
                    } finally {
                      setUploading(false);
                    }
                  }}
                  disabled={uploading}
                  busy={uploading}
                />
              )}
            </div>
          )}

          {/* `.kerp-head-actions` is a right-aligned inline row — the buttons
              were stretching to full width because `.kerp-actions` is a block
              layout meant for the page head, not a form footer. */}
          <div className="kerp-head-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn--sm" onClick={save} disabled={saving}>
              {saving ? <span className="spinner" /> : 'Save changes'}
            </button>
          </div>
        </div>
      )}

      <KamdhenuResultDialog
        open={!!failure}
        title={failure?.title}
        message={failure?.message}
        onClose={() => setFailure(null)}
      />

      <KamdhenuConfirmDialog
        open={deleting}
        title={`Delete "${title}"?`}
        message="This cannot be undone."
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(false)}
      />
    </div>
  );
}
