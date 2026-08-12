import { useId, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import KamdhenuFooter from './components/KamdhenuFooter.jsx';
import { isNativeApp } from '../utils/native.js';
import { useDispatch, useSelector } from 'react-redux';
import OtpInput from '../components/OtpInput.jsx';
import { ArrowLeftIcon } from '../components/icons.jsx';
import {
  loginKamdhenuWithPassword,
  requestKamdhenuOtp,
  verifyKamdhenuOtp,
  requestKamdhenuMobileOtp,
  verifyKamdhenuMobileOtp,
  selectKamdhenuAdmin,
} from '../store/slices/kamdhenuAuthSlice.js';

const RESEND_SECONDS = 30;
const OTP_LENGTH = 4;
const MOBILE_LENGTH = 10;

/**
 * Digits only, ten of them — the form the account is actually keyed by.
 *
 * The country code is stripped BEFORE the cap, not after, so a pasted
 * "+91 98765 43210" lands as `9876543210` rather than `9198765432`. Slicing
 * first would silently produce a wrong number that looks perfectly valid, which
 * is worse than rejecting it. The server normalises to the last 10 digits
 * anyway (`utils/kamdhenuMobile.js`); this is so the user can SEE what will be
 * submitted, not a second source of truth.
 */
const cleanMobile = (raw) => {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length > MOBILE_LENGTH && digits.startsWith('91')) digits = digits.slice(2);
  // A trunk-prefixed "098765 43210".
  if (digits.length > MOBILE_LENGTH && digits.startsWith('0')) digits = digits.replace(/^0+/, '');
  return digits.slice(0, MOBILE_LENGTH);
};

/** The Kamdhenu Aviation K-wing mark (same original artwork as the landing
 *  page's `AviationLogo`, inlined as plain SVG so this page adds no MUI
 *  dependency to the portal bundle). */
function AviationMark({ size = 40 }) {
  // Unique per instance. This mark renders twice on the page (brand panel +
  // card) and the panel copy is `display:none` on mobile — with a shared
  // hardcoded id, the card's `url(#…)` resolved against the hidden copy's
  // gradient and the whole K painted as nothing, leaving a blank gap.
  const gradId = `${useId()}-kav`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Kamdhenu Aviation logo"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="48" x2="48" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0a4da3" />
          <stop offset="1" stopColor="#2196f3" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="12" fill="#ffffff" />
      <rect x="11" y="10" width="6.5" height="28" rx="2.5" fill={`url(#${gradId})`} />
      <path d="M19 24.5 L38.5 8.5 C40.5 7 42.5 8.8 41.2 10.9 L30 25.5 Z" fill={`url(#${gradId})`} />
      <path d="M23.5 23.4 L36.5 12.6 L34.6 15.2 L26.4 22.2 Z" fill="#ffffff" opacity="0.85" />
      <path d="M19 26.5 L28.5 26.5 L38 38.5 C39 39.8 37.6 41.4 36.2 40.5 L19 30 Z" fill={`url(#${gradId})`} opacity="0.92" />
    </svg>
  );
}

/** Aviation-branded panel matching the Kamdhenu Aviation landing page's
 *  light/blue theme — no Task Pro, ERP, or "admin" wording. */
function KamdhenuBrandPanel() {
  return (
    <aside className="auth__brand">
      <div className="brand__logo">
        <AviationMark />
        <span style={{ marginLeft: 10 }}>Kamdhenu&nbsp;Aviation</span>
      </div>
      <div className="brand__hero">
        <h1>Kamdhenu Aviation</h1>
        <p>Professional Aircraft Painting &amp; Aviation Surface Solutions.</p>
      </div>
    </aside>
  );
}

/** Mirrors `PlatformLogin.jsx` exactly (password-by-default, "Login with OTP
 *  instead" toggle, same OTP step/UI) for the fully separate Kamdhenu portal
 *  credential lane. No signup — the one admin account is seeded. */
export default function KamdhenuLogin() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  /*
   * ALREADY SIGNED IN -> STRAIGHT TO THE PANEL.
   *
   * `bootstrapKamdhenu()` has already hydrated the store from the stored token
   * by the time this renders, so reaching this screen with a live session means
   * the person followed a "Login" link that no longer applies to them — from
   * the public home page, a bookmark, or the browser's back button. Showing
   * them a sign-in form reads as "your session was lost" when nothing was lost
   * at all, which is exactly what was reported.
   *
   * An effect rather than a render-time <Navigate> so it cannot fight the
   * navigations the sign-in handlers below already perform on success.
   */
  const signedIn = useSelector(selectKamdhenuAdmin);
  useEffect(() => {
    if (signedIn) navigate('/kamdhenu/dashboard', { replace: true });
  }, [signedIn, navigate]);
  // On the Android/iOS app workers sign in with their MOBILE NUMBER + OTP —
  // most have no email, and typing one on site is a poor experience. The web
  // portal is unchanged: email + password, with the OTP toggle.
  const native = isNativeApp();
  const [mode, setMode] = useState(native ? 'mobile' : 'password'); // 'password' | 'otp' | 'mobile'
  const [step, setStep] = useState('start'); // 'start' | 'otp'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (step !== 'otp' || cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [step, cooldown]);

  // Brand the tab like the Kamdhenu Aviation landing page (same favicon).
  // Deliberately NOT restored on unmount — the whole /kamdhenu portal session
  // keeps the aviation branding after sign-in.
  useEffect(() => {
    document.title = 'Kamdhenu Aviation — Sign in';
    let link = document.querySelector('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = '/kamdhenu-aviation-favicon.svg';
    link.type = 'image/svg+xml';
  }, []);

  const switchMode = (next) => {
    setMode(next);
    setStep('start');
    setError('');
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await dispatch(loginKamdhenuWithPassword({ email: email.trim(), password })).unwrap();
      navigate('/kamdhenu/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Incorrect email or password');
    } finally {
      setLoading(false);
    }
  };

  const requestCode = async (e) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      await dispatch(requestKamdhenuOtp(email.trim())).unwrap();
      setCooldown(RESEND_SECONDS);
      setCode('');
      setStep('otp');
    } catch (err) {
      setError(err.message || 'Could not send the code');
    } finally {
      setLoading(false);
    }
  };

  const verify = async (finalCode) => {
    setError('');
    setLoading(true);
    try {
      await dispatch(verifyKamdhenuOtp({ email: email.trim(), code: finalCode })).unwrap();
      navigate('/kamdhenu/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Incorrect code');
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const requestMobileCode = async (e) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      await dispatch(requestKamdhenuMobileOtp(mobile.trim())).unwrap();
      setCooldown(RESEND_SECONDS);
      setCode('');
      setStep('otp');
    } catch (err) {
      setError(err.message || 'Could not send the code');
    } finally {
      setLoading(false);
    }
  };

  const verifyMobile = async (finalCode) => {
    setError('');
    setLoading(true);
    try {
      await dispatch(verifyKamdhenuMobileOtp({ mobile: mobile.trim(), code: finalCode })).unwrap();
      navigate('/kamdhenu/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Incorrect code');
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const handleCodeChange = (next) => {
    setCode(next);
    setError('');
    if (next.length === OTP_LENGTH) (mode === 'mobile' ? verifyMobile : verify)(next);
  };

  const handleOtpSubmit = (e) => {
    e.preventDefault();
    if (code.length >= OTP_LENGTH) (mode === 'mobile' ? verifyMobile : verify)(code);
  };

  const onOtpStep = mode !== 'password' && step === 'otp';
  const onSubmit =
    mode === 'password'
      ? submitPassword
      : onOtpStep
        ? handleOtpSubmit
        : mode === 'mobile'
          ? requestMobileCode
          : requestCode;

  return (
    <div className="auth kav-auth">
      {/* Way back to the public site. Hidden in the native app, which has no
          marketing home to return to — login IS its first screen there. */}
      {!isNativeApp() && (
        <button
          type="button"
          className="kav-auth__back"
          onClick={() => navigate('/')}
          aria-label="Back to home"
        >
          <ArrowLeftIcon size={16} /> Home
        </button>
      )}
      <KamdhenuBrandPanel />
      <div className="auth__panel">
        <form className="auth__card" onSubmit={onSubmit} noValidate>
          {/* The mark alone — it *is* the brand here, and the wordmark it
              replaced only repeated what the panel beside it already says. */}
          <div className="kav-auth__logo">
            <AviationMark size={56} />
          </div>

          <h2 className="auth__title">
            {onOtpStep ? (mode === 'mobile' ? 'Enter the code' : 'Check your email') : 'Sign in'}
          </h2>
          <p className="auth__subtitle">
            {mode === 'password'
              ? 'Enter your email and password to sign in.'
              : mode === 'mobile'
                ? step === 'start'
                  ? "Enter your mobile number and we'll send you a sign-in code."
                  : (
                    <>
                      We sent a verification code to <span className="verify__email">{mobile}</span>.
                    </>
                  )
                : step === 'start'
                  ? "Enter your email and we'll send you a sign-in code."
                  : (
                    <>
                      We sent a verification code to <span className="verify__email">{email}</span>.
                    </>
                  )}
          </p>

          {error && <div className="alert alert--error">{error}</div>}

          {onOtpStep ? (
            <>
              <OtpInput value={code} onChange={handleCodeChange} length={OTP_LENGTH} disabled={loading} />
              <div className="verify__meta">
                <button type="button" className="link-btn" onClick={() => setStep('start')}>
                  ← Change {mode === 'mobile' ? 'number' : 'email'}
                </button>
                {cooldown > 0 ? (
                  <span>Resend in {cooldown}s</span>
                ) : (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={mode === 'mobile' ? requestMobileCode : requestCode}
                  >
                    Resend code
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              {mode === 'mobile' ? (
                <div className="field">
                  <label className="field__label" htmlFor="mobile">Mobile number</label>
                  <input
                    id="mobile"
                    className="input"
                    // `tel` brings up the phone keypad. `numeric` rather than
                    // `tel` for inputMode so the keypad has no +, * or # keys —
                    // none of them can survive `cleanMobile`, and offering a key
                    // that does nothing reads as the field being broken.
                    type="tel"
                    inputMode="numeric"
                    maxLength={MOBILE_LENGTH}
                    placeholder="10-digit mobile number"
                    autoComplete="tel"
                    autoFocus
                    value={mobile}
                    // Filtered on the way IN rather than checked on submit, so a
                    // stray letter simply never appears — there is nothing to
                    // read an error about and nothing to go back and delete.
                    onChange={(e) => setMobile(cleanMobile(e.target.value))}
                  />
                  {/* Only once they have started: a counter under an empty
                      field is nagging, under a half-typed one it is help. */}
                  {mobile.length > 0 && mobile.length < MOBILE_LENGTH && (
                    <span className="field__hint">
                      {MOBILE_LENGTH - mobile.length} more digit{MOBILE_LENGTH - mobile.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              ) : (
              <>
              <div className="field">
                <label className="field__label" htmlFor="email">Email</label>
                <input
                  id="email"
                  className="input"
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {mode === 'password' && (
                <div className="field">
                  <label className="field__label" htmlFor="password">Password</label>
                  <input
                    id="password"
                    className="input"
                    type="password"
                    placeholder="Your password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}
              </>
              )}
            </>
          )}

          {!onOtpStep && (
            <button
              className="btn"
              type="submit"
              // A short number can only ever come back "no account found", so the
              // button waits for all ten rather than spending a round trip to
              // say what the field already knows.
              disabled={loading || (mode === 'mobile' && mobile.length !== MOBILE_LENGTH)}
              style={{ marginTop: 6 }}
            >
              {loading ? <span className="spinner" /> : mode === 'password' ? 'Continue' : 'Send code'}
            </button>
          )}

          {onOtpStep && (
            <div style={{ marginTop: 22 }}>
              <button className="btn" type="submit" disabled={loading || code.length < OTP_LENGTH}>
                {loading ? <span className="spinner" /> : 'Verify & sign in'}
              </button>
            </div>
          )}

          {!onOtpStep && (
            <p className="auth__foot">
              {mode === 'mobile' ? (
                // Kept on the app as an escape hatch: the admin account signs
                // in by email and has no mobile number on file, so removing
                // this outright would lock them out of the app entirely.
                <button type="button" className="link-btn" onClick={() => switchMode('password')}>
                  Sign in with email instead
                </button>
              ) : mode === 'password' ? (
                <button type="button" className="link-btn" onClick={() => switchMode(native ? 'mobile' : 'otp')}>
                  {native ? 'Sign in with mobile number' : 'Login with OTP instead'}
                </button>
              ) : (
                <button type="button" className="link-btn" onClick={() => switchMode('password')}>
                  Login with password instead
                </button>
              )}
            </p>
          )}

          <KamdhenuFooter label="Powered by" className="kerp-footer--inline" />
        </form>
      </div>
    </div>
  );
}
