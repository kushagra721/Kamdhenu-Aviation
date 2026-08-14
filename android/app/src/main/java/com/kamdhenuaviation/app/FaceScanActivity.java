package com.kamdhenuaviation.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.os.Bundle;
import android.util.Size;
import android.view.View;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageCapture;
import androidx.camera.core.ImageCaptureException;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.face.Face;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * ============================================================================
 *  LIVE FACE SCANNER — the camera watches, the worker does not press anything
 * ============================================================================
 *
 * The old flow was: open the system camera app, frame yourself, press the
 * shutter, wait, then find out whether it matched. This replaces it with what
 * the reference app does — a preview that is already looking, that fires the
 * moment a face is properly in frame.
 *
 * WHY A WHOLE ACTIVITY, and not the WebView. A `<video>` in the WebView could
 * show a preview, but the embedding has to come from the SAME FaceNet model the
 * enrolments were made with, and that model is native. A browser-side detector
 * would produce vectors that are not comparable with anything already stored,
 * so every worker would have to be re-enrolled. The camera therefore lives
 * where the model lives.
 *
 * THREE CAMERAX USE CASES, each doing one job:
 *
 *   Preview        what the worker sees.
 *   ImageAnalysis  a cheap stream ML Kit watches. It decides only WHETHER a
 *                  face is present and well framed — never who it is.
 *   ImageCapture   the still that is actually used, taken once analysis is
 *                  satisfied.
 *
 * **The embedding is computed from the ImageCapture still, not from an analysis
 * frame.** That is deliberate and load-bearing: enrolment photos come from a
 * full-resolution camera capture, and matching a low-resolution analysis frame
 * against them would shift every distance by an amount that has nothing to do
 * with who the person is. Both paths stay on real stills.
 *
 * The verdict is still the SERVER'S. This returns a vector and a photo; it
 * never decides whose face it is.
 */
public class FaceScanActivity extends AppCompatActivity {

    public static final String EXTRA_DESCRIPTOR = "descriptor";
    /** The same face embedded mirrored — see `FaceScannerPlugin.embedSingleFace`
     *  for why both are needed. */
    public static final String EXTRA_DESCRIPTOR_MIRRORED = "descriptorMirrored";
    /**
     * The PATH of the captured JPEG, not the JPEG.
     *
     * An Intent extra travels through a Binder transaction, and the whole
     * transaction is capped at about a megabyte — a full-resolution still is
     * several. Returning the bytes threw `TransactionTooLargeException` from
     * `finish()` itself, so the crash landed on the system's call stack with
     * nothing of ours in it beyond a lambda. The file goes to the cache
     * directory and only its path crosses the boundary; the plugin reads and
     * deletes it on the other side.
     */
    public static final String EXTRA_PHOTO_PATH = "photoPath";
    public static final String EXTRA_ERROR = "error";
    public static final String EXTRA_TITLE = "title";
    /**
     * Where the punch happened, captured HERE rather than in the WebView.
     *
     * The page used to start `navigator.geolocation.getCurrentPosition()` and
     * then immediately open this activity on top of it. That backgrounds the
     * WebView, which throttles its timers and cannot show the permission prompt,
     * so the request simply never completed and every punch recorded "Location
     * not available" — with the permission granted and GPS on the whole time.
     *
     * This activity is the one in the foreground while the worker lines up, so
     * it is the right place to ask. It also means the fix is taken at the moment
     * of the capture rather than seconds either side of it.
     */
    public static final String EXTRA_LAT = "lat";
    public static final String EXTRA_LNG = "lng";

    /**
     * ENROLMENT MODE. Same gate, tightened.
     *
     * A bad probe costs one retry. A bad ENROLMENT costs every future match for
     * that worker, silently, and reads to them as "the app never recognises me"
     * — which is exactly the complaint this whole change exists to answer. So
     * registration holds the face for longer, demands it be larger and better
     * centred, and refuses a blurrier still.
     */
    public static final String EXTRA_STRICT = "strict";

    /**
     * Longest edge of the stored photo.
     *
     * The capture is evidence of who stood at the camera, not a portrait — 1080
     * is ample for that and for the stamped result card. It also matters on
     * site: a punch uploads this over whatever mobile signal the location has,
     * and a 12MP original is several seconds of that for no added information.
     *
     * The EMBEDDING is computed from the full-resolution bitmap BEFORE this
     * downscale, so recognition quality is unaffected.
     */
    private static final int MAX_PHOTO_EDGE = 1080;

    private static final int PERMISSION_REQUEST = 4711;

    /*
     * ========================================================================
     *  THE ALIGNMENT GATE
     * ========================================================================
     *
     * Every condition below has to hold, on consecutive frames, before a still
     * is taken. This is the KYC-style "hold your face in the oval" check, and
     * it exists because of a specific field failure: workers could not mark
     * attendance, and the cause was not the matching threshold — it was that
     * enrolments and probes were being captured at whatever distance, angle and
     * light the person happened to be standing in. A vector from a small,
     * tilted, dim, half-turned face does not describe that person, and no
     * threshold recovers it.
     *
     * THE GATE IS THE FIX. The looser server threshold is the other half, and
     * would be dangerous without this one.
     *
     * Each check reports its own hint, because "not recognised" tells somebody
     * nothing they can act on while "look straight at the camera" does.
     */

    /**
     * How many consecutive GOOD frames before the still is taken.
     *
     * A single good frame is regularly a blur or a face halfway out of shot.
     * At ~15fps, 8 frames is a little over half a second of genuinely holding
     * still — long enough to mean it, short enough not to feel like a wait.
     * Enrolment holds for twice that.
     */
    private static final int STABLE_FRAMES = 8;
    private static final int STABLE_FRAMES_STRICT = 16;

    /**
     * The face must occupy at least this fraction of the frame's width…
     *
     * A distant face gives the model a handful of pixels and produces a vector
     * that matches nobody. Raised from 0.22 — that let people scan from an
     * arm's length away, which is most of where the poor captures came from.
     */
    private static final float MIN_FACE_WIDTH_RATIO = 0.34f;
    private static final float MIN_FACE_WIDTH_RATIO_STRICT = 0.40f;

    /**
     * …and NOT MORE than this.
     *
     * There was no upper bound before. A face pressed against the lens is
     * cropped at the edges, distorted by the wide-angle front camera, and often
     * out of its focus range — all of which move the embedding away from a
     * normal capture of the same person.
     */
    private static final float MAX_FACE_WIDTH_RATIO = 0.82f;

    /**
     * How far the face's centre may sit from the frame's, as a fraction of the
     * frame. This is what makes the on-screen oval mean something: without it
     * the guide is decoration and a face in the corner passes.
     */
    private static final float MAX_CENTRE_OFFSET = 0.16f;
    private static final float MAX_CENTRE_OFFSET_STRICT = 0.12f;

    /**
     * HEAD POSE, in degrees. Yaw is turning left/right, pitch is nodding, roll
     * is tilting the head towards a shoulder.
     *
     * The single biggest quality lever after size. FaceNet is trained on
     * roughly frontal faces; a 30° turn moves the embedding about as far as a
     * different person does, which is precisely the "registered at a bad angle"
     * problem reported. ML Kit gives these free with detection.
     */
    private static final float MAX_YAW = 14f;
    private static final float MAX_PITCH = 14f;
    private static final float MAX_ROLL = 12f;
    private static final float MAX_YAW_STRICT = 10f;
    private static final float MAX_PITCH_STRICT = 10f;
    private static final float MAX_ROLL_STRICT = 8f;

    /**
     * EYES OPEN, as ML Kit's probability. Needs classification enabled on the
     * detector (see `FaceScannerPlugin.detector`).
     *
     * Half-closed eyes are a real and common source of a poor enrolment — the
     * capture lands on a blink — and it is the one KYC instruction everybody
     * already understands.
     */
    private static final float MIN_EYE_OPEN = 0.4f;

    /**
     * Mean luminance of the analysis frame, 0–255.
     *
     * Computed from the Y plane, which YUV_420_888 hands over directly, so this
     * costs a sampled read and no colour conversion. Too dark is the most
     * common site condition; too bright is a face against a window, which
     * silhouettes it.
     */
    private static final int MIN_BRIGHTNESS = 55;
    private static final int MAX_BRIGHTNESS = 235;

    /**
     * How far the face may move between consecutive frames, as a fraction of
     * the frame width, and still count as "held still".
     *
     * Without it, somebody walking slowly past the camera satisfies every other
     * condition frame after frame and gets captured mid-stride, motion-blurred.
     */
    private static final float MAX_DRIFT = 0.06f;

    /**
     * Sharpness floor for the CAPTURED STILL — variance of a Laplacian-style
     * neighbour difference over the face crop.
     *
     * Checked on the still rather than per frame because it is the still that
     * becomes the embedding, and because doing it once is affordable where
     * doing it 15 times a second is not. A blurred crop produces a vector that
     * matches nobody, and until now nothing stopped one being stored.
     */
    private static final double MIN_SHARPNESS = 22.0;
    private static final double MIN_SHARPNESS_STRICT = 40.0;

    private PreviewView previewView;
    private TextView hintView;
    private View successPanel;
    private TextView successText;
    /** The oval the worker lines up with. Its tint IS the feedback — grey while
     *  something is wrong, green once every condition holds. */
    private View guideView;
    /** Fills as the hold accumulates, so a half-second wait reads as progress
     *  rather than as the app having stopped. */
    private android.widget.ProgressBar holdBar;

    /** Enrolment tightens every limit — see EXTRA_STRICT. */
    private boolean strict = false;
    private int stableTarget = STABLE_FRAMES;
    private float minWidthRatio = MIN_FACE_WIDTH_RATIO;
    private float maxCentreOffset = MAX_CENTRE_OFFSET;
    private float maxYaw = MAX_YAW;
    private float maxPitch = MAX_PITCH;
    private float maxRoll = MAX_ROLL;
    private double minSharpness = MIN_SHARPNESS;

    /** Where the face sat on the previous good frame, as a fraction of the
     *  frame, for the drift check. NaN until the first one. */
    private float lastCx = Float.NaN;
    private float lastCy = Float.NaN;
    /** Mean luminance of the newest analysis frame, written on the analysis
     *  thread just before detection and read by the gate on the same thread. */
    private int frameBrightness = -1;

    private ExecutorService analysisExecutor;
    private ImageCapture imageCapture;
    private ProcessCameraProvider cameraProvider;

    private android.location.LocationManager locationManager;
    /** Written on the main thread by the listener, read on the analysis thread
     *  when a capture completes — hence volatile. */
    private volatile android.location.Location lastFix;
    private android.location.LocationListener locationListener;

    /** Set the instant a capture is triggered. Analysis frames keep arriving
     *  for a while afterwards, and without this each one would fire another
     *  capture — the "marked in five times" bug this guard exists to prevent. */
    private final AtomicBoolean capturing = new AtomicBoolean(false);
    /**
     * Set once a successful result has been handed back.
     *
     * The success panel sits on screen for a beat before `finish()`, and a ✕ or
     * a back press inside that window used to call `setResult(RESULT_CANCELED)`
     * — overwriting a scan that had already completed. The capture was then
     * thrown away and the punch silently never happened; the JPEG left behind in
     * the cache is how this was found. After this flips, both exits are no-ops.
     */
    private final AtomicBoolean delivered = new AtomicBoolean(false);
    private int stableFrames = 0;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_face_scan);

        previewView = findViewById(R.id.preview);
        hintView = findViewById(R.id.hint);
        successPanel = findViewById(R.id.success_panel);
        successText = findViewById(R.id.success_text);
        guideView = findViewById(R.id.guide);
        holdBar = findViewById(R.id.hold);

        strict = getIntent().getBooleanExtra(EXTRA_STRICT, false);
        if (strict) {
            stableTarget = STABLE_FRAMES_STRICT;
            minWidthRatio = MIN_FACE_WIDTH_RATIO_STRICT;
            maxCentreOffset = MAX_CENTRE_OFFSET_STRICT;
            maxYaw = MAX_YAW_STRICT;
            maxPitch = MAX_PITCH_STRICT;
            maxRoll = MAX_ROLL_STRICT;
            minSharpness = MIN_SHARPNESS_STRICT;
        }
        holdBar.setMax(stableTarget);

        String title = getIntent().getStringExtra(EXTRA_TITLE);
        ((TextView) findViewById(R.id.banner)).setText(title == null ? "Mark Your Attendance" : title);
        ((TextView) findViewById(R.id.subtitle)).setText(strict
                ? "Fill the oval with your face and look straight ahead"
                : "Line your face up inside the oval");

        findViewById(R.id.close).setOnClickListener(v -> cancel());

        /*
         * Back means "I have changed my mind", which is a CANCEL, not an error —
         * the JS side treats a rejection as something worth showing the user,
         * and closing a camera does not deserve a dialog.
         *
         * Registered on the dispatcher rather than by overriding onBackPressed,
         * which is deprecated from API 33 and does not participate in predictive
         * back on the API 36 this app targets.
         */
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                cancel();
            }
        });

        analysisExecutor = Executors.newSingleThreadExecutor();

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA}, PERMISSION_REQUEST);
        } else {
            startCamera();
            startLocation();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != PERMISSION_REQUEST) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            startCamera();
            startLocation();
        } else {
            // A refusal is a decision, not a crash — say what it means and leave.
            failWith("Camera permission is needed to scan a face for attendance.");
        }
    }

    /**
     * Starts listening for a position as soon as the scanner opens, so a fix is
     * usually already in hand by the time a face is captured — the worker
     * lining up IS the warm-up a cold GPS needs.
     *
     * Both providers on purpose: NETWORK answers in a second or two and works
     * indoors, GPS is slower but precise, and whichever arrives later simply
     * overwrites. `getLastKnownLocation` seeds it immediately so even an instant
     * capture has something.
     *
     * BEST EFFORT THROUGHOUT. A missing fix records a punch without one; it must
     * never stop somebody clocking in, so every failure here is swallowed.
     */
    private void startLocation() {
        try {
            locationManager = (android.location.LocationManager) getSystemService(LOCATION_SERVICE);
            if (locationManager == null) return;
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                    != PackageManager.PERMISSION_GRANTED
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }

            locationListener = new android.location.LocationListener() {
                @Override public void onLocationChanged(@NonNull android.location.Location location) {
                    lastFix = location;
                }
                // Required on API < 30; omitting them crashes on older devices.
                @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
                @Override public void onProviderEnabled(@NonNull String provider) { }
                @Override public void onProviderDisabled(@NonNull String provider) { }
            };

            for (String provider : new String[]{
                    android.location.LocationManager.NETWORK_PROVIDER,
                    android.location.LocationManager.GPS_PROVIDER }) {
                if (!locationManager.isProviderEnabled(provider)) continue;
                android.location.Location known = locationManager.getLastKnownLocation(provider);
                if (known != null && (lastFix == null || known.getTime() > lastFix.getTime())) lastFix = known;
                locationManager.requestLocationUpdates(provider, 1000L, 0f, locationListener, getMainLooper());
            }
        } catch (Exception ignored) {
            // Permission revoked mid-session, provider missing, OEM quirk — a
            // punch without a location is a normal outcome.
        }
    }

    private void startCamera() {
        ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            try {
                cameraProvider = future.get();
                bindUseCases();
            } catch (Exception e) {
                failWith("The camera could not be started: " + e.getMessage());
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void bindUseCases() {
        Preview preview = new Preview.Builder().build();
        preview.setSurfaceProvider(previewView.getSurfaceProvider());

        /*
         * A small analysis stream on purpose. Detection only has to answer "is
         * there a face, and is it big enough" — running that over a full 12MP
         * frame would cost battery and frame rate to answer the same question.
         * KEEP_ONLY_LATEST drops backlog rather than queueing it, so the hint
         * tracks what the camera is seeing now instead of a second ago.
         */
        ImageAnalysis analysis = new ImageAnalysis.Builder()
                .setResolutionSelector(new ResolutionSelector.Builder()
                        .setResolutionStrategy(new ResolutionStrategy(
                                new Size(640, 480), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
                        .build())
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build();
        analysis.setAnalyzer(analysisExecutor, this::onFrame);

        /*
         * MAXIMIZE_QUALITY, not MINIMIZE_LATENCY.
         *
         * Latency mode skips the noise reduction and multi-frame work the
         * pipeline would otherwise do, and the result is visibly softer — which
         * is fine for a snapshot and not fine for something a 160×160 model has
         * to recognise a person from. A blurred crop produces a vector that
         * matches nobody, and the worker is told their face was not recognised.
         * The extra few hundred milliseconds happen once per punch, after the
         * worker has already stopped moving.
         */
        imageCapture = new ImageCapture.Builder()
                .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
                .build();

        try {
            cameraProvider.unbindAll();
            cameraProvider.bindToLifecycle(
                    this,
                    // Attendance is a selfie. If a device has no front camera
                    // the bind throws and the message below says so, rather
                    // than silently opening the rear one and confusing everyone.
                    new CameraSelector.Builder().requireLensFacing(CameraSelector.LENS_FACING_FRONT).build(),
                    preview, analysis, imageCapture);
        } catch (Exception e) {
            failWith("No usable front camera on this device.");
        }
    }

    /** Runs on the analysis thread, once per frame. Cheap by design. */
    private void onFrame(@NonNull ImageProxy proxy) {
        if (capturing.get()) {
            proxy.close();
            return;
        }
        android.media.Image media = proxy.getImage();
        if (media == null) {
            proxy.close();
            return;
        }

        // Brightness comes from the Y (luma) plane, which YUV_420_888 hands over
        // directly — no colour conversion, and a sampled read rather than every
        // pixel. Taken before detection so the gate below has it either way.
        frameBrightness = meanLuma(media);

        InputImage input = InputImage.fromMediaImage(media, proxy.getImageInfo().getRotationDegrees());
        final boolean swapped = proxy.getImageInfo().getRotationDegrees() % 180 != 0;
        final int frameWidth = swapped ? proxy.getHeight() : proxy.getWidth();
        final int frameHeight = swapped ? proxy.getWidth() : proxy.getHeight();

        FaceScannerPlugin.detector().process(input)
                .addOnSuccessListener(faces -> {
                    handleFaces(faces, frameWidth, frameHeight);
                    proxy.close();
                })
                .addOnFailureListener(e -> proxy.close());
    }

    /**
     * Mean luminance, 0–255, sampled from the Y plane.
     *
     * Every 16th byte on every 4th row: at 640×480 that is a few hundred reads
     * per frame instead of 300,000, and the answer is identical to two decimal
     * places for a measure whose thresholds are tens of units apart.
     */
    private static int meanLuma(android.media.Image image) {
        try {
            android.media.Image.Plane plane = image.getPlanes()[0];
            ByteBuffer buffer = plane.getBuffer();
            int rowStride = plane.getRowStride();
            int height = image.getHeight();
            long total = 0;
            int count = 0;
            for (int row = 0; row < height; row += 4) {
                int base = row * rowStride;
                for (int col = 0; col < rowStride; col += 16) {
                    int index = base + col;
                    if (index >= buffer.limit()) break;
                    total += buffer.get(index) & 0xFF;
                    count++;
                }
            }
            return count == 0 ? -1 : (int) (total / count);
        } catch (Exception e) {
            // Unknown format or a plane that moved — brightness is one signal of
            // several, so an unavailable reading must not block the scan.
            return -1;
        }
    }

    /**
     * THE GATE. Runs on the analysis thread, once per frame.
     *
     * Ordered so the hint names the thing the person should fix FIRST: there is
     * no point saying "look straight ahead" to somebody who is out of frame.
     * Any failure resets the hold to zero — the conditions must hold together,
     * not one after another.
     */
    private void handleFaces(List<Face> faces, int frameWidth, int frameHeight) {
        if (capturing.get()) return;

        if (faces.isEmpty()) {
            reject("Look at the camera");
            return;
        }
        if (faces.size() > 1) {
            // Identifying the wrong person is worse than asking for another go.
            reject("Only one person in the frame");
            return;
        }

        // Light first: in the dark, ML Kit's box and angles are unreliable, so
        // every check after this would be measuring noise.
        if (frameBrightness >= 0 && frameBrightness < MIN_BRIGHTNESS) {
            reject("Too dark — move into better light");
            return;
        }
        if (frameBrightness > MAX_BRIGHTNESS) {
            reject("Too bright — move out of direct light");
            return;
        }

        Face face = faces.get(0);
        android.graphics.Rect box = face.getBoundingBox();
        if (frameWidth <= 0 || frameHeight <= 0) {
            reject("Look at the camera");
            return;
        }

        // Fully inside the frame. A face clipped by an edge produces a crop with
        // a chunk missing, which the model reads as a different shape of head.
        if (box.left < 0 || box.top < 0 || box.right > frameWidth || box.bottom > frameHeight) {
            reject("Fit your whole face in the frame");
            return;
        }

        float ratio = (float) box.width() / frameWidth;
        if (ratio < minWidthRatio) {
            reject("Move closer");
            return;
        }
        if (ratio > MAX_FACE_WIDTH_RATIO) {
            reject("Move back a little");
            return;
        }

        float cx = box.exactCenterX() / frameWidth;
        float cy = box.exactCenterY() / frameHeight;
        if (Math.abs(cx - 0.5f) > maxCentreOffset || Math.abs(cy - 0.5f) > maxCentreOffset) {
            reject("Centre your face in the oval");
            return;
        }

        /*
         * HEAD POSE. ML Kit returns these with plain detection — no landmark or
         * contour mode needed — and they are the single biggest quality lever
         * after face size. A turned head moves the embedding roughly as far as a
         * different person does, which is exactly the "registered at a bad
         * angle" complaint this is answering.
         */
        float yaw = Math.abs(face.getHeadEulerAngleY());
        float pitch = Math.abs(face.getHeadEulerAngleX());
        float roll = Math.abs(face.getHeadEulerAngleZ());
        if (yaw > maxYaw) {
            reject("Look straight at the camera");
            return;
        }
        if (pitch > maxPitch) {
            reject("Keep your chin level");
            return;
        }
        if (roll > maxRoll) {
            reject("Hold your head upright");
            return;
        }

        /*
         * EYES. Null when classification is off or the model is unsure — treated
         * as "cannot tell", never as "closed", so a device whose detector does
         * not report it is not locked out of attendance entirely.
         */
        Float left = face.getLeftEyeOpenProbability();
        Float right = face.getRightEyeOpenProbability();
        if (left != null && right != null && (left < MIN_EYE_OPEN || right < MIN_EYE_OPEN)) {
            reject("Open your eyes and look at the camera");
            return;
        }

        // Held still: somebody walking slowly past satisfies everything above,
        // frame after frame, and gets captured mid-stride and motion-blurred.
        if (!Float.isNaN(lastCx) && (Math.abs(cx - lastCx) > MAX_DRIFT || Math.abs(cy - lastCy) > MAX_DRIFT)) {
            lastCx = cx;
            lastCy = cy;
            reject("Hold still");
            return;
        }
        lastCx = cx;
        lastCy = cy;

        stableFrames++;
        setState("Hold still — scanning…", true, stableFrames);
        if (stableFrames >= stableTarget && capturing.compareAndSet(false, true)) {
            runOnUiThread(this::takeStill);
        }
    }

    /** One condition failed: say which, drop the hold, and un-green the oval. */
    private void reject(String hint) {
        stableFrames = 0;
        setState(hint, false, 0);
    }

    private void setHint(String text) {
        runOnUiThread(() -> hintView.setText(text));
    }

    /**
     * The whole on-screen state in one call, so the oval's colour, the hint and
     * the progress bar can never disagree about whether the face is lined up.
     */
    private void setState(String hint, boolean aligned, int progress) {
        runOnUiThread(() -> {
            hintView.setText(hint);
            guideView.setBackgroundResource(aligned ? R.drawable.face_guide_ok : R.drawable.face_guide);
            holdBar.setProgress(progress);
        });
    }

    /**
     * The capture that actually gets used.
     *
     * Analysis said a face is there; this takes the real photograph and runs
     * detection again over it, because the crop fed to the model must come from
     * the still, at its resolution — see the class comment.
     */
    private void takeStill() {
        setHint("Scanning…");
        imageCapture.takePicture(ContextCompat.getMainExecutor(this), new ImageCapture.OnImageCapturedCallback() {
            @Override
            public void onCaptureSuccess(@NonNull ImageProxy image) {
                int rotation = image.getImageInfo().getRotationDegrees();
                byte[] jpeg = toBytes(image.getPlanes()[0].getBuffer());
                image.close();
                analysisExecutor.execute(() -> processStill(jpeg, rotation));
            }

            @Override
            public void onError(@NonNull ImageCaptureException e) {
                capturing.set(false);
                resetHold();
                setHint("Could not take the photo. Try again.");
            }
        });
    }

    private void processStill(byte[] jpeg, int rotation) {
        try {
            Bitmap bitmap = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
            if (bitmap == null) {
                failWith("The captured photo could not be read.");
                return;
            }
            // The sensor's orientation is metadata, not pixels — an unrotated
            // bitmap gives ML Kit a sideways face, which it simply will not find.
            if (rotation != 0) {
                Matrix m = new Matrix();
                m.postRotate(rotation);
                bitmap = Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), m, true);
            }

            /*
             * SHARPNESS, ON THE STILL, BEFORE ANYTHING IS STORED.
             *
             * The alignment gate runs on 640×480 analysis frames, which cannot
             * tell a crisp capture from a soft one — and the capture is what
             * becomes the embedding. A blurred crop produces a vector that
             * matches nobody, and until now nothing stopped one being written
             * to a worker's record as their enrolment.
             *
             * Recoverable, so the scanner keeps running: the person is still
             * standing there and the next frame is usually fine.
             */
            double sharpness = FaceScannerPlugin.faceSharpness(bitmap);
            if (sharpness >= 0 && sharpness < minSharpness) {
                capturing.set(false);
                resetHold();
                setHint(strict
                        ? "Too blurry to register — hold the phone steady"
                        : "Too blurry — hold the phone steady");
                return;
            }

            // Embed FIRST, at full resolution — the crop the model sees should
            // not be a downscale of a downscale. Two vectors come back: the
            // face as captured and its mirror. See `embedSingleFace`.
            float[][] embeddings = FaceScannerPlugin.embedSingleFace(bitmap, getApplicationContext());

            /*
             * The STORED photo is un-mirrored, which the embeddings above have
             * already made irrelevant to matching — this is purely so the
             * evidence looks like the person rather than like their reflection.
             * A front-camera capture comes out reversed, and text in the
             * background reading backwards is the giveaway that made it obvious.
             */
            String path = writePhoto(unmirror(shrink(bitmap)));

            android.content.Intent data = new android.content.Intent();
            data.putExtra(EXTRA_DESCRIPTOR, toJson(embeddings[0]));
            data.putExtra(EXTRA_DESCRIPTOR_MIRRORED, toJson(embeddings[1]));
            data.putExtra(EXTRA_PHOTO_PATH, path);
            android.location.Location fix = lastFix;
            if (fix != null) {
                data.putExtra(EXTRA_LAT, fix.getLatitude());
                data.putExtra(EXTRA_LNG, fix.getLongitude());
            }
            delivered.set(true);
            setResult(RESULT_OK, data);
            runOnUiThread(this::showSuccessAndFinish);
        } catch (FaceScannerPlugin.NoFaceException e) {
            /*
             * Analysis saw a face and the still did not — motion between the two
             * moments. Recoverable, so the scanner keeps running rather than
             * throwing the worker back to the previous screen.
             */
            capturing.set(false);
            resetHold();
            setHint(e.getMessage());
        } catch (Exception e) {
            failWith("The face could not be scanned: " + e.getMessage());
        }
    }

    /**
     * Back to zero after a rejected capture.
     *
     * `lastCx/lastCy` go with it: the drift check compares against the previous
     * GOOD frame, and a stale one from before a several-hundred-millisecond
     * capture would read as a jump and reject the first frame of the retry for
     * no reason.
     */
    private void resetHold() {
        stableFrames = 0;
        lastCx = Float.NaN;
        lastCy = Float.NaN;
        runOnUiThread(() -> {
            holdBar.setProgress(0);
            guideView.setBackgroundResource(R.drawable.face_guide);
        });
    }

    /** A beat of confirmation before leaving, so the scan does not simply
     *  vanish — the result screen behind takes a moment to arrive. */
    private void showSuccessAndFinish() {
        successText.setText("Face captured");
        successPanel.setVisibility(View.VISIBLE);
        previewView.postDelayed(this::finish, 450);
    }

    private void failWith(String message) {
        runOnUiThread(() -> {
            android.content.Intent data = new android.content.Intent();
            data.putExtra(EXTRA_ERROR, message);
            setResult(RESULT_FIRST_USER, data);
            finish();
        });
    }

    /** Ignored once a scan has been delivered — see `delivered`. Leaving is
     *  still fine; it just must not undo the result on the way out. */
    private void cancel() {
        if (delivered.get()) return;
        setResult(RESULT_CANCELED);
        finish();
    }

    private static String toJson(float[] vector) {
        StringBuilder json = new StringBuilder("[");
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) json.append(',');
            json.append(vector[i]);
        }
        return json.append(']').toString();
    }

    /** Flips a front-camera capture back to how the person actually looks.
     *  Cosmetic only — matching is mirror-invariant either way. */
    private static Bitmap unmirror(Bitmap source) {
        Matrix m = new Matrix();
        m.preScale(-1f, 1f);
        return Bitmap.createBitmap(source, 0, 0, source.getWidth(), source.getHeight(), m, false);
    }

    /** Longest edge down to MAX_PHOTO_EDGE, aspect preserved. Already-small
     *  bitmaps are returned untouched rather than upscaled. */
    private static Bitmap shrink(Bitmap source) {
        int longest = Math.max(source.getWidth(), source.getHeight());
        if (longest <= MAX_PHOTO_EDGE) return source;
        float scale = (float) MAX_PHOTO_EDGE / longest;
        return Bitmap.createScaledBitmap(
                source,
                Math.round(source.getWidth() * scale),
                Math.round(source.getHeight() * scale),
                true);
    }

    /**
     * Writes the JPEG to the cache directory and returns its path.
     *
     * Cache, not files or Documents: this is a hand-off that lives for one
     * round trip, and the system may reclaim it if we somehow never do. Each
     * scan clears the previous one first, so an abandoned hand-off cannot
     * accumulate.
     */
    private String writePhoto(Bitmap bitmap) throws java.io.IOException {
        java.io.File dir = new java.io.File(getCacheDir(), "facescan");
        if (dir.mkdirs() || dir.isDirectory()) {
            java.io.File[] stale = dir.listFiles();
            if (stale != null) for (java.io.File f : stale) f.delete();
        }
        java.io.File out = new java.io.File(dir, "scan.jpg");
        try (java.io.FileOutputStream stream = new java.io.FileOutputStream(out)) {
            // 82 keeps the frame clearly recognisable without inflating the
            // upload a site has to push over mobile data.
            bitmap.compress(Bitmap.CompressFormat.JPEG, 82, stream);
        }
        return out.getAbsolutePath();
    }

    private static byte[] toBytes(ByteBuffer buffer) {
        buffer.rewind();
        byte[] bytes = new byte[buffer.remaining()];
        buffer.get(bytes);
        return bytes;
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (cameraProvider != null) cameraProvider.unbindAll();
        if (locationManager != null && locationListener != null) {
            try { locationManager.removeUpdates(locationListener); } catch (Exception ignored) { }
        }
        if (analysisExecutor != null) analysisExecutor.shutdown();
    }
}
