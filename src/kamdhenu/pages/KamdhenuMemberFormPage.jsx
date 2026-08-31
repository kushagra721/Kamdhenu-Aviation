import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import KamdhenuSelect from '../components/KamdhenuSelect.jsx';
import KamdhenuDocField from '../components/KamdhenuDocField.jsx';
import { ArrowLeftIcon } from '../../components/icons.jsx';

const ROLE_SUGGESTIONS = ['Supervisor', 'Applicator', 'Mason', 'Helper', 'Carpenter', 'Electrician'];

/**
 * The five identity documents, in the order they are presented.
 *
 * ONE LIST drives the fields, the validation and the payload — three things
 * that would otherwise each carry their own copy of the names and drift the
 * first time a sixth document is added. The backend keeps a matching
 * `DOCUMENT_FIELDS` for the same reason.
 *
 * Aadhaar is TWO entries rather than one field taking two files: they are
 * separate photographs, they are replaced independently, and a single control
 * holding a pair would make "the back is missing" impossible to express.
 */
const DOCUMENTS = [
  { key: 'passportPhotoUrl', label: 'Passport Size Pic' },
  { key: 'employeeIdUrl', label: 'Employee ID Pic' },
  { key: 'aadhaarFrontUrl', label: 'Aadhar Card Front Pic' },
  { key: 'aadhaarBackUrl', label: 'Aadhar Card Back Pic' },
  { key: 'pccUrl', label: 'PCC' },
];

const EMPTY = {
  name: '',
  mobile: '',
  role: '',
  siteId: '',
  email: '',
  password: '',
  status: 'ACTIVE',
  passportPhotoUrl: '',
  employeeIdUrl: '',
  aadhaarFrontUrl: '',
  aadhaarBackUrl: '',
  pccUrl: '',
};

/**
 * Add / edit a member — a PAGE, not the modal it used to be.
 *
 * The modal was fine for five text fields. With five document uploads beside
 * them it would be a dialog you scroll inside a page you cannot see, on a phone
 * held at a work site — and an upload that fails halfway through a modal has
 * nowhere to report itself. A page also gives the form a URL, so a half-finished
 * member survives a mis-tap and can be linked to.
 *
 * ⚠️ DOCUMENTS ARE MANDATORY ON CREATE, OPTIONAL ON EDIT, and that asymmetry is
 * deliberate — it mirrors the validator. Every member added before this feature
 * has no documents, and demanding five uploads before somebody's phone number
 * could be corrected would make those rows effectively read-only. New members
 * cannot skip them; old ones are flagged incomplete and can be completed here.
 */
export default function KamdhenuMemberFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useKamdhenuToast();

  const [form, setForm] = useState(EMPTY);
  /**
   * `{ [field]: { name, size } }` for the documents.
   *
   * Held beside `form` rather than inside it because `form` is what the payload
   * is built from field by field, and a nested object there would have to be
   * unpicked again on the way out. The server stores it as one Json column for
   * the same reason it is one object here.
   */
  const [docMeta, setDocMeta] = useState({});
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [missing, setMissing] = useState([]);

  const setField = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setMissing((m) => m.filter((k) => k !== key));
  };
  const setValue = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setMissing((m) => m.filter((k) => k !== key));
  };

  useEffect(() => {
    let cancelled = false;
    kamdhenuApi.sites
      .listAll()
      .then((res) => !cancelled && setSites(res.sites || []))
      .catch(() => {
        /* the picker stays empty; the field is still required */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    setLoading(true);
    kamdhenuApi.members
      .get(id)
      .then((res) => {
        if (cancelled) return;
        const m = res.member;
        setForm({
          ...EMPTY,
          name: m.name || '',
          mobile: m.mobile || '',
          role: m.role || '',
          siteId: m.siteId || '',
          email: m.email || '',
          // Never prefilled — blank means "keep the current password".
          password: '',
          status: m.status || 'ACTIVE',
          ...Object.fromEntries(DOCUMENTS.map((d) => [d.key, m.documents?.[d.key] || ''])),
        });
        setDocMeta(m.documentFiles || {});
      })
      .catch((err) => !cancelled && setLoadError(err.message || 'Could not load the member'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const gaps = [];
    if (!form.name.trim()) gaps.push('name');
    if (!form.siteId) gaps.push('siteId');
    if (!form.role.trim()) gaps.push('role');
    // Only a NEW member must arrive complete — see the note at the top.
    if (!isEdit) DOCUMENTS.forEach((d) => !form[d.key] && gaps.push(d.key));
    if (gaps.length) {
      setMissing(gaps);
      setFormError(
        isEdit
          ? 'Fill in the highlighted fields.'
          : 'Fill in the highlighted fields — every document is required for a new member.'
      );
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        name: form.name.trim(),
        mobile: form.mobile || undefined,
        role: form.role.trim(),
        siteId: form.siteId,
        email: form.email || undefined,
        password: form.password || undefined,
        status: form.status,
        // On EDIT every document is sent, including an empty string — that is
        // what makes "remove this one" work. The server treats `undefined` as
        // "leave alone" and `''` as "clear", so sending the current value back
        // unchanged is a no-op.
        ...Object.fromEntries(DOCUMENTS.map((d) => [d.key, form[d.key]])),
        // `<field>Meta` rides alongside each URL — the original file name and
        // size, which only exist on the device that picked the file.
        ...Object.fromEntries(DOCUMENTS.map((d) => [`${d.key}Meta`, docMeta[d.key] || undefined])),
      };
      if (isEdit) {
        await kamdhenuApi.members.update(id, payload);
        toast.success('Member updated');
        navigate(`/kamdhenu/members/${id}`);
      } else {
        const res = await kamdhenuApi.members.create(payload);
        toast.success('Member created');
        // Straight to the new member's page: the next thing anybody does after
        // adding somebody is add their permit.
        navigate(`/kamdhenu/members/${res.member?.id || ''}`);
      }
    } catch (err) {
      setFormError(err.message || 'Could not save the member');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="panel">
          <div className="panel__empty">
            <span className="spinner" /> Loading member…
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page">
        <div className="panel">
          <div className="alert alert--error">{loadError}</div>
          <button type="button" className="btn btn--sm" onClick={() => navigate('/kamdhenu/members')}>
            Back to Members
          </button>
        </div>
      </div>
    );
  }

  const invalid = (key) => missing.includes(key);

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div className="page__head-text">
          <button type="button" className="link-btn back-btn" onClick={() => navigate('/kamdhenu/members')}>
            <ArrowLeftIcon size={15} /> All members
          </button>
          <h1 className="page__title">{isEdit ? 'Edit Member' : 'Add Member'}</h1>
          <p className="page__subtitle">
            {isEdit
              ? 'Update the details, or replace a document with a newer copy.'
              : 'Details and identity documents. Every document is required.'}
          </p>
        </div>
      </div>

      <form onSubmit={submit} noValidate>
        {formError && <div className="alert alert--error">{formError}</div>}

        {/* ---------------------------------------------------------- Info */}
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Info</h2>
          </div>

          <div className="field">
            <label className="field__label">Name *</label>
            <input
              className={`input ${invalid('name') ? 'input--error' : ''}`}
              value={form.name}
              onChange={setField('name')}
              autoFocus
            />
          </div>

          <div className="kerp-form-row">
            <div className="field">
              <label className="field__label">Mobile</label>
              <input className="input" value={form.mobile} onChange={setField('mobile')} inputMode="numeric" />
            </div>
            <div className="field">
              <label className="field__label">Role *</label>
              {/* Free text with suggestions, not a fixed list: the role decides
                  the permission tier by NAME ("Supervisor" wins SUPERVISOR) and
                  a closed list would block a role the master has not been given
                  yet. */}
              <input
                className={`input ${invalid('role') ? 'input--error' : ''}`}
                list="kerp-member-roles"
                placeholder="e.g. Supervisor, Applicator…"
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

          <div className="kerp-form-row">
            <div className="field">
              <label className="field__label">Site *</label>
              <KamdhenuSelect
                value={form.siteId}
                onChange={(v) => setValue('siteId', v)}
                options={sites.map((s) => ({ value: s.id, label: s.siteName }))}
                placeholder="— Select site —"
              />
              {invalid('siteId') && <span className="field__error">Pick the member&apos;s site</span>}
            </div>
            <div className="field">
              <label className="field__label">Status</label>
              <KamdhenuSelect
                value={form.status}
                onChange={(v) => setValue('status', v)}
                options={[
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'INACTIVE', label: 'Inactive' },
                ]}
                placeholder="Active"
              />
            </div>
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
                  placeholder={isEdit ? 'New password (leave blank to keep)' : 'Password'}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={setField('password')}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ----------------------------------------------- Upload Documents */}
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Upload Documents</h2>
            <span className="kerp-stock-hint">Image or PDF</span>
          </div>

          <div className="kerp-doc-grid">
            {DOCUMENTS.map((d) => (
              <KamdhenuDocField
                key={d.key}
                label={d.label}
                value={form[d.key]}
                meta={docMeta[d.key]}
                onChange={(url, meta) => {
                  setValue(d.key, url);
                  // Clearing the document clears its name too — an orphan name
                  // for a file that is gone is worse than none.
                  setDocMeta((m) => ({ ...m, [d.key]: url ? meta : null }));
                }}
                required
                error={invalid(d.key)}
              />
            ))}
          </div>

          {isEdit && (
            <p className="kerp-stock-hint">
              Uploading replaces the stored copy. Removing one leaves the member marked incomplete.
            </p>
          )}
        </div>

        <div className="kerp-actions kerp-form-actions">
          <button type="button" className="btn btn--ghost" onClick={() => navigate('/kamdhenu/members')}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? <span className="spinner" /> : isEdit ? 'Save changes' : 'Create member'}
          </button>
        </div>
      </form>
    </div>
  );
}
