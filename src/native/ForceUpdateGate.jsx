import { useEffect, useState } from 'react';
import { checkForcedUpdate } from './updateConfig.js';
import ForceUpdateDialog from './ForceUpdateDialog.jsx';

/**
 * Blocks the app at launch when the installed build is no longer allowed to run.
 *
 * Renders `children` immediately and layers the dialog on top once the check
 * comes back — the launch never waits on the network, so a slow console does
 * not become a slow app.
 *
 * This is the CONSOLE lane (console.erpthemes.com). The second lane — our own
 * `POST /kamdhenu/app/version-check` — is not checked here on purpose: it is
 * enforced at the moment attendance is marked, so a build that is merely behind
 * can still be used to look at data while the user updates. Both exist and both
 * block; see `updateConfig.js`.
 *
 * NO `onClose` IS PASSED. At launch there is nothing else to do in the app, so
 * the dialog is genuinely final — unlike the attendance check, which blocks one
 * action rather than the whole app.
 */
export default function ForceUpdateGate({ children }) {
  const [update, setUpdate] = useState(null);

  useEffect(() => {
    let cancelled = false;
    checkForcedUpdate().then((u) => !cancelled && u && setUpdate(u));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {children}
      <ForceUpdateDialog update={update} />
    </>
  );
}
