import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { kamdhenuApi } from '../api/client.js';

/**
 * Live counts for the nav badges, keyed by a nav entry's `countKey`.
 *
 * ONE REQUEST, NOT ONE PER BADGE. There is a single badge today (Equipment
 * Done) and this returns a map rather than a number so a second one is a key
 * here and a `countKey` in `kamdhenuNav.js`, not another fetch in the layout.
 *
 * `limit: 1` is the trick that makes it cheap: `/equipment-progress` computes
 * its `stats` block regardless of paging, so asking for one row buys the count
 * without pulling a page of records nobody is going to look at.
 *
 * WHEN IT REFETCHES. On mount, and on any move into or out of the equipment
 * screens — the only navigation that can follow a unit being marked done. A
 * request on every page in the portal to keep one badge current would cost more
 * than the badge is worth, and a badge that is briefly one behind is a smaller
 * problem than a portal that is slower everywhere.
 *
 * Every failure is swallowed: a missing badge is not worth an error, and the
 * page it points at works either way.
 */
const WATCHED_PREFIX = '/kamdhenu/equipment';

export function useKamdhenuNavCounts() {
  const { pathname } = useLocation();
  const [counts, setCounts] = useState({});

  // Collapses every non-equipment route to one value, so walking around the
  // rest of the portal changes nothing and fires no request.
  const trigger = pathname.startsWith(WATCHED_PREFIX) ? pathname : '';

  useEffect(() => {
    let cancelled = false;
    kamdhenuApi
      .equipmentProgress({ status: 'DONE', limit: 1 })
      .then((res) => {
        if (!cancelled) setCounts({ equipmentDone: res.stats?.done ?? null });
      })
      .catch(() => {
        /* a badge is not worth surfacing an error for */
      });
    return () => {
      cancelled = true;
    };
  }, [trigger]);

  return counts;
}
