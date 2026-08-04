import { createPortal } from 'react-dom';
import { PlusIcon } from '../../components/icons.jsx';

/**
 * Mobile create button. Replaces the top-of-page "Create X" button on list
 * screens, staying reachable while the list scrolls.
 *
 * Portaled to <body> (same fixed-position reason as the drawer) and sits above
 * the bottom nav via CSS. Hidden on desktop, where the inline button remains —
 * so callers can render it unconditionally.
 */
export default function KamdhenuFab({ onClick, label = 'Create', Icon = PlusIcon }) {
  return createPortal(
    <button type="button" className="kerp-fab" onClick={onClick} aria-label={label} title={label}>
      <Icon size={22} />
    </button>,
    document.body
  );
}
