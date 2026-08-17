/**
 * Force-update checks — TWO of them, and both are kept on purpose.
 *
 *   `checkForcedUpdate()`  the CONSOLE lane. Asks console.erpthemes.com which
 *                          build is current and whether older ones may still
 *                          run. Runs at launch, blocks the whole app.
 *   `checkAttendanceUpdate()`  the API lane. Asks our own backend, which
 *                          compares against KAMDHENU_GOOGLE_PLAY_VERSIONCODE in
 *                          `config/database.js`. Runs when attendance is
 *                          marked, and blocks that action only.
 *
 * The second exists because the first is not currently answering for this
 * package, and it could not simply be repaired and relied upon — an outdated
 * client writing attendance records is the thing that had to stop. Keeping both
 * means a build is blocked if EITHER says so, which is the safe direction.
 *
 * Native only in both cases: a browser has no installed version to compare
 * against, and no store page to send anyone to.
 *
 * EVERY FAILURE PATH RETURNS `null`, i.e. "no update required". A console
 * outage, a flight-mode launch, a 404 for an unregistered package or a reply
 * whose shape changed must never be able to lock a working app behind a dialog
 * nobody can dismiss. Locking users out is the expensive failure here, not
 * missing one update prompt.
 */

/** The package name is NOT hardcoded — it comes from the running build. */
const CONFIG_URL = (packageName) =>
  `https://console.erpthemes.com/api/apps/${encodeURIComponent(packageName)}/update-config`;

const STORE_URL = (packageName) =>
  `https://play.google.com/store/apps/details?id=${encodeURIComponent(packageName)}`;

/** A launch must not wait on this. Past the timeout the app simply opens. */
const TIMEOUT_MS = 6000;

/**
 * `App.getInfo()` gives the identity of the build that is actually installed:
 * `id` is the applicationId (so a package rename needs no change here) and
 * `build` is Android's versionCode, which is the integer the comparison must
 * use — `version` (versionName) is a marketing string and "1.0.10" sorts below
 * "1.0.9" under every string comparison.
 */
const currentBuild = async () => {
  const { App } = await import('@capacitor/app');
  const info = await App.getInfo();
  return {
    packageName: info?.id || '',
    versionName: info?.version || '',
    versionCode: Number.parseInt(info?.build, 10),
  };
};

/**
 * Resolves to `{ packageName, storeUrl, currentVersionName, latestVersionName,
 * reason }` when the user must update, or `null` when they need not.
 */
export const checkForcedUpdate = async () => {
  try {
    const app = await currentBuild();
    if (!app.packageName || !Number.isFinite(app.versionCode)) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let body;
    try {
      const res = await fetch(CONFIG_URL(app.packageName), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) return null; // 404 = this package is not registered yet
      body = await res.json();
    } finally {
      clearTimeout(timer);
    }

    const latestCode = Number(body?.latestVersionCode);
    if (!Number.isFinite(latestCode)) return null;

    // Two independent reasons to block, and they answer different questions.
    // `forceUpdate` is "there is a newer build and everyone must take it";
    // `minSupportedVersionCode` is "this build in particular is too old to be
    // allowed to run", which stays true even after the flag is turned off.
    const behind = latestCode > app.versionCode;
    const minCode = Number(body?.minSupportedVersionCode);
    const unsupported = Number.isFinite(minCode) && app.versionCode < minCode;

    if (!unsupported && !(body?.forceUpdate === true && behind)) return null;

    return {
      packageName: app.packageName,
      storeUrl: STORE_URL(app.packageName),
      currentVersionName: app.versionName,
      currentVersionCode: app.versionCode,
      latestVersionName: body?.latestVersionName || '',
      latestVersionCode: latestCode,
      reason: unsupported ? 'unsupported' : 'force',
    };
  } catch {
    return null;
  }
};

/**
 * THE API LANE — asked before attendance is marked.
 *
 * Sends the installed build to our own backend, which compares it against
 * `KAMDHENU_GOOGLE_PLAY_VERSIONCODE`. Resolves to the same shape
 * `checkForcedUpdate` returns (so `ForceUpdateDialog` renders either without
 * caring which lane produced it), or `null` when the build is current.
 *
 * `reason: 'attendance'` is what makes the dialog say *why* — "a newer version
 * is available" is true but unhelpful when the user has just pressed Mark IN
 * and nothing happened.
 *
 * WEB IS ALWAYS NULL. A browser has no installed build to be out of date, and
 * blocking the desktop ERP because a phone app is behind would be nonsense.
 *
 * EVERY FAILURE PATH RETURNS `null`, exactly as the console lane does. A worker
 * standing on a site with one bar of signal must not be told they cannot clock
 * in because a version check timed out — that turns our own outage into their
 * missing day's pay.
 */
export const checkAttendanceUpdate = async () => {
  try {
    const { isNativeApp } = await import('../utils/native.js');
    if (!isNativeApp()) return null;

    const app = await currentBuild();
    if (!app.packageName || !Number.isFinite(app.versionCode)) return null;

    const { kamdhenuApi } = await import('../api/client.js');
    const res = await kamdhenuApi.app.versionCheck({
      version: app.versionName,
      versionCode: app.versionCode,
    });
    if (!res?.updateRequired) return null;

    return {
      packageName: app.packageName,
      storeUrl: STORE_URL(app.packageName),
      currentVersionName: app.versionName,
      currentVersionCode: app.versionCode,
      latestVersionName: res.latestVersion || '',
      latestVersionCode: res.latestVersionCode ?? null,
      reason: 'attendance',
    };
  } catch {
    return null;
  }
};
