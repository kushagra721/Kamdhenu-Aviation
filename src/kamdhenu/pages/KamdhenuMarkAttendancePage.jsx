import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { kamdhenuApi } from '../../api/client.js';
import KamdhenuListPage from '../components/KamdhenuListPage.jsx';
import KamdhenuDataTable from '../components/KamdhenuDataTable.jsx';
import KamdhenuAttendanceStats from '../components/KamdhenuAttendanceStats.jsx';
import KamdhenuImagePicker from '../components/KamdhenuImagePicker.jsx';
import KamdhenuResultDialog from '../components/KamdhenuResultDialog.jsx';
import KamdhenuPunchResult from '../components/KamdhenuPunchResult.jsx';
import KamdhenuMemberPickerModal from '../components/KamdhenuMemberPickerModal.jsx';
import Modal from '../../components/Modal.jsx';
import { selectKamdhenuAdmin } from '../../store/slices/kamdhenuAuthSlice.js';
import { scanFace, liveScanFace, base64ToFile } from '../../native/faceScanner.js';
import { isCancel } from '../components/kamdhenuCapture.js';
import { currentPosition, formatCoords, directionsUrl } from '../../utils/geolocation.js';
import { checkAttendanceUpdate } from '../../native/updateConfig.js';
import ForceUpdateDialog from '../../native/ForceUpdateDialog.jsx';
import { primeAudio, playPunchTone, playErrorTone } from '../../utils/feedback.js';
import { stampPhoto } from '../../utils/stampPhoto.js';
import { isNativeApp } from '../../utils/native.js';
import { CameraIcon, CheckIcon, PlusIcon } from '../../components/icons.jsx';

const time = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

/**
 * A refusal that came from the SITE'S GEOFENCE, turned into what a dialog needs.
 *
 * The server refuses a punch made more than `radiusMetres` from a site that has
 * coordinates, and sends back both the distance and the site's own point. Both
 * halves matter: the distance is what tells a worker whether they are in the
 * wrong building or the wrong town, and the point is where "Directions" goes —
 * taken from the refusal rather than looked up here, so the place they navigate
 * to is exactly the one the refusal was measured against.
 *
 * Returns null for every other kind of error, so callers fall through to their
 * ordinary handling.
 */
const geofenceRefusal = (err) => {
  const f = err?.fields;
  if (!f?.outsideGeofence && !f?.locationRequired) return null;
  return {
    title: f.locationRequired ? 'Location needed' : 'Too far from the site',
    message: err.message,
    // Only offered when there is somewhere to go. A site with no coordinates
    // cannot produce this error at all, but a malformed payload could.
    href: directionsUrl(f.site?.lat, f.site?.lng),
  };
};

/**
 * "12 August 2026, 10:23 AM" — the whole moment, for a record somebody keeps.
 *
 * The two halves use different locales on purpose: `en-IN` gives the day-first
 * date this ERP reads everywhere else, while `en-US` is what reliably renders
 * an uppercase AM/PM (several ICU builds emit "am"/"pm" for `en-IN`, and one
 * lowercase meridiem in a column of uppercase ones looks like a bug).
 */
const dateTime = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const clock = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${date}, ${clock}`;
};

/**
 * One punch, in full: when it happened and where.
 *
 * Renders nothing at all when the punch has not happened — an "Marked OUT —"
 * row with an em dash in it is a worse answer than the absence of the row,
 * which already says the same thing.
 *
 * The address is shown as "Not available" rather than omitted when there are
 * coordinates but no resolved address: the location IS recorded, and silently
 * dropping the line would suggest otherwise.
 */
function PunchEntry({ label, at, location }) {
  if (!at) return null;
  const coords = location ? formatCoords(location.lat, location.lng) : null;
  return (
    <div className="kerp-punchlog__entry">
      <span className={`kerp-punchlog__tag kerp-punchlog__tag--${label.toLowerCase().includes('in') ? 'in' : 'out'}`}>
        {label}
      </span>
      <span className="kerp-punchlog__when">{dateTime(at)}</span>
      {coords ? (
        <>
          <span className="kerp-punchlog__row">
            <span className="kv__k">Latitude</span>
            <span className="kv__v kerp-punchlog__num">{location.lat.toFixed(6)}</span>
          </span>
          <span className="kerp-punchlog__row">
            <span className="kv__k">Longitude</span>
            <span className="kv__v kerp-punchlog__num">{location.lng.toFixed(6)}</span>
          </span>
          <span className="kerp-punchlog__row">
            <span className="kv__k">Address</span>
            <span className="kv__v">{location.address || 'Not available'}</span>
          </span>
        </>
      ) : (
        <span className="kerp-punchlog__none">Location was not available.</span>
      )}
    </div>
  );
}

/**
 * MARKED ATTENDANCE — one page, two flows, decided by the signed-in role.
 *
 * SUPERVISOR / ADMIN: a searchable list of their site's workers, read-only.
 * MARKING HAPPENS THROUGH THE TOP-RIGHT "Mark In" BUTTON, not from a per-row
 * control. One entry point rather than a button repeated down every row: the
 * picker already searches, already knows each member's next action, and
 * already handles the unenrolled case — a row button duplicated all of that in
 * a column too narrow to say anything useful on a phone.
 *
 * WORKER (MEMBER tier — Painter, Mason…): no list at all. Their own card, a
 * photo, and one button. They cannot select anybody else, and the API ignores
 * a posted `userId` for this tier, so there is nothing to bypass.
 *
 * `nextAction` comes from the server ('IN' | 'OUT' | 'DONE'), so the page never
 * works out which button to draw and can never offer a second IN.
 *
 * WEB MARKS DIRECTLY, ANDROID MATCHES THE FACE FIRST. On the web there is no
 * camera worth using and a supervisor is standing in front of the person, so
 * the punch goes straight through and is recorded as SUPERVISOR. In the app the
 * SELECTED member's face is scanned and checked against *their* enrolment —
 * never the supervisor's — and the record says FACE. The server enforces both:
 * a descriptor that arrives is always verified against the member the punch is
 * for, and an unenrolled member is refused outright.
 */
export default function KamdhenuMarkAttendancePage() {
  const navigate = useNavigate();
  const admin = useSelector(selectKamdhenuAdmin);
  // Anyone who is not ADMIN or SUPERVISOR marks only their own attendance —
  // the tier the token carries, not the free-text job title beside it.
  // The `!!admin` guard keeps the pre-session render on the supervisor branch,
  // which is where it has always been — an unresolved account must not briefly
  // paint somebody the self-service screen.
  const isWorker = !!admin && admin.role !== 'ADMIN' && admin.role !== 'SUPERVISOR';
  // Read once: the face scanner and the camera only exist in the app, so this
  // decides which of the two flows every branch below renders.
  const native = isNativeApp();

  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [picking, setPicking] = useState(false);
  // The daily bundle already carries this — the page simply used to discard it.
  const [summary, setSummary] = useState(null);
  // The one-tap face scan (Android only) — see `scanAndPunch`.
  const [scanning, setScanning] = useState(false);
  const [punch, setPunch] = useState(null);
  /*
   * The supervisor/admin kiosk now ASKS which way round before the camera
   * opens. It used to scan straight away and let the server derive the
   * direction from the worker's own record, which is still what happens — the
   * choice rides along as `expect`, an assertion, so choosing OUT for somebody
   * who never marked in is refused and named rather than quietly written as an
   * IN. Stating the intent up front is also what makes that refusal legible:
   * "has not marked in yet" only means something if you asked for OUT.
   */
  const [choosing, setChoosing] = useState(false);
  /*
   * A ref, not the `scanning` state, guards re-entry. State is applied on the
   * next render, so two taps in the same tick both read `false` and both open
   * the scanner — and a double punch is exactly what this feature must not do.
   * `scanning` stays as the flag the busy overlay renders from.
   */
  const scanningRef = useRef(false);
  /*
   * THE SECOND FORCE-UPDATE LANE. `checkAttendanceUpdate` asks our own API
   * whether this build is still allowed to write attendance; when it is not,
   * this holds what the dialog renders and no punch is attempted.
   *
   * Held here rather than in a launch-time gate on purpose: an outdated build
   * can still be used to LOOK at attendance while the user updates, and taking
   * the whole app away for that would be a heavier answer than the problem.
   */
  const [blocked, setBlocked] = useState(null);
  /*
   * A block is cached for the session; a pass is NOT.
   *
   * Once we know the build is behind, that cannot change without a reinstall,
   * which restarts the app — so re-asking on every tap is pure noise. A null
   * answer, though, is ambiguous: it means "current" AND "the check could not
   * be made", so it must be retried rather than remembered as an all-clear.
   */
  const blockedRef = useRef(null);

  /** One request per render of this page — the daily bundle already carries
   *  every worker's punch state, so there is no per-row lookup. */
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isWorker) {
        const res = await kamdhenuApi.attendance.today();
        setMe(res);
      } else {
        const res = await kamdhenuApi.attendance.daily({ q: search || undefined, page, pageSize: 20 });
        setRows(res.records || []);
        setSummary(res.summary || null);
        setTotalPages(res.pagination?.totalPages || 1);
        setTotal(res.pagination?.total || 0);
      }
    } catch (err) {
      setError(err.message || 'Could not load attendance');
    } finally {
      setLoading(false);
    }
  }, [isWorker, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  const nextFor = (r) => (!r.inAt ? 'IN' : !r.outAt ? 'OUT' : 'DONE');

  /**
   * May this build mark attendance? Called before every punch.
   *
   * Returns true to proceed. When it returns false the update dialog is already
   * on screen, so callers just stop — there is nothing further to report.
   *
   * On the web it always passes: a browser has no installed build to be out of
   * date. So does a device that could not reach the check, which is the same
   * bias every other path in `updateConfig.js` takes — an outage of ours must
   * not become a worker's missing day's pay.
   */
  const allowedToMark = useCallback(async () => {
    if (blockedRef.current) {
      setBlocked(blockedRef.current);
      return false;
    }
    const update = await checkAttendanceUpdate();
    if (!update) return true;
    blockedRef.current = update;
    setBlocked(update);
    return false;
  }, []);

  /**
   * Mark a punch.
   *
   * `capture` is what the camera produced, when there was one:
   *
   *   { file }                              a plain photo — the WEB path, which
   *                                         has no face model, so the punch is
   *                                         logged as SELFIE / SUPERVISOR.
   *   { file, descriptor, descriptorMirrored }
   *                                         the ALIGNED SCANNER's output — the
   *                                         descriptor is already computed, so
   *                                         nothing here re-scans the image.
   *
   * The descriptor arrives ready rather than being derived from `file` because
   * the scanner embeds the FULL-RESOLUTION still before downscaling it for
   * upload; re-scanning the uploaded copy would measure a different picture.
   *
   * Both mirror orientations go up when they exist — the enrolment and the
   * probe can come from opposite lenses, and the server takes whichever is
   * nearer. See `embedSingleFace` on the native side.
   */
  const mark = async (userId, direction, capture = null) => {
    // The backstop for every lane that writes: `markSelected` also checks
    // before opening its camera, but this is the one no path can skip.
    if (!(await allowedToMark())) return;
    const file = capture?.file || null;
    setBusyId(userId || 'me');
    setError('');
    try {
      const faceDescriptor = capture?.descriptor
        ? JSON.stringify(capture.descriptor)
        : file ? JSON.stringify(await scanFace(file)) : undefined;
      const res = await kamdhenuApi.attendance.mark({
        userId,
        direction,
        photo: file || undefined,
        faceDescriptor,
        faceDescriptorMirrored: capture?.descriptorMirrored
          ? JSON.stringify(capture.descriptorMirrored)
          : undefined,
      });
      setPhoto(null);
      setPicking(false);
      setResult({
        tone: 'success',
        title: `Marked ${direction}`,
        message: `${direction === 'IN' ? 'In' : 'Out'} at ${time(res.attendance?.[direction === 'IN' ? 'inAt' : 'outAt'])}.`,
      });
      await load();
    } catch (err) {
      // Dropping the camera is a decision, not a failure — say nothing.
      if (isCancel(err)) return;
      /*
       * The server flags an unenrolled member distinctly from a mismatch, so
       * the dialog can offer the one action that actually helps rather than a
       * dead end. `fields` is where `ApiError`'s details land in the client.
       */
      // Too far from the site (or no fix at a geofenced one) — the distance is
      // in the message and Directions is the way out of it.
      const geo = geofenceRefusal(err);
      if (geo) {
        setResult({ tone: 'error', title: geo.title, message: geo.message, href: geo.href });
        return;
      }
      const notRegistered = err.fields?.faceNotRegistered;
      setResult({
        tone: 'error',
        title: notRegistered ? 'Face is not registered' : 'Could not mark attendance',
        message: notRegistered
          ? 'Face is not registered. Please register the face before marking attendance.'
          : err.message,
        action: notRegistered ? { label: 'Register face', to: '/kamdhenu/attendance/faces' } : null,
      });
    } finally {
      setBusyId(null);
    }
  };

  /**
   * The supervisor's top-right action: pick a member, then punch them.
   *
   * On Android this now opens the SAME ALIGNED SCANNER as the one-tap punch —
   * it used to open the system camera through `nativePhoto`, which took
   * whatever was in front of the lens at whatever distance, angle and light.
   * That is the capture path that produced faces the server could not match,
   * and it was the last one left unguarded.
   *
   * Either way the id sent is the SELECTED member's: the attendance belongs to
   * them, never to the supervisor holding the phone, and the server verifies
   * the descriptor against that member specifically (1:1) rather than searching
   * the roster.
   */
  const markSelected = async (member, direction) => {
    const id = member.userId || member.id;
    if (!native) {
      await mark(id, direction);
      return;
    }
    // Checked BEFORE the camera opens, not only in `mark`: asking somebody to
    // stand a worker in front of a lens and then refusing the punch is a worse
    // way to say the same thing.
    if (!(await allowedToMark())) return;
    setBusyId(id);
    try {
      const scan = await liveScanFace({ title: `${member.name || 'Mark'} — ${direction}` });
      setBusyId(null);
      // Backing out of the camera is a decision, not a failure.
      if (!scan) return;
      await mark(id, direction, {
        file: base64ToFile(scan.photo),
        descriptor: scan.descriptor,
        descriptorMirrored: scan.descriptorMirrored,
      });
    } catch (err) {
      setBusyId(null);
      if (isCancel(err)) return;
      setResult({ tone: 'error', title: 'Could not open the camera', message: err.message });
    }
  };

  /**
   * ONE-TAP FACE PUNCH — the camera does the work.
   *
   * Tap once and the live scanner opens; it watches, fires by itself when a
   * face is properly framed, and the punch follows. There is no shutter to
   * press and no photo to approve — those were three deliberate actions
   * standing in front of a question the camera could answer on its own.
   *
   * The app asserts NOTHING beyond that: it sends the embedding and the
   * position, and the server decides **who** (by matching against the members
   * this actor may punch for) and **which way** (from that member's own row for
   * today). No member to pick, no In/Out to choose.
   *
   * The position is requested WHILE the scanner is open, so the fix is usually
   * already in hand by the time a face is captured. It resolves to null rather
   * than failing, so a punch is never blocked by a missing fix.
   *
   * WEB IS UNTOUCHED — `markSelected`'s pick-a-member flow still applies there,
   * because a browser has no face model whose vectors could be compared with
   * the enrolments already on file.
   *
   * `expect` is the button a WORKER pressed ('IN' | 'OUT'), and it is sent as an
   * ASSERTION for the server to check, never as the direction to write. Their
   * screen has two buttons; the supervisor's kiosk has one and sends nothing.
   */
  const scanAndPunch = useCallback(async (expect = null) => {
    // A second tap while the scanner is open would launch it twice and, worse,
    // could land two punches for the same person. The scanner has its own guard
    // against re-firing; this is the one for the button.
    if (scanningRef.current) return;
    /*
     * THE VERSION CHECK COMES FIRST, before the camera and before the guard is
     * set. A build that may not write attendance should not open a scanner at
     * all — the refusal would otherwise arrive after the face had been
     * captured, which reads as the scan having failed.
     */
    if (!(await allowedToMark())) return;
    scanningRef.current = true;
    /*
     * Unlock audio HERE, inside the tap.
     *
     * Autoplay policy only permits sound after a user gesture, and by the time
     * the punch succeeds this has been through a full-screen camera activity
     * and a network round trip — far too late to count as one. Priming at the
     * tap is what makes the confirmation tone at the end actually audible.
     */
    primeAudio();
    // Held here so a failure path can still show the frame that was captured —
    // "no face registered" is far more useful next to the photo of whoever was
    // standing at the camera. Ownership passes to the dialog on success.
    let objectUrl = null;
    try {
      const scan = await liveScanFace();
      if (!scan) return; // backed out of the scanner

      setScanning(true);
      // Null when the frame did not come back. The punch still goes ahead —
      // the descriptor is what marks attendance; the photo is evidence attached
      // to it, and losing the evidence must not lose the punch.
      const file = base64ToFile(scan.photo);
      objectUrl = file ? URL.createObjectURL(file) : null;

      /*
       * THE SCANNER'S OWN FIX FIRST, taken while it was the foreground activity
       * — see `liveScanFace`. `currentPosition()` is only the fallback, for a
       * device where the native providers gave nothing; by then the WebView is
       * back in front, so it can actually complete.
       */
      const position = scan.lat !== null && scan.lng !== null
        ? { lat: scan.lat, lng: scan.lng }
        : await currentPosition();

      /*
       * STAMP THE PHOTO BEFORE IT LEAVES THE DEVICE.
       *
       * The address comes from the server's own geocoder rather than a second
       * one here, so the line printed across the picture is the same string the
       * punch will store — a photo whose stamp disagreed with the record would
       * be worse than one with no stamp at all.
       *
       * Both steps are best effort. A geocoder timeout drops the address line
       * and keeps the coordinates; a canvas failure returns the original frame.
       * Neither may cost the punch its evidence.
       */
      let address = null;
      if (position) {
        try {
          const geo = await kamdhenuApi.attendance.geocode({ lat: position.lat, lng: position.lng });
          address = geo?.address || null;
        } catch {
          address = null;
        }
      }
      const stamped = file
        ? await stampPhoto(file, { lat: position?.lat, lng: position?.lng, address, at: new Date() })
        : null;
      if (stamped && stamped !== file) {
        // The dialog shows what was actually uploaded, so the object URL has to
        // follow the stamped frame rather than the original.
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(stamped);
      }

      const res = await kamdhenuApi.attendance.punch({
        photo: stamped || file || undefined,
        faceDescriptor: JSON.stringify(scan.descriptor),
        // Both orientations; the server takes whichever is closer. See
        //  — enrolment and identification come from opposite
        // lenses, so one of the two is always the mirror of the other.
        faceDescriptorMirrored: scan.descriptorMirrored ? JSON.stringify(scan.descriptorMirrored) : undefined,
        lat: position?.lat,
        lng: position?.lng,
        expect: expect || undefined,
      });

      /*
       * Sound first, dialog second — and NOT awaited.
       *
       * The worker is looking at the camera, not the screen, and is already
       * lowering the phone by the time the result panel paints. The tone is
       * what tells them it landed, so it should not wait on a render; rising
       * for IN, falling for OUT, so a supervisor at a gate hears which.
       */
      playPunchTone(res.direction);

      // Which timestamp and which location belong to THIS punch depends on the
      // direction the server chose, so both are read through it.
      const inbound = res.direction === 'IN';
      setPunch({
        tone: 'success',
        title: `Marked ${res.direction}`,
        worker: res.worker,
        direction: res.direction,
        at: inbound ? res.attendance?.inAt : res.attendance?.outAt,
        location: inbound ? res.attendance?.inLocation : res.attendance?.outLocation,
        photoUrl: objectUrl,
        photoStamped: Boolean(stamped && stamped !== file),
      });
      objectUrl = null;
      await load();
    } catch (err) {
      // Backing out of the camera is a decision, not a failure.
      if (isCancel(err)) return;
      /*
       * A refusal gets its own tone, because adding one only to success makes
       * silence ambiguous: at arm's length a worker who hears nothing cannot
       * tell "not recognised" from "the sound is off", and that is exactly when
       * they walk away believing they clocked in.
       */
      playErrorTone();
      /*
       * TOO FAR FROM THE SITE. Its own branch because the answer is not "try
       * again" — it is "go to the site", and the dialog can offer exactly that.
       * The photo still rides along: it is the frame that was captured, and
       * seeing it beside "you are 4.2 km away" is what makes the refusal
       * legible rather than mysterious.
       */
      const geo = geofenceRefusal(err);
      if (geo) {
        setPunch({
          tone: 'error',
          title: geo.title,
          message: geo.message,
          photoUrl: objectUrl,
          actionHref: geo.href,
          actionLabel: geo.href ? 'Directions' : null,
        });
        objectUrl = null;
        return;
      }
      const notRegistered = err.fields?.faceNotRegistered;
      /*
       * A refused match reports HOW FAR OFF it was.
       *
       * "Face not recognised" alone is unactionable — it cannot distinguish a
       * stranger (distance ~1.3) from a real worker whose enrolment is poor
       * (~0.5, just over the line). The number is what says whether to retry, to
       * re-enrol, or to move the threshold, and without it that is guesswork.
       */
      const distance = err.fields?.distance;
      const threshold = err.fields?.threshold;
      setPunch({
        tone: 'error',
        title: notRegistered ? 'No face registered' : 'Could not mark attendance',
        message: distance !== undefined && distance !== null
          ? `${err.message} (closest match ${distance}, needs ${threshold} or less)`
          : err.message,
        // `alreadyComplete` names the member it recognised, so the dialog can
        // say who rather than just what.
        worker: err.fields?.worker ?? null,
        photoUrl: objectUrl,
        action: notRegistered ? { label: 'Register face', to: '/kamdhenu/attendance/faces' } : null,
      });
      objectUrl = null;
    } finally {
      // Only reached with a URL still held when nothing took ownership of it.
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setScanning(false);
      scanningRef.current = false;
    }
  }, [load]);

  const closePunch = () => {
    if (punch?.photoUrl) URL.revokeObjectURL(punch.photoUrl);
    setPunch(null);
  };

  // ---------------------------------------------------------------- worker --
  if (isWorker) {
    const next = me?.nextAction;
    return (
      <KamdhenuListPage title="Marked Attendance">
        <div className="panel kerp-att-self">
          {loading ? (
            <div className="panel__empty"><span className="spinner" /> Loading…</div>
          ) : error ? (
            <div className="alert alert--error">{error}</div>
          ) : (
            <>
              <div className="kerp-att-self__head">
                <h2 className="panel__title">{me?.worker?.name}</h2>
                <p className="kerp-att-self__sub">
                  {me?.worker?.role}
                  {me?.worker?.siteName ? ` · ${me.worker.siteName}` : ''}
                </p>
              </div>

              {/*
                A PUNCH IS A PLACE AND A MOMENT, not a clock reading.
                "11:03" answers when within today and nothing else; a worker
                checking their own record, or showing it to a supervisor, needs
                the full date and where they were standing. Rendered once per
                direction so the morning and the evening keep their own.
              */}
              <div className="kerp-punchlog">
                <PunchEntry
                  label="Marked IN"
                  at={me?.attendance?.inAt}
                  location={me?.attendance?.inLocation}
                />
                <PunchEntry
                  label="Marked OUT"
                  at={me?.attendance?.outAt}
                  location={me?.attendance?.outLocation}
                />
              </div>

              {/* `field__label` over a plain div, the same shape the Job Work,
                  Voucher and Master detail pages use. The `kv__k`/`kv__v` spans
                  this replaced are INLINE with no separator, so they rendered as
                  "WORK HOURS00h 01m" — the label and value touching. */}
              <div className="kerp-detail-grid">
                <div>
                  <div className="field__label">Work hours</div>
                  <div>{me?.attendance?.workHours || '—'}</div>
                </div>
                <div>
                  <div className="field__label">Status</div>
                  <div>{me?.attendance?.status || 'Not marked'}</div>
                </div>
              </div>

              {next === 'DONE' ? (
                <div className="panel__empty">Today&apos;s attendance is complete.</div>
              ) : native ? (
                /*
                 * TWO BUTTONS, ONE OF WHICH IS LIVE.
                 *
                 * Both are always shown: a worker looking at this screen should
                 * see the whole day's shape, not only the half of it available
                 * this minute. The one that cannot apply yet is DISABLED rather
                 * than hidden — a button that vanishes and reappears is harder
                 * to trust than one that is plainly not yet your turn.
                 *
                 * Each opens the camera and scans; the server identifies the
                 * face against this worker alone and writes the punch. The
                 * pressed direction rides along as `expect` purely so a stale
                 * screen is told it is stale instead of writing the other one.
                 */
                <>
                  <div className="kerp-att-self__actions">
                    <button
                      type="button"
                      className="btn"
                      disabled={scanning || next !== 'IN'}
                      onClick={() => scanAndPunch('IN')}
                    >
                      <CameraIcon size={16} /> Mark IN
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      disabled={scanning || next !== 'OUT'}
                      onClick={() => scanAndPunch('OUT')}
                    >
                      <CameraIcon size={16} /> Mark OUT
                    </button>
                  </div>
                  <p className="kerp-att-self__hint">
                    {next === 'IN'
                      ? 'Tap Mark IN and face the camera. Your attendance is marked once your face matches.'
                      : 'You are marked in. Tap Mark OUT and face the camera when you finish.'}
                  </p>
                </>
              ) : (
                /*
                 * WEB KEEPS THE TWO-STEP FLOW. There is no face model in a
                 * browser, so "open the camera and match" is not something this
                 * build can honestly offer here — the photo is stored as the
                 * record of who was at the camera and the punch is logged as
                 * SELFIE rather than FACE.
                 */
                <>
                  <div className="kerp-imgpick__field">
                    <span className="kerp-imgpick__label">Photo for {next}</span>
                    <KamdhenuImagePicker
                      cameraOnly
                      facing="front"
                      onPick={(e) => setPhoto(e.target.files?.[0] || null)}
                      disabled={busyId === 'me'}
                    />
                    {photo && <span className="kerp-att-self__hint">{photo.name} ready.</span>}
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={busyId === 'me' || !photo}
                    onClick={() => mark(null, next, { file: photo })}
                  >
                    {busyId === 'me' ? <span className="spinner" /> : <><CheckIcon size={15} /> Mark {next}</>}
                  </button>
                  {!photo && <p className="kerp-att-self__hint">Take a photo to mark your attendance.</p>}
                </>
              )}
            </>
          )}
        </div>

        <KamdhenuResultDialog
          open={!!result}
          tone={result?.tone || 'error'}
          title={result?.title}
          message={result?.message}
          actionHref={result?.href}
          actionLabel={result?.href ? 'Directions' : undefined}
          onClose={() => setResult(null)}
        />

        {/* The scan's outcome, same dialog the supervisor's kiosk uses — it
            already shows the matched name, the direction and the place, which
            is exactly what a worker needs to confirm after their own punch. */}
        <KamdhenuPunchResult
          open={!!punch}
          tone={punch?.tone}
          title={punch?.title}
          message={punch?.message}
          worker={punch?.worker}
          direction={punch?.direction}
          at={punch?.at}
          location={punch?.location}
          photoUrl={punch?.photoUrl}
          photoStamped={punch?.photoStamped}
          actionHref={punch?.actionHref}
          actionLabel={punch?.actionLabel || punch?.action?.label}
          onAction={punch?.action ? () => { const to = punch.action.to; closePunch(); navigate(to); } : undefined}
          onClose={closePunch}
        />

        {scanning && createPortal(
          <div className="kerp-scanning" role="status" aria-live="polite">
            <div className="kerp-scanning__card">
              <span className="spinner" />
              <span>Matching face…</span>
            </div>
          </div>,
          document.body
        )}

        {/*
          The build is too old to write attendance. DISMISSABLE here, unlike the
          launch gate: this blocks one action, not the app, and refusing to let
          somebody close a dialog they opened by pressing Mark IN would strand
          them on a screen with nothing else to do.
        */}
        <ForceUpdateDialog update={blocked} onClose={() => setBlocked(null)} />
      </KamdhenuListPage>
    );
  }

  // ------------------------------------------------------------ supervisor --
  const columns = [
    { key: 'name', label: 'Member', render: (r) => <span className="task-table__name">{r.name}</span> },
    { key: 'role', label: 'Role' },
    { key: 'inAt', label: 'In', render: (r) => time(r.inAt) },
    { key: 'outAt', label: 'Out', render: (r) => time(r.outAt) },
    { key: 'status', label: 'Status', render: (r) => <span className={`tag kerp-att--${String(r.status).toLowerCase()}`}>{r.status}</span> },
  ];

  return (
    <KamdhenuListPage
      title="Marked Attendance"
      search={search}
      onSearchChange={(v) => { setSearch(v); setPage(1); }}
      searchPlaceholder="Search members…"
      count={total}
      countLabel="Members"
      pagination={{ page, totalPages, onPageChange: setPage }}
      /* The same headline the Daily and Monthly screens lead with. */
      beforeFilters={<KamdhenuAttendanceStats summary={summary} todayLabel />}
      /*
       * TWO DIFFERENT ACTIONS BEHIND ONE BUTTON, and the label says which.
       * In the app it scans a face and the server works out the rest, so it is
       * a camera. On the web there is no face model, so it stays the member
       * picker it has always been — same logic as before, untouched.
       */
      create={
        native
          /*
           * WRAPPED, NOT PASSED BY REFERENCE. `onClick={create.onClick}` hands
           * the handler React's click event as its first argument, which
           * `scanAndPunch` would take as `expect` — a truthy object that reached
           * the server as the string "[object Object]", failed the direction
           * assertion, and refused every supervisor scan with "has not marked in
           * today yet". The kiosk asserts no direction; it must send none.
           */
          ? { label: 'Scan face', Icon: CameraIcon, onClick: () => setChoosing(true) }
          : { label: 'Mark In', Icon: PlusIcon, onClick: () => setPicking(true) }
      }
    >
      {error && <div className="alert alert--error">{error}</div>}
      <KamdhenuDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        mobileColumns={['name', 'inAt', 'outAt', 'status']}
        emptyText="No members found for this site."
      />
      {/* Pick a member, then punch them. The rows it renders come from the
          daily bundle already on screen, so opening this costs no request. */}
      {picking && (
        <KamdhenuMemberPickerModal
          title="Mark attendance"
          members={rows}
          requireFace={native}
          actionFor={nextFor}
          busyId={busyId}
          onSelect={markSelected}
          onAddFace={(m) => {
            setPicking(false);
            navigate('/kamdhenu/attendance/faces', { state: { registerFor: m.userId || m.id } });
          }}
          onClose={() => setPicking(false)}
        />
      )}

      <KamdhenuResultDialog
        open={!!result}
        tone={result?.tone || 'error'}
        title={result?.title}
        message={result?.message}
        actionHref={result?.href}
        actionLabel={result?.href ? 'Directions' : result?.action?.label}
        onAction={result?.action ? () => { setResult(null); navigate(result.action.to); } : undefined}
        onClose={() => setResult(null)}
      />

      {/* The scan's own outcome — who was recognised, which way they were
          punched, and where. A different question from the dialog above, which
          reports on an action the user had already fully described. */}
      <KamdhenuPunchResult
        open={!!punch}
        tone={punch?.tone}
        title={punch?.title}
        message={punch?.message}
        worker={punch?.worker}
        direction={punch?.direction}
        at={punch?.at}
        location={punch?.location}
        photoUrl={punch?.photoUrl}
        photoStamped={punch?.photoStamped}
        actionHref={punch?.actionHref}
        actionLabel={punch?.actionLabel || punch?.action?.label}
        onAction={punch?.action ? () => { const to = punch.action.to; closePunch(); navigate(to); } : undefined}
        onClose={closePunch}
      />

      {/*
        A blocking overlay, portaled to <body> for the same reason the FAB and
        the drawer are: `.page` is transform-animated, which makes it the
        containing block for anything fixed inside it.

        It exists because the work between the camera closing and the answer
        arriving — reading the file, running the face model, waiting on a GPS
        fix, the upload — is seconds long with nothing on screen to show for it,
        and a second tap during that window would open the camera again.
      */}
      {scanning && createPortal(
        <div className="kerp-scanning" role="status" aria-live="polite">
          <div className="kerp-scanning__card">
            <span className="spinner" />
            <span>Matching face…</span>
          </div>
        </div>,
        document.body
      )}

      {/*
        IN or OUT, asked before the camera opens.

        Both are always enabled here, unlike the worker's own card where the
        one that cannot apply is greyed out: the supervisor does not yet know
        WHO they are about to scan, so there is no record to read a next action
        from. The server does that check once the face is identified.
      */}
      {choosing && (
        <Modal title="Mark attendance" onClose={() => setChoosing(false)}>
          <p className="kerp-att-choose__hint">
            Choose the direction, then hold the camera up to the person. Their face
            decides who is marked; this decides which way round.
          </p>
          <div className="kerp-att-choose">
            <button
              type="button"
              className="btn kerp-att-choose__btn"
              onClick={() => { setChoosing(false); scanAndPunch('IN'); }}
            >
              <CameraIcon size={18} /> Mark IN
            </button>
            <button
              type="button"
              className="btn btn--ghost kerp-att-choose__btn"
              onClick={() => { setChoosing(false); scanAndPunch('OUT'); }}
            >
              <CameraIcon size={18} /> Mark OUT
            </button>
          </div>
        </Modal>
      )}

      {/* Same dialog, same dismissable behaviour — see the worker branch. */}
      <ForceUpdateDialog update={blocked} onClose={() => setBlocked(null)} />
    </KamdhenuListPage>
  );
}
