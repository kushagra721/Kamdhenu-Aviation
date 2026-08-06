import { useState } from 'react';

/**
 * A toolbar button that opens a small menu of choices.
 *
 * Extracted so Delete looks and behaves exactly like Export rather than being a
 * near-copy that drifts — same trigger, same panel, same outside-click
 * behaviour. `KamdhenuExportButtons` keeps its own copy of this markup only
 * because its items carry per-item busy state; if that ever goes, it should use
 * this too.
 *
 * Closing is handled by a transparent full-screen layer rather than a document
 * listener, which would have to register and unregister itself and can fire
 * before React has processed the click that opened the menu.
 */
export default function KamdhenuMenuButton({
  label,
  Icon,
  items, // [{ label, onClick, disabled?, danger?, hint? }]
  disabled = false,
  className = '',
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="kerp-menubtn">
      <button
        type="button"
        className={`btn btn--ghost btn--sm ${className}`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {Icon && <Icon size={15} />} {label}
      </button>

      {open && (
        <>
          <button
            type="button"
            className="kerp-menubtn__scrim"
            aria-label={`Close ${label} menu`}
            onClick={() => setOpen(false)}
          />
          <div className="kerp-menubtn__menu">
            {items
              .filter(Boolean)
              .map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={item.danger ? 'is-danger' : undefined}
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onClick();
                  }}
                >
                  <span>{item.label}</span>
                  {/* The count each option would act on. Stated because these
                      three options differ only in scope, and picking the wrong
                      one is not recoverable. */}
                  {item.hint != null && <span className="kerp-menubtn__hint">{item.hint}</span>}
                </button>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
