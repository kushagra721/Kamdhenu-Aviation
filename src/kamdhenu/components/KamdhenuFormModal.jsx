import Modal from '../../components/Modal.jsx';

/**
 * Add/Edit modal shared by every master-data page — wraps the app's Modal with
 * a <form>, an error alert and Cancel/Submit footer buttons.
 */
export default function KamdhenuFormModal({
  title,
  open,
  onClose,
  onSubmit,
  submitting,
  error,
  children,
  submitLabel = 'Save',
  // Lets a caller keep Submit disabled until its own required fields are
  // filled, instead of every page re-implementing a footer to do it.
  canSubmit = true,
  /**
   * Delete this record, from inside the form that edits it.
   *
   * Materials, Equipment, Sites and Members have no detail PAGE — this modal is
   * their detail view — so once the row's action icons were removed, the form
   * became the only place edit and delete can live. Rendered on the left, away
   * from Cancel/Save, so a destructive action is never adjacent to the one the
   * user actually meant to press.
   */
  onDelete,
  deleteLabel = 'Delete',
}) {
  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        {error && <div className="alert alert--error">{error}</div>}
        {children}
        <div className="modal__actions">
          {onDelete && (
            <button
              type="button"
              className="btn btn--ghost btn--sm btn--danger kerp-form__delete"
              onClick={onDelete}
              disabled={submitting}
            >
              {deleteLabel}
            </button>
          )}
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn--sm" disabled={submitting || !canSubmit}>
            {submitting ? <span className="spinner" /> : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
