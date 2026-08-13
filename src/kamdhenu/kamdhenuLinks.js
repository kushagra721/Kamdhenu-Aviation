/**
 * The company's public pages on kamdhenupaints.com.
 *
 * ONE list, consumed by BOTH surfaces — the marketing site's footer and the
 * ERP's More page. A legal URL that is right in one place and stale in the
 * other is worse than not having it at all, and the privacy policy in
 * particular has to match what is filed on the Play Store listing.
 *
 * Every one of these leaves the app. On Android that is handled by Capacitor,
 * not by us: `Bridge#launchIntent` sees a host that is neither the app's own
 * nor in `server.allowNavigation` (which this app does not configure) and fires
 * an ACTION_VIEW intent, so the page opens in the device browser rather than
 * inside the WebView. On the web the `target="_blank"` opens a normal tab.
 */
export const COMPANY_LINKS = [
  { key: 'privacy', label: 'Privacy Policy', url: 'https://www.kamdhenupaints.com/privacy-policy' },
  { key: 'terms', label: 'Terms & Conditions', url: 'https://www.kamdhenupaints.com/terms-and-conditions' },
  { key: 'contact', label: 'Contact Us', url: 'https://www.kamdhenupaints.com/contact' },
  { key: 'about', label: 'About Us', url: 'https://www.kamdhenupaints.com/about#business-model' },
];

export const companyLink = (key) => COMPANY_LINKS.find((l) => l.key === key);
