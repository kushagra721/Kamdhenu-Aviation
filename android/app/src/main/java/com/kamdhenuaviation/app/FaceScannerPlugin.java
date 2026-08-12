package com.kamdhenuaviation.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSArray;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.face.Face;
import com.google.mlkit.vision.face.FaceDetection;
import com.google.mlkit.vision.face.FaceDetector;
import com.google.mlkit.vision.face.FaceDetectorOptions;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import android.content.res.AssetFileDescriptor;

/**
 * ============================================================================
 *  FACE SCANNER — produces the embedding the server matches on
 * ============================================================================
 *
 * Two stages, because neither library does the job alone:
 *
 *   1. ML Kit finds the face and gives us its bounding box. ML Kit does NOT
 *      produce an embedding — it detects faces and landmarks, nothing more.
 *   2. TensorFlow Lite runs a FaceNet model over the cropped face and returns
 *      a 128-float vector that identifies it.
 *
 * The vector goes to the server, which stores it on the member and later
 * compares a fresh one against it by distance. THE APP NEVER DECIDES WHETHER A
 * FACE MATCHES — it only describes what it saw. That is what stops a worker
 * claiming to be somebody else.
 *
 * TWO ENTRY POINTS, sharing all of the above:
 *
 *   scan({image})   one photo in, one vector out. Used by ENROLMENT, where the
 *                   user has already chosen the picture they want on file.
 *   liveScan()      opens FaceScanActivity — a live preview that fires by
 *                   itself once a face is properly framed. Used by ATTENDANCE,
 *                   where pressing a shutter was pure ceremony.
 *
 * The model and detectors are held STATICALLY because the activity needs them
 * too, and loading a 23 MB interpreter twice would be both slow and wasteful.
 *
 * THE MODEL FILE IS NOT IN THE REPO. Drop a FaceNet TFLite model at
 * `app/src/main/assets/facenet.tflite` (160×160 input, 128-float output). With
 * it absent, both entry points fail with a message saying exactly that rather
 * than returning a vector of zeros that would match everybody.
 */
@CapacitorPlugin(name = "FaceScanner")
public class FaceScannerPlugin extends Plugin {

    private static final String MODEL_ASSET = "facenet.tflite";
    /** FaceNet's input. A different model means a different size — change both
     *  this and the descriptor length together, and the server's
     *  FACE_DESCRIPTOR_LENGTH with them. */
    private static final int INPUT_SIZE = 160;
    private static final int EMBEDDING_SIZE = 128;

    private static Interpreter interpreter;
    private static FaceDetector accurateDetector;
    private static FaceDetector fastDetector;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    /** Raised when a capture turned out to have no usable single face. Its
     *  message is written for the person holding the phone, so callers show it
     *  as-is rather than inventing their own. */
    public static class NoFaceException extends Exception {
        public NoFaceException(String message) { super(message); }
    }

    /**
     * ACCURATE, for a still that is about to be turned into an embedding. A
     * better crop is worth a few hundred milliseconds when the result is stored
     * or matched — this runs once per punch, not once per frame.
     */
    public static synchronized FaceDetector accurateDetector() {
        if (accurateDetector == null) {
            accurateDetector = FaceDetection.getClient(new FaceDetectorOptions.Builder()
                    .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
                    .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_NONE)
                    .setContourMode(FaceDetectorOptions.CONTOUR_MODE_NONE)
                    // Ignore faces in the background — a colleague walking past
                    // must not become a second detection that fails the capture.
                    .setMinFaceSize(0.20f)
                    .build());
        }
        return accurateDetector;
    }

    /**
     * FAST, for the live preview stream.
     *
     * NOT the same detector as above, deliberately. ACCURATE on every frame
     * cannot keep up with the camera, so the preview stutters and the hint text
     * lags behind what the worker is doing. This one only has to answer "is a
     * face there, and how big" — the vector still comes from the accurate pass
     * over the still.
     */
    public static synchronized FaceDetector detector() {
        if (fastDetector == null) {
            fastDetector = FaceDetection.getClient(new FaceDetectorOptions.Builder()
                    .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
                    .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_NONE)
                    .setContourMode(FaceDetectorOptions.CONTOUR_MODE_NONE)
                    .setMinFaceSize(0.20f)
                    .build());
        }
        return fastDetector;
    }

    /** Loaded lazily so a missing model does not stop the app booting — only
     *  face scanning fails, and it says why. */
    private static synchronized Interpreter interpreter(Context context) throws IOException {
        if (interpreter == null) {
            AssetFileDescriptor fd = context.getAssets().openFd(MODEL_ASSET);
            try (FileInputStream stream = new FileInputStream(fd.getFileDescriptor())) {
                FileChannel channel = stream.getChannel();
                MappedByteBuffer model = channel.map(
                        FileChannel.MapMode.READ_ONLY, fd.getStartOffset(), fd.getDeclaredLength());
                Interpreter.Options opts = new Interpreter.Options();
                opts.setNumThreads(2);
                interpreter = new Interpreter(model, opts);
            }
        }
        return interpreter;
    }

    @Override
    public void load() {
        // Warm both detectors so the first scan does not pay for their setup.
        accurateDetector();
        detector();
    }

    // ------------------------------------------------------------------ scan --

    @PluginMethod
    public void scan(PluginCall call) {
        final String base64 = call.getString("image");
        if (base64 == null || base64.isEmpty()) {
            call.reject("No photo was supplied to the face scanner.");
            return;
        }

        // Off the main thread: ML Kit detection plus a TFLite pass is far too
        // slow to block the UI on.
        worker.execute(() -> {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bitmap == null) {
                    call.reject("That photo could not be read.");
                    return;
                }

                float[][] embeddings = embedSingleFace(bitmap, getContext());

                JSObject result = new JSObject();
                result.put("descriptor", toArray(embeddings[0]));
                // Enrolment stores only the first, but sending both keeps this
                // entry point's shape identical to the live scanner's.
                result.put("descriptorMirrored", toArray(embeddings[1]));
                call.resolve(result);
            } catch (NoFaceException e) {
                call.reject(e.getMessage());
            } catch (IOException e) {
                call.reject("The face model is missing from this build (assets/" + MODEL_ASSET + "). Face recognition cannot run.");
            } catch (Exception e) {
                call.reject("The face could not be scanned: " + e.getMessage());
            }
        });
    }

    // -------------------------------------------------------------- liveScan --

    /**
     * Opens the live scanner and resolves with what it captured.
     *
     * `{ descriptor: number[], photo: base64Jpeg }` on success. A cancel
     * resolves with `{ cancelled: true }` rather than rejecting — backing out of
     * a camera is a normal thing to do, and the JS side already treats a
     * rejection as something worth showing the user.
     */
    @PluginMethod
    public void liveScan(PluginCall call) {
        Intent intent = new Intent(getContext(), FaceScanActivity.class);
        String title = call.getString("title");
        if (title != null) intent.putExtra(FaceScanActivity.EXTRA_TITLE, title);
        startActivityForResult(call, intent, "liveScanResult");
    }

    @ActivityCallback
    private void liveScanResult(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null) {
            String error = data == null ? null : data.getStringExtra(FaceScanActivity.EXTRA_ERROR);
            call.reject(error == null ? "The face scanner closed unexpectedly." : error);
            return;
        }

        try {
            // The activity hands back the vector as a JSON string: an Intent
            // extra cannot carry a JSArray, and re-parsing 128 floats here is
            // cheaper than any of the alternatives.
            JSArray descriptor = new JSArray(data.getStringExtra(FaceScanActivity.EXTRA_DESCRIPTOR));
            JSArray mirrored = new JSArray(data.getStringExtra(FaceScanActivity.EXTRA_DESCRIPTOR_MIRRORED));

            /*
             * THE PHOTO ARRIVES AS A PATH, NOT AS BYTES.
             *
             * An activity result travels through a Binder transaction capped at
             * roughly a megabyte, and a camera still is several — returning it
             * inline threw TransactionTooLargeException from `finish()` itself,
             * crashing the app after a successful scan. Reading the file here
             * is in-process and has no such limit.
             *
             * Deleted immediately: it is a hand-off, and a folder of old faces
             * in the cache is not something to leave behind.
             */
            String path = data.getStringExtra(FaceScanActivity.EXTRA_PHOTO_PATH);
            String photo = null;
            if (path != null) {
                java.io.File file = new java.io.File(path);
                if (file.exists()) {
                    byte[] bytes = new byte[(int) file.length()];
                    try (java.io.FileInputStream in = new java.io.FileInputStream(file)) {
                        int read = 0;
                        while (read < bytes.length) {
                            int n = in.read(bytes, read, bytes.length - read);
                            if (n < 0) break;
                            read += n;
                        }
                    }
                    photo = Base64.encodeToString(bytes, Base64.NO_WRAP);
                    file.delete();
                }
            }

            JSObject out = new JSObject();
            out.put("descriptor", descriptor);
            out.put("descriptorMirrored", mirrored);
            out.put("photo", photo);
            // Absent when there was no fix — the JS side treats that as "no
            // location", which is a normal outcome for a punch.
            if (data.hasExtra(FaceScanActivity.EXTRA_LAT)) {
                out.put("lat", data.getDoubleExtra(FaceScanActivity.EXTRA_LAT, 0));
                out.put("lng", data.getDoubleExtra(FaceScanActivity.EXTRA_LNG, 0));
            }
            call.resolve(out);
        } catch (Exception e) {
            call.reject("The scan result could not be read: " + e.getMessage());
        }
    }

    // ------------------------------------------------------------- the model --

    /**
     * Detects exactly one face and returns TWO embeddings: the face as
     * captured, and its mirror image.
     *
     * ============================ WHY TWO ======================================
     *
     * FaceNet is not mirror-invariant. The same person photographed by a mirror
     * and by a window produces measurably different vectors, and the gap is
     * comparable to the gap between two different people — which is enough to
     * break matching outright.
     *
     * This app captures the two sides of the comparison through DIFFERENT
     * cameras: enrolment goes through the system camera app (and, when a
     * supervisor enrols somebody, through the REAR lens, which never mirrors),
     * while the live scanner is CameraX on the FRONT lens, which does. So every
     * supervisor-enrolled worker was being matched mirrored against unmirrored,
     * and simply never matched.
     *
     * Rather than chase the mirroring convention of each camera app and each
     * device — which is a guess that breaks on the next handset — both
     * orientations are computed and the SERVER takes whichever is closer. The
     * question stops mattering. The cost is one extra pass of a 160×160 model,
     * a few tens of milliseconds, once per punch.
     */
    public static float[][] embedSingleFace(Bitmap bitmap, Context context) throws Exception {
        List<Face> faces = Tasks.await(accurateDetector().process(InputImage.fromBitmap(bitmap, 0)));
        if (faces.isEmpty()) {
            throw new NoFaceException("No face was found. Move into better light and fill the frame with your face.");
        }
        if (faces.size() > 1) {
            // Enrolling or identifying the wrong person is worse than asking
            // for another photo.
            throw new NoFaceException("More than one face is in the frame. Make sure only you are in it.");
        }
        Bitmap crop = cropTo(bitmap, faces.get(0).getBoundingBox());
        return new float[][]{ embed(crop, context), embed(mirror(crop), context) };
    }

    /** `JSArray.put(double)` is checked, so this declares rather than swallows —
     *  both callers already sit inside a try that reports the failure. */
    private static JSArray toArray(float[] vector) throws org.json.JSONException {
        JSArray out = new JSArray();
        for (float v : vector) out.put((double) v);
        return out;
    }

    /** Horizontal flip. Applied to the CROP rather than the whole frame — it is
     *  the only part the model ever sees, and flipping 160×160 pixels is free
     *  next to flipping a full capture. */
    private static Bitmap mirror(Bitmap source) {
        android.graphics.Matrix m = new android.graphics.Matrix();
        m.preScale(-1f, 1f);
        return Bitmap.createBitmap(source, 0, 0, source.getWidth(), source.getHeight(), m, false);
    }

    /** Crops to the detected face, clamped to the bitmap — ML Kit's box can
     *  extend past the edges when the face is near one, and a raw crop with
     *  those bounds throws. */
    private static Bitmap cropTo(Bitmap source, Rect box) {
        int left = Math.max(0, box.left);
        int top = Math.max(0, box.top);
        int right = Math.min(source.getWidth(), box.right);
        int bottom = Math.min(source.getHeight(), box.bottom);
        Bitmap cropped = Bitmap.createBitmap(source, left, top, Math.max(1, right - left), Math.max(1, bottom - top));
        return Bitmap.createScaledBitmap(cropped, INPUT_SIZE, INPUT_SIZE, true);
    }

    /**
     * Runs the model and returns an L2-NORMALISED embedding.
     *
     * The normalisation matters: the server's distance thresholds assume
     * unit-length vectors, which is what FaceNet distances are calibrated on.
     * Doing it here means the server's arithmetic stays exactly as tested, and
     * a model that already normalises is unaffected (normalising twice is a
     * no-op).
     */
    private static float[] embed(Bitmap face, Context context) throws IOException {
        ByteBuffer input = ByteBuffer.allocateDirect(INPUT_SIZE * INPUT_SIZE * 3 * 4);
        input.order(ByteOrder.nativeOrder());

        int[] pixels = new int[INPUT_SIZE * INPUT_SIZE];
        face.getPixels(pixels, 0, INPUT_SIZE, 0, 0, INPUT_SIZE, INPUT_SIZE);
        for (int pixel : pixels) {
            // FaceNet expects each channel standardised to roughly [-1, 1].
            input.putFloat((((pixel >> 16) & 0xFF) - 127.5f) / 128f);
            input.putFloat((((pixel >> 8) & 0xFF) - 127.5f) / 128f);
            input.putFloat(((pixel & 0xFF) - 127.5f) / 128f);
        }

        float[][] output = new float[1][EMBEDDING_SIZE];
        interpreter(context).run(input, output);

        float[] vector = output[0];
        double sum = 0;
        for (float v : vector) sum += v * v;
        double norm = Math.sqrt(sum);
        if (norm > 0) {
            for (int i = 0; i < vector.length; i++) vector[i] = (float) (vector[i] / norm);
        }
        return vector;
    }
}
