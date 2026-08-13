import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
// The SHELL breakpoint (900). The caller's own button row carries
// `hide-on-mobile`, which is declared inside the 900 block — so keyed off 720
// a detail page had no Edit or Delete anywhere between 721px and 900px.
import { useKerpIsShellMobile } from './KamdhenuDataTable.jsx';

/**
 * Publishes a detail page's actions (Edit, Delete, Print…) into the shared
 * mobile header, on the right.
 *
 * Same `#kerp-header-actions` portal target `KamdhenuHeaderActions` uses for
 * search and filter icons — the layout stays unaware of which page is mounted.
 *
 * Mobile only: on desktop the page keeps its own buttons in the page head,
 * where there is room for labelled buttons and no reason to hide them behind
 * icons. So callers render BOTH — this component for the header, and their
 * normal `hide-on-mobile` button row for desktop.
 */
export default function KamdhenuPageActions({ children }) {
  const isMobile = useKerpIsShellMobile();
  const [host, setHost] = useState(null);

  // The slot belongs to the layout, which mounts first, but the node only
  // exists after that first paint — hence an effect rather than a ref.
  useEffect(() => {
    setHost(document.getElementById('kerp-header-actions'));
  }, []);

  if (!isMobile || !host) return null;
  return createPortal(children, host);
}
