import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { kamdhenuApi } from '../../api/client.js';
import { useKamdhenuToast } from '../components/KamdhenuToast.jsx';
import KamdhenuConfirmDialog from '../components/KamdhenuConfirmDialog.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import KamdhenuImageLink from '../components/KamdhenuImageLink.jsx';
import KamdhenuMiniList from '../components/KamdhenuMiniList.jsx';
import KamdhenuPageActions from '../components/KamdhenuPageActions.jsx';
import KamdhenuFormModal from '../components/KamdhenuFormModal.jsx';
import KamdhenuDocField from '../components/KamdhenuDocField.jsx';
import KamdhenuAttendanceStats from '../components/KamdhenuAttendanceStats.jsx';
import { fmtDate } from '../components/kamdhenuFormat.js';
import { isImageUrl } from '../components/kamdhenuFile.js';
import KamdhenuDocFile from '../components/KamdhenuDocFile.jsx';
import { ArrowLeftIcon, EditIcon, TrashIcon, PlusIcon } from '../../components/icons.jsx';

/** Same five, same order, same labels as the form — see its DOCUMENTS note. */
const DOCUMENTS = [
  { key: 'passportPhotoUrl', label: 'Passport Size Pic' },
  { key: 'employeeIdUrl', label: 'Employee ID Pic' },
  { key: 'aadhaarFrontUrl', label: 'Aadhar Card Front Pic' },
  { key: 'aadhaarBackUrl', label: 'Aadhar Card Back Pic' },
  { key: 'pccUrl', label: 'PCC' },
];

const TABS = [
  { key: 'info', label: 'Info' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'documents', label: 'Documents' },
  { key: 'permits', label: 'Permit History' },
];

const today = () => new Date().toISOString().slice(0, 10);

/**
 * A permit's state RIGHT NOW, derived rather than stored.
 *
 * A stored status would need a nightly job to age it, and would be wrong for
 * exactly as long as that job was late. `validTill` already says everything;
 * the label is just a reading of it against today.
 *
 * "Expiring" at 30 days is the point of the tab: an airside permit that lapses
 * stops somebody working, so the useful moment to see it is before it happens,
 * not after.
 */
const permitState = (p) => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const till = new Date(p.validTill);
  const from = new Date(p.validFrom);
  if (till < now) return { key: 'expired', label: 'Expired', tag: 'kerp-tag--danger' };
  if (from > now) return { key: 'future', label: 'Not yet valid', tag: 'tag--open' };
  const days = Math.ceil((till - now) / 86400000);
  if (days <= 30) return { key: 'expiring', label: `Expires in ${days}d`, tag: 'kerp-tag--warn' };
  return { key: 'valid', label: 'Valid', tag: 'tag--success' };
};

const EMPTY_PERMIT = { permitNo: '', validFrom: today(), validTill: '', fileUrl: '', fileName: '', fileSize: null };

/**
 * A member's page — Info | Attendance | Documents | Permit History.
 *
 * Replaces the generic `KamdhenuMasterDetailPage` for members only. A member is
 * no longer a row of four text fields: they carry identity documents, an
 * attendance record and a permit history, none of which the shared master page
 * can express. The other four masters keep using it.
 *
 * The tab lives in `?tab=`, not local state, for the same reason the Hub's
 * does: the page unmounts on any navigation away (opening a permit file, say)
 * and local state would silently snap back to Info on return. It also makes a
 * particular tab a link somebody can send.
 */
export default function KamdhenuMemberDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useKamdhenuToast();
  const [params, setParams] = useSearchParams();

  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'info';
  const setTab = (key) => setParams({ tab: key }, { replace: true });

  const [member, setMember] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [permits, setPermits] = useState([]);
  const [permitsLoaded, setPermitsLoaded] = useState(false);
  const [permitModal, setPermitModal] = useState(null); // null | { permit? }
  const [permitForm, setPermitForm] = useState(EMPTY_PERMIT);
  const [permitSaving, setPermitSaving] = useState(false);
  const [permitError, setPermitError] = useState('');
  const [deletingPermit, setDeletingPermit] = useState(null);
  const [permitDeleteBusy, setPermitDeleteBusy] = useState(false);

  const [attendance, setAttendance] = useState(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);

  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  const loadMember = useCallback(() => {
    setLoading(true);
    kamdhenuApi.members
      .get(id)
      .then((res) => setMember(res.member))
      .catch((err) => setError(err.message || 'Could not load the member'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(loadMember, [loadMember]);

  const loadPermits = useCallback(() => {
    kamdhenuApi.members.permits
      .list(id)
      .then((res) => setPermits(res.permits || []))
      .catch((err) => toast.error(err.message || 'Could not load permits'))
      .finally(() => setPermitsLoaded(true));
    // `toast` is stable from its provider; listing it would re-run this on
    // every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Fetched only when the tab is actually opened — a member page opened to read
  // a phone number should not pull a permit history and a month of attendance.
  useEffect(() => {
    if (tab === 'permits' && !permitsLoaded) loadPermits();
  }, [tab, permitsLoaded, loadPermits]);

  const monthYear = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset);
    return { month: d.getMonth() + 1, year: d.getFullYear(), label: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
  }, [monthOffset]);

  useEffect(() => {
    if (tab !== 'attendance') return undefined;
    let cancelled = false;
    setAttendanceLoading(true);
    kamdhenuApi.attendance
      .monthly({ userId: id, month: monthYear.month, year: monthYear.year })
      .then((res) => !cancelled && setAttendance(res))
      .catch((err) => !cancelled && toast.error(err.message || 'Could not load attendance'))
      .finally(() => !cancelled && setAttendanceLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, id, monthYear.month, monthYear.year]);

  const openPermit = (permit = null) => {
    setPermitError('');
    setPermitForm(
      permit
        ? {
            permitNo: permit.permitNo,
            validFrom: String(permit.validFrom).slice(0, 10),
            validTill: String(permit.validTill).slice(0, 10),
            fileUrl: permit.fileUrl,
            fileName: permit.fileName || '',
            fileSize: permit.fileSize || null,
          }
        : EMPTY_PERMIT
    );
    setPermitModal({ permit });
  };

  const savePermit = async () => {
    if (!permitForm.permitNo.trim() || !permitForm.validFrom || !permitForm.validTill || !permitForm.fileUrl) {
      setPermitError('Permit number, both dates and the permit file are all required.');
      return;
    }
    setPermitSaving(true);
    setPermitError('');
    try {
      const payload = {
        permitNo: permitForm.permitNo.trim(),
        validFrom: permitForm.validFrom,
        validTill: permitForm.validTill,
        fileUrl: permitForm.fileUrl,
        fileName: permitForm.fileName || undefined,
        fileSize: permitForm.fileSize || undefined,
      };
      if (permitModal.permit) {
        await kamdhenuApi.members.permits.update(id, permitModal.permit.id, payload);
        toast.success('Permit updated');
      } else {
        await kamdhenuApi.members.permits.create(id, payload);
        toast.success('Permit added');
      }
      setPermitModal(null);
      loadPermits();
    } catch (err) {
      setPermitError(err.message || 'Could not save the permit');
    } finally {
      setPermitSaving(false);
    }
  };

  const confirmDeletePermit = async () => {
    setPermitDeleteBusy(true);
    try {
      await kamdhenuApi.members.permits.remove(id, deletingPermit.id);
      toast.success('Permit removed');
      setDeletingPermit(null);
      loadPermits();
    } catch (err) {
      setDeletingPermit(null);
      setFailure({ title: 'Permit not removed', message: err.message || 'Could not remove the permit.' });
    } finally {
      setPermitDeleteBusy(false);
    }
  };

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await kamdhenuApi.members.remove(id);
      toast.success('Member deleted');
      navigate('/kamdhenu/members');
    } catch (err) {
      setDeleting(false);
      setFailure({ title: 'Member not deleted', message: err.message || 'Could not delete the member.' });
    } finally {
      setDeleteBusy(false);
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

  if (error || !member) {
    return (
      <div className="page">
        <div className="panel">
          <div className="alert alert--error">{error || 'Member not found'}</div>
          <button type="button" className="btn btn--sm" onClick={() => navigate('/kamdhenu/members')}>
            Back to Members
          </button>
        </div>
      </div>
    );
  }

  const edit = () => navigate(`/kamdhenu/members/${id}/edit`);

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div className="page__head-text">
          <button type="button" className="link-btn back-btn" onClick={() => navigate('/kamdhenu/members')}>
            <ArrowLeftIcon size={15} /> All members
          </button>
          <h1 className="page__title">{member.name}</h1>
          <p className="page__subtitle">
            {member.role}
            {member.siteName ? ` · ${member.siteName}` : ''}
          </p>
        </div>
        <div className="kerp-head-actions hide-on-mobile">
          <button type="button" className="btn btn--ghost" onClick={edit}>
            <EditIcon size={16} /> Edit
          </button>
          <button type="button" className="btn btn--danger" onClick={() => setDeleting(true)}>
            <TrashIcon size={16} /> Delete
          </button>
        </div>
      </div>

      {/* The same two actions as icons in the mobile header. `KamdhenuPageActions`
          is a portal into the layout's header slot and renders nothing on
          desktop, so the labelled buttons above and these never both show. */}
      <KamdhenuPageActions>
        <button type="button" className="kerp-hdr-btn" onClick={edit} aria-label="Edit member">
          <EditIcon size={18} />
        </button>
        <button
          type="button"
          className="kerp-hdr-btn"
          onClick={() => setDeleting(true)}
          aria-label="Delete member"
        >
          <TrashIcon size={18} />
        </button>
      </KamdhenuPageActions>

      {/* A member with no documents predates the feature. Saying so here is
          what makes them findable and fixable rather than quietly
          non-compliant. */}
      {!member.documentsComplete && (
        <div className="alert alert--warn kerp-doc-warn">
          Documents incomplete — {DOCUMENTS.filter((d) => !member.documents?.[d.key]).length} of {DOCUMENTS.length}{' '}
          missing.{' '}
          <button type="button" className="link-btn" onClick={edit}>
            Upload them
          </button>
        </div>
      )}

      <div className="groups-tabbar">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            // `tab--active` — NOT `is-active`. The stylesheet only defines
            // `.tab--active`, so the wrong modifier compiles, renders and
            // silently highlights nothing. Every other tabbar in the product
            // uses this exact class.
            className={`tab ${tab === t.key ? 'tab--active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
            {t.key === 'permits' && permits.length > 0 && <span className="tab__count">{permits.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'info' && (
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Info</h2>
          </div>
          <div className="kerp-detail-grid">
            <div>
              <div className="field__label">Name</div>
              <div>{member.name}</div>
            </div>
            <div>
              <div className="field__label">Mobile</div>
              <div>{member.mobile || '—'}</div>
            </div>
            <div>
              <div className="field__label">Role</div>
              <div>{member.role}</div>
            </div>
            <div>
              <div className="field__label">Site</div>
              <div>{member.siteName || '—'}</div>
            </div>
            <div>
              <div className="field__label">Email</div>
              <div>{member.email || '—'}</div>
            </div>
            <div>
              <div className="field__label">Status</div>
              <div>
                <span className={`tag ${member.status === 'ACTIVE' ? 'tag--success' : 'kerp-tag--warn'}`}>
                  {member.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>
            <div>
              <div className="field__label">Login access</div>
              <div>{member.hasPassword ? 'Password set' : 'No password'}</div>
            </div>
            <div>
              <div className="field__label">Face registered</div>
              <div>{member.faceRegistered ? fmtDate(member.faceRegisteredAt) : 'Not registered'}</div>
            </div>
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Attendance</h2>
            <div className="kerp-month-nav">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setMonthOffset((m) => m - 1)}>
                ‹
              </button>
              <span className="kerp-month-nav__label">{monthYear.label}</span>
              {/* No future months: a month that has not happened has no
                  attendance, and offering it would only ever show 30 absences. */}
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setMonthOffset((m) => Math.min(0, m + 1))}
                disabled={monthOffset >= 0}
              >
                ›
              </button>
            </div>
          </div>

          {attendanceLoading ? (
            <div className="panel__empty">
              <span className="spinner" /> Loading attendance…
            </div>
          ) : (
            <>
              {attendance?.summary && (
                /* `getMonthly`'s summary counts DAYS for one person, while the
                   component's own key is `total`/`totalEmployees` — a member's
                   month has no headcount, so `workingDays` is mapped onto it.
                   Without this the first card reads "Total employees 0". */
                <KamdhenuAttendanceStats
                  summary={{
                    total: attendance.summary.workingDays,
                    present: attendance.summary.present,
                    incomplete: attendance.summary.incomplete,
                    absent: attendance.summary.absent,
                  }}
                />
              )}
              <KamdhenuMiniList
                columns={[
                  { key: 'date', label: 'Date', render: (d) => fmtDate(d.date) },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (d) =>
                      d.future ? (
                        <span className="kerp-muted">—</span>
                      ) : (
                        <span
                          className={`tag ${
                            d.status === 'PRESENT'
                              ? 'tag--success'
                              : d.status === 'INCOMPLETE'
                                ? 'kerp-tag--warn'
                                : 'kerp-tag--danger'
                          }`}
                        >
                          {d.status === 'PRESENT' ? 'Present' : d.status === 'INCOMPLETE' ? 'Incomplete' : 'Absent'}
                        </span>
                      ),
                  },
                  { key: 'inAt', label: 'In', render: (d) => (d.inAt ? new Date(d.inAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : '—') },
                  { key: 'outAt', label: 'Out', render: (d) => (d.outAt ? new Date(d.outAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : '—') },
                  { key: 'workHours', label: 'Hours', render: (d) => d.workHours || '—' },
                ]}
                rows={(attendance?.days || []).filter((d) => !d.future)}
                rowKey={(d) => String(d.date)}
                emptyText="No attendance recorded for this month."
              />
            </>
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Documents</h2>
            <button type="button" className="btn btn--ghost btn--sm" onClick={edit}>
              <EditIcon size={15} /> Replace
            </button>
          </div>
          <div className="kerp-doc-grid">
            {DOCUMENTS.map((d) => {
              const url = member.documents?.[d.key];
              return (
                <div key={d.key} className="field">
                  <label className="field__label">{d.label}</label>
                  {url ? (
                    isImageUrl(url) ? (
                      <KamdhenuImageLink url={url} alt={d.label} className="kerp-doc__thumb" />
                    ) : (
                      <KamdhenuDocFile
                        url={url}
                        fileName={member.documentFiles?.[d.key]?.name}
                        fileSize={member.documentFiles?.[d.key]?.size}
                      />
                    )
                  ) : (
                    <div className="kerp-doc__missing">Not uploaded</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'permits' && (
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Permit History</h2>
            <button type="button" className="btn btn--sm" onClick={() => openPermit()}>
              <PlusIcon size={15} /> Add permit
            </button>
          </div>

          <KamdhenuMiniList
            columns={[
              { key: 'permitNo', label: 'Permit No', strong: true },
              { key: 'validFrom', label: 'Valid From', render: (p) => fmtDate(p.validFrom) },
              { key: 'validTill', label: 'Valid Till', render: (p) => fmtDate(p.validTill) },
              {
                key: 'state',
                label: 'Status',
                render: (p) => {
                  const st = permitState(p);
                  return <span className={`tag ${st.tag}`}>{st.label}</span>;
                },
              },
              {
                key: 'fileUrl',
                label: 'File',
                render: (p) =>
                  isImageUrl(p.fileUrl) ? (
                    <KamdhenuImageLink url={p.fileUrl} alt={p.permitNo} className="kerp-doc__thumb kerp-doc__thumb--sm" />
                  ) : (
                    <KamdhenuDocFile url={p.fileUrl} fileName={p.fileName} fileSize={p.fileSize} compact />
                  ),
              },
              {
                key: 'actions',
                label: '',
                render: (p) => (
                  <div className="kerp-row-actions">
                    <button type="button" className="icon-btn" aria-label="Edit permit" onClick={() => openPermit(p)}>
                      <EditIcon size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Remove permit"
                      onClick={() => setDeletingPermit(p)}
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                ),
              },
            ]}
            rows={permits}
            rowKey={(p) => p.id}
            emptyText="No permits recorded yet."
          />
        </div>
      )}

      <KamdhenuFormModal
        open={!!permitModal}
        title={permitModal?.permit ? 'Edit permit' : 'Add permit'}
        submitLabel={permitModal?.permit ? 'Save' : 'Add permit'}
        submitting={permitSaving}
        error={permitError}
        onSubmit={savePermit}
        onClose={() => setPermitModal(null)}
      >
        <div className="field">
          <label className="field__label">Permit No *</label>
          <input
            className="input"
            value={permitForm.permitNo}
            onChange={(e) => setPermitForm((f) => ({ ...f, permitNo: e.target.value }))}
            autoFocus
          />
        </div>
        <div className="kerp-form-row">
          <div className="field">
            <label className="field__label">Valid From *</label>
            <input
              className="input"
              type="date"
              value={permitForm.validFrom}
              onChange={(e) => setPermitForm((f) => ({ ...f, validFrom: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field__label">Valid Till *</label>
            <input
              className="input"
              type="date"
              // The server refuses an earlier till-date anyway; `min` stops the
              // picker offering one in the first place.
              min={permitForm.validFrom || undefined}
              value={permitForm.validTill}
              onChange={(e) => setPermitForm((f) => ({ ...f, validTill: e.target.value }))}
            />
          </div>
        </div>
        <KamdhenuDocField
          label="Permit file"
          required
          value={permitForm.fileUrl}
          meta={{ name: permitForm.fileName, size: permitForm.fileSize }}
          onChange={(url, meta) =>
            setPermitForm((f) => ({
              ...f,
              fileUrl: url,
              fileName: url ? meta?.name || '' : '',
              fileSize: url ? meta?.size || null : null,
            }))
          }
          hint="Image, PDF or document"
        />
      </KamdhenuFormModal>

      <KamdhenuConfirmDialog
        open={!!deletingPermit}
        title="Remove permit"
        message={`Remove permit ${deletingPermit?.permitNo}? This cannot be undone.`}
        confirmLabel="Remove"
        danger
        busy={permitDeleteBusy}
        onConfirm={confirmDeletePermit}
        onClose={() => setDeletingPermit(null)}
      />

      <KamdhenuConfirmDialog
        open={deleting}
        title="Delete member"
        message={`Delete ${member.name}? Their permits go with them. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(false)}
      />

      <KamdhenuResultDialog
        open={!!failure}
        title={failure?.title}
        message={failure?.message}
        onClose={() => setFailure(null)}
      />
    </div>
  );
}
