import { useMemo, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { SearchIcon, CameraIcon, CheckIcon } from '../../components/icons.jsx';

/**
 * Pick a member, then act on them — the supervisor's entry point to marking
 * someone else's attendance or enrolling their face.
 *
 * It takes the rows it is given rather than fetching: the pages that open it
 * already hold the list (the daily bundle, the face list), so a fetch here
 * would be a second request for data already on screen.
 *
 * **A member with no registered face is not offered a punch.** The server
 * refuses it anyway when a face scan is required, so showing the button would
 * only produce an error the supervisor can do nothing about from this dialog.
 * They get "Add face" instead, which goes somewhere useful.
 */
export default function KamdhenuMemberPickerModal({
  title = 'Select a member',
  members = [],
  /** Called with the member. The caller decides what "act" means — mark
   *  attendance, register a face — so this component stays one thing. */
  onSelect,
  /** Optional: shown for members with no face on file. */
  onAddFace,
  /** Set while a selection is being processed, so the list cannot be
   *  double-tapped into two punches for the same person. */
  busyId,
  /** `(member) => 'IN' | 'OUT' | 'DONE'` — what this member's day allows.
   *  Omitted, every row simply offers "Select". */
  actionFor,
  /** Face enrolment only matters for the attendance flow; the Register Face
   *  picker deliberately lets an unenrolled member through — that is the point. */
  requireFace = false,
  onClose,
}) {
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return members;
    return members.filter(
      (m) =>
        (m.name || '').toLowerCase().includes(needle) ||
        (m.role || '').toLowerCase().includes(needle) ||
        (m.mobile || '').includes(needle)
    );
  }, [members, q]);

  return (
    <Modal title={title} onClose={onClose}>
      <div className="kerp-picker">
        <div className="kerp-picker__search">
          <SearchIcon size={15} />
          <input
            className="input"
            type="search"
            autoFocus
            value={q}
            placeholder="Search by name, role or mobile…"
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="panel__empty">
            {members.length === 0 ? 'No members found for this site.' : 'No member matches that search.'}
          </div>
        ) : (
          /* Scrolls inside the dialog, so a long roster never pushes the
             close button off a phone screen. */
          <ul className="kerp-picker__list">
            {filtered.map((m) => {
              const id = m.userId || m.id;
              const next = actionFor ? actionFor(m) : 'SELECT';
              const busy = busyId === id;
              const needsFace = requireFace && !m.faceRegistered;

              return (
                <li key={id} className="kerp-picker__row">
                  <span className="kerp-picker__who">
                    {m.photoUrl ? (
                      <img className="kerp-member__avatar" src={m.photoUrl} alt="" loading="lazy" />
                    ) : (
                      <span className="kerp-picker__initial" aria-hidden="true">
                        {(m.name || '?').charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="kerp-picker__text">
                      <span className="kerp-picker__name">{m.name}</span>
                      <span className="kerp-picker__meta">
                        {m.role}
                        {m.siteName ? ` · ${m.siteName}` : ''}
                      </span>
                    </span>
                  </span>

                  {needsFace ? (
                    <button type="button" className="btn btn--sm btn--ghost" onClick={() => onAddFace?.(m)}>
                      <CameraIcon size={13} /> Add face
                    </button>
                  ) : next === 'DONE' ? (
                    <span className="kerp-att__done">
                      <CheckIcon size={13} /> Done
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={`btn btn--sm ${next === 'OUT' ? 'btn--ghost' : ''}`}
                      disabled={busy || !!busyId}
                      onClick={() => onSelect(m, next)}
                    >
                      {busy ? <span className="spinner" /> : next === 'SELECT' ? 'Select' : `Mark ${next}`}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
