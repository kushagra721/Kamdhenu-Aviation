package com.kamdhenuaviation.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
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
 * THE MODEL FILE IS NOT IN THE REPO. Drop a FaceNet TFLite model at
 * `app/src/main/assets/facenet.tflite` (160×160 input, 128-float output). With
 * it absent, `scan` fails with a message saying exactly that rather than
 * returning a vector of zeros that would match everybody.
 */
@CapacitorPlugin(name = "FaceScanner")
public class FaceScannerPlugin extends Plugin {

    private static final String MODEL_ASSET = "facenet.tflite";
    /** FaceNet's input. A different model means a different size — change both
     *  this and the descriptor length together, and the server's
     *  FACE_DESCRIPTOR_LENGTH with them. */
    private static final int INPUT_SIZE = 160;
    private static final int EMBEDDING_SIZE = 128;

    private Interpreter interpreter;
    private FaceDetector detector;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        // ACCURATE mode over FAST: enrolment happens once and a punch is not
        // time-critical, so a better crop is worth the extra few hundred ms.
        FaceDetectorOptions options = new FaceDetectorOptions.Builder()
                .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
                .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_NONE)
                .setContourMode(FaceDetectorOptions.CONTOUR_MODE_NONE)
                // Ignore faces in the background — a colleague walking past
                // must not become a second detection that fails the capture.
                .setMinFaceSize(0.20f)
                .build();
        detector = FaceDetection.getClient(options);
    }

    /** Loaded lazily so a missing model does not stop the app booting — only
     *  face scanning fails, and it says why. */
    private synchronized Interpreter interpreter() throws IOException {
        if (interpreter == null) {
            AssetFileDescriptor fd = getContext().getAssets().openFd(MODEL_ASSET);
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

                List<Face> faces = Tasks.await(detector.process(InputImage.fromBitmap(bitmap, 0)));
                if (faces.isEmpty()) {
                    call.reject("No face was found in the photo. Move into better light and fill the frame with your face.");
                    return;
                }
                if (faces.size() > 1) {
                    // Enrolling or verifying the wrong person is worse than
                    // asking for another photo.
                    call.reject("More than one face is in the photo. Make sure only you are in the frame.");
                    return;
                }

                Bitmap face = cropTo(bitmap, faces.get(0).getBoundingBox());
                float[] embedding = embed(face);

                JSArray out = new JSArray();
                for (float v : embedding) out.put((double) v);
                JSObject result = new JSObject();
                result.put("descriptor", out);
                call.resolve(result);
            } catch (IOException e) {
                call.reject("The face model is missing from this build (assets/" + MODEL_ASSET + "). Face recognition cannot run.");
            } catch (Exception e) {
                call.reject("The face could not be scanned: " + e.getMessage());
            }
        });
    }

    /** Crops to the detected face, clamped to the bitmap — ML Kit's box can
     *  extend past the edges when the face is near one, and a raw crop with
     *  those bounds throws. */
    private Bitmap cropTo(Bitmap source, Rect box) {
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
     * The normalisation matters: the server's 0.6 distance threshold assumes
     * unit-length vectors, which is what FaceNet distances are calibrated on.
     * Doing it here means the server's arithmetic stays exactly as tested, and
     * a model that already normalises is unaffected (normalising twice is a
     * no-op).
     */
    private float[] embed(Bitmap face) throws IOException {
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
        interpreter().run(input, output);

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
