/**
 * Native-only shell behaviour: status bar, hardware back button, text selection.
 *
 * Three things a browser provides and a WebView does not. Neither Capacitor
 * plugin is imported at module scope — `@capacitor/status-bar` and
 * `@capacitor/app` exist only in the native build, and a static import would
 * pull them into the web bundle and throw there. Every call is wrapped too:
 * chrome that fails to configure must never stop the app from starting.
 */
import { isNativeApp } from '../utils/native.js';

/**
 * The status bar's two faces, matching `--bg` (light) and the `.kerp-dark`
 * body background in `global.css`. Keep these in step with that stylesheet —
 * a bar that is a shade off reads as a rendering bug rather than as chrome.
 */
const BAR = {
  light: { color: '#F4F6FB', style: 'LIGHT' },
  dark: { color: '#0B1120', style: 'DARK' },
};

/** The key `KamdhenuLayout` persists the theme under. Hand-synced with it. */
const THEME_KEY = 'kamdhenu_theme';

const savedThemeIsDark = () => {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false; // private mode / storage disabled — light is the default
  }
};

/**
 * Paint the status bar to match the app's CURRENT theme.
 *
 * This is where Kamdhenu differs from Task Pro. Task Pro has no dark theme, so
 * its bar is pinned light; Kamdhenu's is a user setting that can be toggled at
 * any moment, so the bar has to follow it — a dark app under a white bar is
 * exactly the mismatch that was reported.
 *
 * Exported because `KamdhenuLayout` calls it again whenever the toggle flips.
 * Safe to call on the web, where it is a no-op.
 */
export const applyStatusBarTheme = async (isDark) => {
  if (!isNativeApp()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    const next = isDark ? BAR.dark : BAR.light;
    // `Style.Light` means "light BACKGROUND, dark icons" — it reads backwards,
    // and `Style.Dark` is the one that produces white glyphs. So a light app
    // wants Style.Light and a dark app wants Style.Dark.
    await StatusBar.setStyle({ style: Style[next.style] });
    await StatusBar.setBackgroundColor({ color: next.color });
  } catch (err) {
    console.warn('[native] status bar theme skipped:', err?.message || err);
  }
};

/**
 * Stop the app drawing underneath the system bars.
 *
 * `targetSdkVersion` is 36, and from API 35 Android **enforces edge-to-edge**:
 * the app renders behind the status bar and `android:statusBarColor` is
 * ignored. Nothing in the CSS applied a top inset — every
 * `env(safe-area-inset-*)` rule here is bottom-only, for the fixed bottom nav —
 * so the header rendered under the clock.
 *
 * `setOverlaysWebView({overlay:false})` insets the WebView natively. Chosen
 * over adding `padding-top: env(safe-area-inset-top)` in CSS deliberately:
 * `env()` demonstrably works in this WebView (the bottom nav depends on it), so
 * doing both would double-pad wherever both took effect. Pick one.
 */
const setupStatusBar = async () => {
  try {
    const { StatusBar } = await import('@capacitor/status-bar');
    // Stop overlaying FIRST, so the colour lands on a bar that has its own
    // space rather than on a transparent strip.

    /*
     * OVERLAY, and the inset comes from CSS.
     *
     * This used to be `overlay: false`, which asks Android to inset the WebView
     * natively. That inset is computed ONCE and never revisited — so when the
     * status bar GROWS (an in-progress call banner, a screen-recording chip, a
     * folding phone changing display) the header slides underneath it. That is
     * the overlap reported on a Galaxy Fold and during a call, and it explains
     * why it only ever appeared on "some devices".
     *
     * `env(safe-area-inset-top)` is maintained by the system and updates as the
     * bar changes, so the header re-pads itself live. The rule lives in
     * `global.css` under `.native-app`, which means the browser build is
     * untouched. Do NOT re-add the native inset alongside it — the two stack
     * and double-pad, which is the trap the old comment warned about.
     */
    await StatusBar.setOverlaysWebView({ overlay: true });
  } catch (err) {
    console.warn('[native] status bar inset skipped:', err?.message || err);
  }
  // Boot straight into the saved theme rather than flashing light first.
  await applyStatusBarTheme(savedThemeIsDark());
};

/**
 * Is a dismissable overlay on screen?
 *
 * Every one of them already closes on Escape — the shared `Modal` (which backs
 * the form modal, the confirm dialog and the result dialog), the filter drawer,
 * the image annotator, and the mobile sidebar — so the back button reuses that
 * contract instead of each component needing to know about Android.
 */
const closeTopOverlay = () => {
  const overlay = document.querySelector(
    '.modal-overlay, .kerp-drawer__backdrop, .kerp-annot, .kerp-sidebar--open'
  );
  if (!overlay) return false;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return true;
};

/**
 * Make the hardware back button navigate instead of killing the app.
 *
 * `MainActivity` is a bare `BridgeActivity`, and with no `backButton` listener
 * registered Capacitor's default is to finish the activity — which is why one
 * press anywhere force-closed the app. Precedence, in order:
 *
 *   1. An open modal/drawer/annotator closes first. Backing out of a dialog
 *      should not also navigate the page underneath it.
 *   2. Otherwise go back through history.
 *   3. At the first screen, **minimize** rather than exit. `exitApp()` would
 *      reproduce the original complaint at the one place a user presses back
 *      by reflex; minimizing is what every other Android app does and leaves
 *      the session intact for the next launch.
 */
const setupBackButton = async () => {
  try {
    const { App } = await import('@capacitor/app');
    App.addListener('backButton', ({ canGoBack }) => {
      /*
       * The forced-update dialog swallows back entirely — it is not an overlay
       * to be closed. Without this the press would fall through to
       * `history.back()` (navigating the app invisibly underneath it) or to
       * `minimizeApp()`, and "forced" would mean "press back once".
       */
      if (document.querySelector('.kerp-update-gate')) return;
      if (closeTopOverlay()) return;
      if (canGoBack && window.history.length > 1) {
        window.history.back();
        return;
      }
      App.minimizeApp();
    });
  } catch (err) {
    console.warn('[native] back button setup skipped:', err?.message || err);
  }
};

/**
 * Tag `<html>` so the stylesheet can suppress long-press text selection.
 *
 * The rules live in `global.css` (`.native-app`) rather than here, so the
 * exceptions sit beside the components they protect.
 */
const markNativeDocument = () => {
  document.documentElement.classList.add('native-app');
};

/** Called once from `main.jsx`, before render. A no-op on the web. */
export const initAndroidShell = () => {
  if (!isNativeApp()) return;
  markNativeDocument();
  setupStatusBar();
  setupBackButton();
};
