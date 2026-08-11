# Face model — drop `facenet.tflite` here

Face recognition needs a TensorFlow Lite embedding model, which is a binary and
is deliberately not committed.

**Required:** `app/src/main/assets/facenet.tflite`

| Property | Value the code expects |
|---|---|
| Input  | 160 × 160 × 3, float, standardised to about [-1, 1] |
| Output | 128 floats |

Both are constants at the top of `FaceScannerPlugin.java` (`INPUT_SIZE`,
`EMBEDDING_SIZE`). A model with different dimensions works — change them there,
and change `FACE_DESCRIPTOR_LENGTH` in the API's `config/database.js` to match.
MobileFaceNet, for example, is 112 × 112 in and **192** out.

## Where to get one

1. **Best — from the app you already have.** Its embeddings are only comparable
   with the model that produced them, so reusing the same file keeps any faces
   already enrolled valid. `unzip -o app.apk -d out && ls out/assets/*.tflite`
2. A pre-trained FaceNet `.tflite` from an established open-source Android
   face-recognition project. Check the licence before shipping.

## Verify before wiring it in

```python
import tensorflow as tf
i = tf.lite.Interpreter(model_path="facenet.tflite"); i.allocate_tensors()
print(i.get_input_details()[0]['shape'], i.get_output_details()[0]['shape'])
```

## Do not mix models

An embedding from one model is meaningless to another. If the model is ever
swapped, every enrolled face must be re-registered — otherwise nobody matches
and the failure looks like a bug in the matching code.
