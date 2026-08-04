/**
 * Marks the document while the on-screen keyboard is open.
 *
 * `adjustResize` in the Android manifest shrinks the WebView, but that alone
 * isn't enough: this app has a **fixed** bottom nav and reserves 88px of
 * padding for it, so when the viewport halves, the bar and its gutter eat most
 * of what's left and the form looks crushed — the "messy and congested" state.
 *
 * `visualViewport` is the reliable signal. It reports the area actually visible
 * to the user, so `window.innerHeight - visualViewport.height` is the space the
 * keyboard is occupying — on Android WebView, iOS Safari and mobile Chrome
 * alike. No Capacitor plugin needed, and it works in a plain mobile browser
 * too, which a plugin would not.
 *
 * Sets:
 *   - `data-keyboard="open"` on <html> — CSS hides the bottom bar and drops the
 *     reserved padding while it's set.
 *   - `--kb-inset` — the keyboard's height, for anything that needs to sit just
 *     above it.
 *
 * A threshold is used rather than "any shrink" because the URL bar collapsing
 * on scroll also shrinks the visual viewport, by ~60-100px. 140px is well above
 * that and well below any real keyboard.
 */
const KEYBOARD_MIN_INSET = 140;

export const initKeyboardInset = () => {
  const vv = window.visualViewport;
  if (!vv) return () => {};

  const root = document.documentElement;

  const apply = () => {
    // `offsetTop` matters when the page is scrolled within a pinch-zoomed
    // viewport; without it the inset reads high and the bar flickers away.
    const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    const open = inset >= KEYBOARD_MIN_INSET;
    if (open) {
      root.setAttribute('data-keyboard', 'open');
      root.style.setProperty('--kb-inset', `${Math.round(inset)}px`);
    } else {
      root.removeAttribute('data-keyboard');
      root.style.removeProperty('--kb-inset');
    }
  };

  vv.addEventListener('resize', apply);
  vv.addEventListener('scroll', apply);
  apply();

  return () => {
    vv.removeEventListener('resize', apply);
    vv.removeEventListener('scroll', apply);
    root.removeAttribute('data-keyboard');
    root.style.removeProperty('--kb-inset');
  };
};
